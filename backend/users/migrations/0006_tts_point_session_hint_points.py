from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('users', '0005_userprofile'),
    ]

    operations = [
        migrations.AddField(
            model_name='ttspointsession',
            name='hint_points',
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.AlterField(
            model_name='ttspointsession',
            name='points',
            field=models.PositiveIntegerField(default=0),
        ),
    ]
