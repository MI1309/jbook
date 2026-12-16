import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("contenttypes", "0002_remove_content_type_name"),
        ("learning", "0011_uservocabulary_created_at_index"),
    ]

    operations = [
        migrations.CreateModel(
            name="UserBookmark",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("object_id", models.UUIDField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("content_type", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to="contenttypes.contenttype")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="bookmarks", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddConstraint(
            model_name="userbookmark",
            constraint=models.UniqueConstraint(fields=("user", "content_type", "object_id"), name="unique_user_content_bookmark"),
        ),
        migrations.AddIndex(
            model_name="userbookmark",
            index=models.Index(fields=["content_type", "object_id"], name="learning_us_content_51649c_idx"),
        ),
    ]