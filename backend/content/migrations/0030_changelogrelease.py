from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('content', '0029_enable_all_kanji_levels'),
    ]

    operations = [
        migrations.CreateModel(
            name='ChangelogRelease',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('version', models.CharField(max_length=40, unique=True)),
                ('title', models.CharField(max_length=255)),
                ('summary', models.CharField(max_length=1000)),
                ('markdown', models.TextField()),
                ('category', models.CharField(choices=[('feature', 'Fitur Baru'), ('fix', 'Perbaikan Bug'), ('improvement', 'Peningkatan')], default='feature', max_length=20)),
                ('badge', models.CharField(blank=True, max_length=80)),
                ('release_date', models.DateField()),
                ('is_published', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'ordering': ['-release_date', '-created_at'],
            },
        ),
    ]
