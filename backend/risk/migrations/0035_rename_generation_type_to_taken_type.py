from django.db import migrations


def _existing_columns(schema_editor):
    with schema_editor.connection.cursor() as cursor:
        return {
            col.name
            for col in schema_editor.connection.introspection.get_table_description(
                cursor, 'risk_project'
            )
        }


def rename_forwards(apps, schema_editor):
    # ponytail: production's column state has drifted from migration history before,
    # so check what's actually there instead of assuming 'generation_type' exists.
    columns = _existing_columns(schema_editor)
    if 'taken_type' in columns:
        return
    if 'generation_type' in columns:
        schema_editor.execute('ALTER TABLE risk_project RENAME COLUMN generation_type TO taken_type')
    else:
        schema_editor.execute("ALTER TABLE risk_project ADD COLUMN taken_type varchar(100) NOT NULL DEFAULT ''")


def rename_backwards(apps, schema_editor):
    columns = _existing_columns(schema_editor)
    if 'generation_type' in columns:
        return
    if 'taken_type' in columns:
        schema_editor.execute('ALTER TABLE risk_project RENAME COLUMN taken_type TO generation_type')


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0034_riskentry_mitigation_delta_measure_and_more'),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunPython(rename_forwards, rename_backwards),
            ],
            state_operations=[
                migrations.RenameField(
                    model_name='project',
                    old_name='generation_type',
                    new_name='taken_type',
                ),
            ],
        ),
    ]
