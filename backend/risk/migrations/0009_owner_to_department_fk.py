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
    # Use update() for performance and memory efficiency
    print("Backing up owner names to owner_legacy...")
    count = RiskEntry.objects.exclude(owner='').update(owner_legacy=models.F('owner'))
    print(f"  Successfully backed up {count} records.")


def map_legacy_to_department(apps, schema_editor):
    """Create Department records and set the FK on each RiskEntry."""
    RiskEntry = apps.get_model('risk', 'RiskEntry')
    Department = apps.get_model('risk', 'Department')

    total = RiskEntry.objects.exclude(owner_legacy='').count()
    if total == 0:
        print("No legacy owners to map.")
        return

    print(f"Mapping {total} legacy owners to Department objects...")
    
    # Use .iterator() to prevent OOM on large datasets
    for i, entry in enumerate(RiskEntry.objects.exclude(owner_legacy='').iterator()):
        text = entry.owner_legacy.strip()
        if not text:
            continue

        # Handle slash-separated owners like "Business Development/Legal" — use first
        primary = text.split('/')[0].strip()
        if not primary:
            continue

        # Use filter().first() instead of get_or_create to avoid MultipleObjectsReturned
        # if the database has non-unique department names.
        dept = Department.objects.filter(name=primary).first()
        if not dept:
            dept = Department.objects.create(name=primary)
            
        entry.owner = dept
        entry.save(update_fields=['owner'])
        
        if (i + 1) % 100 == 0:
            print(f"  Processed {i + 1}/{total} records...")
    
    print("Successfully mapped all legacy owners.")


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
