from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0047_enterpriserisk_risk_score'),
    ]

    operations = [
        migrations.RemoveField(model_name='project', name='is_psp'),
    ]
