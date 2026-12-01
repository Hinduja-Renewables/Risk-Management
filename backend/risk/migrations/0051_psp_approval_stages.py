from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('risk', '0050_portfolio_psp_flow'),
    ]

    operations = [
        migrations.DeleteModel(name='PspApprovalFlowMember'),
        migrations.RenameField(model_name='riskchangerequest', old_name='l1_approved_by', new_name='last_stage_approved_by'),
        migrations.RenameField(model_name='riskchangerequest', old_name='l1_approved_at', new_name='last_stage_approved_at'),
        migrations.AlterField(
            model_name='riskchangerequest',
            name='last_stage_approved_by',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='stage_approved_risk_change_requests', to=settings.AUTH_USER_MODEL),
        ),
        migrations.CreateModel(
            name='PspApprovalStage',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('order', models.PositiveSmallIntegerField()),
                ('label', models.CharField(blank=True, max_length=255)),
                ('sla_hours', models.PositiveIntegerField(default=24)),
                ('tat_days', models.PositiveIntegerField(default=1)),
                ('approvers', models.ManyToManyField(blank=True, related_name='psp_approval_stages', to=settings.AUTH_USER_MODEL)),
                ('flow', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='stages', to='risk.pspapprovalflow')),
            ],
            options={'ordering': ['order'], 'unique_together': {('flow', 'order')}},
        ),
    ]
