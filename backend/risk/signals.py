"""
Every mutating path in this app -- viewsets, management commands, the Excel
importers, django-admin -- goes through the ORM, so a handful of model signals
covers all of them at once.

Bulk paths (`bulk_create`, queryset `.delete()`) are the exception: they either
skip signals or fire one per row, so those two call sites broadcast explicitly
instead (see EnterpriseRiskViewSet.import_excel and the snapshot job).
"""
from django.contrib.auth.models import User
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import (
    AuditLog, Department, EnterpriseRisk, InAppNotification, Project, Role,
    RiskCategory, RiskChangeRequest, RiskEntry, RiskSnapshot, SubRisk, UserProfile,
)
from .realtime import broadcast

CHANGED = [post_save, post_delete]


@receiver(CHANGED, sender=RiskEntry)
def _risks_changed(sender, instance, **kwargs):
    broadcast('risks', project=instance.project_id)


@receiver(CHANGED, sender=RiskChangeRequest)
def _approvals_changed(sender, instance, **kwargs):
    broadcast('approvals', project=instance.project_id)


@receiver(CHANGED, sender=Project)
def _projects_changed(sender, instance, **kwargs):
    broadcast('projects', project=instance.pk)


@receiver(CHANGED, sender=RiskSnapshot)
def _snapshots_changed(sender, instance, **kwargs):
    broadcast('snapshots', project=instance.project_id)


@receiver(CHANGED, sender=EnterpriseRisk)
def _enterprise_risks_changed(sender, instance, **kwargs):
    broadcast('enterprise-risks')


@receiver(post_save, sender=AuditLog)
def _audit_logs_changed(sender, instance, **kwargs):
    broadcast('audit-logs')


@receiver(CHANGED, sender=Department)
@receiver(CHANGED, sender=Role)
@receiver(CHANGED, sender=UserProfile)
@receiver(CHANGED, sender=User)
def _admin_changed(sender, instance, **kwargs):
    broadcast('admin')


@receiver(CHANGED, sender=RiskCategory)
@receiver(CHANGED, sender=SubRisk)
def _master_data_changed(sender, instance, **kwargs):
    broadcast('master-data')


@receiver(post_save, sender=InAppNotification)
def _notification_changed(sender, instance, created, **kwargs):
    broadcast('notifications', group=f'user.{instance.user_id}', created=created)
