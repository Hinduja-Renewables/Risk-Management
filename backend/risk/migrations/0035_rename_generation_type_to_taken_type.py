from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0034_riskentry_mitigation_delta_measure_and_more'),
    ]

    operations = [
        migrations.RenameField(
            model_name='project',
            old_name='generation_type',
            new_name='taken_type',
        ),
    ]
