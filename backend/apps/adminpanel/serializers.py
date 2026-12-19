from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import ErrorDetail

from apps.accounts.models import User
from apps.accounts.serializers import check_username
from apps.classes.models import Classroom, Lesson


class AdminUserSerializer(serializers.ModelSerializer):
    owned_classes_count = serializers.IntegerField(read_only=True, default=0)
    attempts_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "role", "language", "is_active", "access_tier", "rating", "level",
            "onboarding", "date_joined", "last_login", "owned_classes_count", "attempts_count",
        ]
        read_only_fields = fields


class AdminUserWriteSerializer(serializers.ModelSerializer):
    """Create (password required) or edit a user. The rating is never edited by hand:
    it changes only through the rating ledger (6.4)."""

    username = serializers.CharField(max_length=150, validators=[UnicodeUsernameValidator()])
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(
        write_only=True, trim_whitespace=False, max_length=128, required=False, allow_blank=True
    )

    class Meta:
        model = User
        fields = ["username", "email", "role", "language", "is_active", "access_tier", "password"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # A new user needs a password; on edit an empty one means "keep the old one".
        if self.instance is None:
            self.fields["password"].required = True
            self.fields["password"].allow_blank = False

    def _taken(self, **lookup):
        others = User.objects.filter(**lookup)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        return others.exists()

    def validate_username(self, value):
        check_username(value)
        if self._taken(username__iexact=value):
            raise serializers.ValidationError("Username is taken.", code="username_taken")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if self._taken(email__iexact=value):
            raise serializers.ValidationError("Email is taken.", code="email_taken")
        return value

    def validate(self, attrs):
        password = attrs.get("password")
        if password:
            candidate = User(
                username=attrs.get("username", getattr(self.instance, "username", "")),
                email=attrs.get("email", getattr(self.instance, "email", "")),
            )
            try:
                validate_password(password, candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(
                    {"password": [ErrorDetail(str(e.message), code=e.code) for e in exc.error_list]}
                )
        else:
            attrs.pop("password", None)
        return attrs


class AdminClassSerializer(serializers.ModelSerializer):
    owner = serializers.CharField(source="owner.username", read_only=True)
    members_count = serializers.IntegerField(read_only=True)
    pending_count = serializers.IntegerField(read_only=True)
    lessons_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Classroom
        fields = [
            "id", "title", "type", "level", "owner", "join_code", "members_count",
            "pending_count", "lessons_count", "created_at",
        ]


class AdminLessonSerializer(serializers.ModelSerializer):
    classroom = serializers.SerializerMethodField()
    tasks_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Lesson
        fields = ["id", "title", "level_no", "position", "classroom", "tasks_count"]

    def get_classroom(self, lesson):
        return {"id": lesson.classroom_id, "title": lesson.classroom.title, "type": lesson.classroom.type}
