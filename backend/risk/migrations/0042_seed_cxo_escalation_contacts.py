# Generated manually on 2026-09-11

from django.db import migrations

CXOS = [
    ('deepak.thakur', 'deepak.thakur@hindujarenewables.com', 'Deepak', 'Thakur'),
    ('shashikant.ranjan', 'Shashikant.ranjan@hindujarenewables.com', 'Shashikant', 'Ranjan'),
    ('milan.kumar', 'milan.kumar@hindujarenewables.com', 'Milan', 'Kumar'),
]


def create_cxo_contacts(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    for username, email, first_name, last_name in CXOS:
        user, created = User.objects.get_or_create(
            email__iexact=email,
            defaults={
                'username': username, 'email': email,
                'first_name': first_name, 'last_name': last_name,
                'is_active': False,
            },
        )
        if not created and (user.first_name, user.last_name) != (first_name, last_name):
            user.first_name, user.last_name = first_name, last_name
            user.save(update_fields=['first_name', 'last_name'])


def remove_cxo_contacts(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    User.objects.filter(email__in=[e for _, e, _, _ in CXOS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0041_escalationsetting_multi_project'),
    ]

    operations = [
        migrations.RunPython(create_cxo_contacts, remove_cxo_contacts),
    ]
