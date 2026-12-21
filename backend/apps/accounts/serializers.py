from zoneinfo import available_timezones

from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import ErrorDetail

from .models import TeacherRequest, User


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "username", "email", "role", "language", "timezone", "avatar", "rating",
            "level", "onboarding", "access_tier", "premium_since", "date_joined",
        ]
        read_only_fields = fields


class PublicUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "role"]
        read_only_fields = fields


def check_username(value):
    """No "@": people log in by username or email, so a username must never look like
    somebody's email address."""
    if "@" in value:
        raise serializers.ValidationError("No @ in usernames.", code="username_has_at")


def check_password_rules(password, user):
    """Django's password validators with their error codes kept."""
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(
            [ErrorDetail(str(e.message), code=e.code) for e in exc.error_list]
        ) from None


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, validators=[UnicodeUsernameValidator()])
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    language = serializers.ChoiceField(choices=User.Language.choices, required=False)

    def validate_username(self, value):
        check_username(value)
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Username is taken.", code="username_taken")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Email is taken.", code="email_taken")
        return value

    def validate_password(self, value):
        # Field-level, so password errors show together with username/email errors.
        # Raw input is used for the similarity check because other fields may be invalid.
        candidate = User(
            username=str(self.initial_data.get("username", "")),
            email=str(self.initial_data.get("email", "")),
        )
        check_password_rules(value, candidate)
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            language=validated_data.get("language", User.Language.RU),
        )


class LoginSerializer(serializers.Serializer):
    login = serializers.CharField(max_length=254, help_text="Username or email")
    password = serializers.CharField(trim_whitespace=False, max_length=128)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False, max_length=128)
    new_password = serializers.CharField(trim_whitespace=False, max_length=128)

    def validate_current_password(self, value):
        if not self.context["user"].check_password(value):
            raise serializers.ValidationError("Wrong password.", code="wrong_password")
        return value

    def validate_new_password(self, value):
        check_password_rules(value, self.context["user"])
        return value


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["language", "timezone"]

    def update(self, instance, validated_data):
        # A simultaneous placement or plan change owns the other columns.
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save(update_fields=list(validated_data))
        return instance

    def validate_timezone(self, value):
        if value not in available_timezones():
            raise serializers.ValidationError("Unknown timezone.", code="invalid_timezone")
        return value


class TeacherRequestSerializer(serializers.ModelSerializer):
    user = PublicUserSerializer(read_only=True)
    reviewed_by = PublicUserSerializer(read_only=True)

    class Meta:
        model = TeacherRequest
        fields = ["id", "user", "status", "message", "created_at", "reviewed_by", "reviewed_at"]
        read_only_fields = ["id", "user", "status", "created_at", "reviewed_by", "reviewed_at"]
