"""
Migration: Convert RiskEntry.owner from CharField to ForeignKey(Department).

Steps:
1. Add owner_legacy CharField
2. Copy existing owner text → owner_legacy (data migration)
3. Remove old owner CharField
4. Add new owner ForeignKey to Department
5. Map owner_legacy text → Department FK (data migration)
"""
import django.db.models.deletion
from django.db import migrations, models


def copy_owner_to_legacy(apps, schema_editor):
    """Copy the free-text owner values into owner_legacy before we drop the column."""
    RiskEntry = apps.get_model('risk', 'RiskEntry')
    for entry in RiskEntry.objects.all():
        if entry.owner:
            entry.owner_legacy = entry.owner
            entry.save(update_fields=['owner_legacy'])


def map_legacy_to_department(apps, schema_editor):
    """Create Department records and set the FK on each RiskEntry."""
    RiskEntry = apps.get_model('risk', 'RiskEntry')
    Department = apps.get_model('risk', 'Department')

    for entry in RiskEntry.objects.all():
        text = entry.owner_legacy or ''
        if not text:
            continue

        # Handle slash-separated owners like "Business Development/Legal" — use first
        primary = text.split('/')[0].strip()
        if not primary:
            continue

        dept, _ = Department.objects.get_or_create(name=primary)
        entry.owner = dept
        entry.save(update_fields=['owner'])


def reverse_copy(apps, schema_editor):
    pass  # No-op, reverse handled by full reverse


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0008_projectattachment'),
    ]

    operations = [
        # Step 1: Add owner_legacy to hold the text temporarily
        migrations.AddField(
            model_name='riskentry',
            name='owner_legacy',
            field=models.CharField(blank=True, help_text='Legacy text owner, kept for migration', max_length=255),
        ),

        # Step 2: Copy current owner text → owner_legacy
        migrations.RunPython(copy_owner_to_legacy, reverse_copy),

        # Step 3: Remove old owner CharField
        migrations.RemoveField(
            model_name='riskentry',
            name='owner',
        ),

        # Step 4: Add new owner as ForeignKey to Department
        migrations.AddField(
            model_name='riskentry',
            name='owner',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='risk_entries',
                to='risk.department',
            ),
        ),

        # Step 5: Map owner_legacy text → Department FK
        migrations.RunPython(map_legacy_to_department, reverse_copy),
    ]
