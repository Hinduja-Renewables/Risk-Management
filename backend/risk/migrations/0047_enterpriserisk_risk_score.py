from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('risk', '0046_enterpriserisk_likelihood_impact_sufficient'),
    ]

    operations = [
        migrations.AddField(
            model_name='enterpriserisk',
            name='risk_score',
            field=models.FloatField(blank=True, null=True),
        ),
    ]
