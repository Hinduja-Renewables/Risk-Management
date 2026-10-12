# Generated manually for adding 'Industry Relations & Compliance Risk' category

from django.db import migrations

CATEGORY_NAME = 'Industry Relations & Compliance Risk'


def add_category(apps, schema_editor):
    RiskCategory = apps.get_model('risk', 'RiskCategory')
    RiskCategory.objects.get_or_create(
        name=CATEGORY_NAME,
        defaults={
            'display_order': 0,
            'color_code': '#006666',
        },
    )


def remove_category(apps, schema_editor):
    RiskCategory = apps.get_model('risk', 'RiskCategory')
    RiskCategory.objects.filter(name=CATEGORY_NAME).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0043_remove_notification_settings'),
    ]

    operations = [
        migrations.RunPython(add_category, remove_category),
    ]
