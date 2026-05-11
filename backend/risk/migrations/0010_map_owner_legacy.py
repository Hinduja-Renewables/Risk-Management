from django.db import migrations, models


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
    pass  # No-op


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0009_owner_to_department_fk'),
    ]

    operations = [
        migrations.RunPython(map_legacy_to_department, reverse_copy),
    ]
