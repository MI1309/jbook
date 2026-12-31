from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0006_tts_point_session_hint_points"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="display_name",
            field=models.CharField(blank=True, default="", max_length=150),
        ),
    ]
