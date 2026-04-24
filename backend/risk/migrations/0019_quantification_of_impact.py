from django.db import migrations, models

class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0018_riskentry_cross_departments_riskchangerequest_notifications'),
    ]

    operations = [
        migrations.AddField(
            model_name='riskentry',
            name='financial_impact',
            field=models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='riskentry',
            name='other_impact',
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name='risksnapshot',
            name='financial_impact',
            field=models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='risksnapshot',
            name='other_impact',
            field=models.TextField(blank=True),
        ),
    ]
