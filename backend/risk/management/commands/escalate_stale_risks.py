"""
Management command: escalate_stale_risks

Escalates any risk entry whose Risk Score is greater than 2 and that hasn't
been updated/acknowledged by its owning department in 45+ days. Staleness is
measured from `owner_last_acknowledged_at` (falling back to `updated_at` for
risks an owner has never acknowledged), not from any admin/approver edit made
on the owner's behalf. Escalations go to the risk's owning department head
(Department.head), plus any additional recipients/CC configured via
EscalationSetting (global or project-scoped).

Risks are grouped by (project, department head) so a project with several
stale risks under the same head produces a single combined email rather
than one per risk. A risk is only re-escalated once its most recent
RiskEscalation is itself 45+ days old, so an unresolved risk re-escalates
roughly every 45 days rather than on every daily run.

Scheduled via django-crontab in settings.py (daily, since staleness is
date-based and not tied to business days).

Usage:
    python manage.py escalate_stale_risks             # Run escalation sweep
    python manage.py escalate_stale_risks --dry-run    # Preview without sending
"""

from django.core.management.base import BaseCommand
from django.db.models.functions import Coalesce
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Escalate risks with Risk Score > 2 that have been unchanged for 45+ days'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Preview what would be escalated without sending emails',
        )

    def handle(self, *args, **options):
        from risk.models import RiskEntry, RiskEscalation
        from risk.email_utils import notify_risk_escalation, resolve_escalation_extra_recipients

        dry_run = options['dry_run']
        now = timezone.now()
        threshold = now - timedelta(days=45)

        self.stdout.write(f"\n{'='*60}")
        self.stdout.write(f"  Risk Escalation Sweep -- {now.strftime('%A, %d %B %Y %I:%M %p')}")
        self.stdout.write(f"{'='*60}\n")

        candidates = RiskEntry.objects.annotate(
            last_owner_activity=Coalesce('owner_last_acknowledged_at', 'updated_at')
        ).filter(
            risk_score__gt=Decimal('2'),
            last_owner_activity__lte=threshold,
        ).select_related('project', 'sub_risk__category', 'owner', 'owner__head')

        eligible = []
        for risk in candidates:
            last_escalation = risk.escalations.order_by('-escalated_at').first()
            if last_escalation and last_escalation.escalated_at > threshold:
                continue
            eligible.append(risk)

        if not eligible:
            self.stdout.write("  [--] No risks are due for escalation.\n")
            self.stdout.write(f"{'='*60}\n")
            return

        groups = {}
        for risk in eligible:
            dept_head = risk.owner.head if risk.owner else None
            key = (risk.project_id, dept_head.id if dept_head else None)
            groups.setdefault(key, {'project': risk.project, 'dept_head': dept_head, 'risks': []})
            groups[key]['risks'].append(risk)

        emails_sent = 0
        risks_escalated = 0

        for (project_id, head_id), group in groups.items():
            project = group['project']
            dept_head = group['dept_head']
            group_risks = group['risks']

            for risk in group_risks:
                self.stdout.write(
                    f"  * {project.code} / {risk.sub_risk.category.name} / {risk.sub_risk.name} "
                    f"(Score {risk.risk_score}, owner last active {risk.last_owner_activity.strftime('%d %b %Y')})"
                )

            extra_recipients, cc_recipients = resolve_escalation_extra_recipients(project)

            if not dept_head and not extra_recipients:
                self.stdout.write(self.style.WARNING(
                    f"    [SKIP] No department head or escalation recipients configured for "
                    f"project {project.code}; skipping {len(group_risks)} risk(s)."
                ))
                continue

            if dry_run:
                self.stdout.write(self.style.WARNING(
                    f"    [DRY-RUN] Would send one email for {len(group_risks)} risk(s) in "
                    f"{project.code} to {dept_head.username if dept_head else '(none)'} "
                    f"+ {len(extra_recipients)} extra recipient(s)."
                ))
                continue

            try:
                sent = notify_risk_escalation(group_risks, project, dept_head, extra_recipients, cc_recipients, manual=False)
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"    [ERROR] Failed to send escalation email: {e}"))
                logger.error(f"Escalation email failed for project {project.code}: {e}")
                continue

            if not sent:
                self.stdout.write(self.style.ERROR(f"    [ERROR] Escalation email was not sent for {project.code}."))
                continue

            for risk in group_risks:
                RiskEscalation.objects.create(risk_entry=risk, risk_score_at_escalation=risk.risk_score)
            emails_sent += 1
            risks_escalated += len(group_risks)
            self.stdout.write(self.style.SUCCESS(f"    [OK] Escalation email sent for {len(group_risks)} risk(s)."))

        self.stdout.write(f"\n{'='*60}")
        if dry_run:
            self.stdout.write(self.style.WARNING(f"DRY RUN complete. {len(eligible)} risk(s) would be escalated."))
        else:
            self.stdout.write(self.style.SUCCESS(f"Escalation sweep complete: {emails_sent} email(s) sent, {risks_escalated} risk(s) escalated."))
        self.stdout.write(f"{'='*60}\n")
