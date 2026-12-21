from django.db import migrations, models


def to_list(apps, schema_editor):
    for test in apps.get_model("onboarding", "OnboardingTest").objects.all():
        test.goals = [test.goal]
        test.save(update_fields=["goals"])


def to_one(apps, schema_editor):
    for test in apps.get_model("onboarding", "OnboardingTest").objects.all():
        test.goal = test.goals[0] if test.goals else "basics"
        test.save(update_fields=["goal"])


class Migration(migrations.Migration):
    """The questionnaire allows several goals: a saved goal becomes a list of one."""

    dependencies = [("onboarding", "0002_protect_placement_puzzles")]

    operations = [
        migrations.AddField("onboardingtest", "goals", models.JSONField(default=list)),
        # A default, so that the old column can be added back when migrating backwards.
        migrations.AlterField(
            "onboardingtest",
            "goal",
            models.CharField(
                choices=[
                    ("basics", "Learn the basics"),
                    ("tactics", "Get better at tactics"),
                    ("endgame", "Learn endgames"),
                    ("tournaments", "Prepare for tournaments"),
                ],
                default="basics",
                max_length=16,
            ),
        ),
        migrations.RunPython(to_list, to_one),
        migrations.RemoveField("onboardingtest", "goal"),
    ]
