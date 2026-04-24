"""
Management command: send_reminder_emails

Sends three types of reminder/confirmatory emails:
1. Assessment date reminder (2 days before assessment_date)
2. Pending action reminder (PENDING requests older than 2 days)
3. Confirmatory pre-review email (3 days before next_review_date)

Scheduled via django-crontab in settings.py (9:00 AM IST, weekdays).

Usage:
    python manage.py send_reminder_emails             # Send all reminders
    python manage.py send_reminder_emails --dry-run    # Preview without sending
    python manage.py send_reminder_emails --type assessment  # Only assessment reminders
    python manage.py send_reminder_emails --type pending     # Only pending action reminders
    python manage.py send_reminder_emails --type review      # Only confirmatory review emails
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Send reminder and confirmatory emails for assessments, pending actions, and reviews'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Preview what would be sent without actually sending emails',
        )
        parser.add_argument(
            '--type',
            type=str,
            choices=['assessment', 'pending', 'review', 'all'],
            default='all',
            help='Type of reminder to send (default: all)',
        )

    def handle(self, *args, **options):
        from risk.email_utils import (
            send_assessment_reminders,
            send_pending_action_reminders,
            send_confirmatory_review_emails,
        )
        from risk.models import Project, RiskChangeRequest
        from datetime import timedelta

        dry_run = options['dry_run']
        reminder_type = options['type']
        now = timezone.now()
        today = now.date()

        self.stdout.write(f"\n{'='*60}")
        self.stdout.write(f"  Reminder Emails -- {now.strftime('%A, %d %B %Y %I:%M %p')}")
        self.stdout.write(f"{'='*60}\n")

        # 1. Assessment Date Reminders (2 days before)
        if reminder_type in ('all', 'assessment'):
            self.stdout.write("[DATE] Assessment Date Reminders (2 days before):")
            target_date = today + timedelta(days=2)
            projects = Project.objects.filter(assessment_date=target_date)

            if projects.exists():
                for p in projects:
                    self.stdout.write(f"  * {p.code} -- {p.name} (Assessment: {p.assessment_date})")

                if dry_run:
                    self.stdout.write(self.style.WARNING(
                        f"  [DRY-RUN] Would send assessment reminders for {projects.count()} project(s)."
                    ))
                else:
                    try:
                        count = send_assessment_reminders()
                        self.stdout.write(self.style.SUCCESS(
                            f"  [OK] Sent assessment reminders to {count} user(s)."
                        ))
                    except Exception as e:
                        self.stdout.write(self.style.ERROR(f"  [ERROR] Failed: {e}"))
                        logger.error(f"Assessment reminders failed: {e}")
            else:
                self.stdout.write("  [--] No projects with assessment date in 2 days.\n")

        # 2. Pending Action Reminders (no action in 2 days)
        if reminder_type in ('all', 'pending'):
            self.stdout.write("\n[CLOCK] Pending Action Reminders (> 2 days old):")
            threshold = now - timedelta(days=2)
            stale = RiskChangeRequest.objects.filter(
                status='PENDING',
                created_at__lte=threshold,
            ).select_related('project', 'requested_by')

            if stale.exists():
                for req in stale:
                    self.stdout.write(
                        f"  * {req.project.code} -- {req.request_type} by "
                        f"{req.requested_by.username if req.requested_by else '?'} "
                        f"(since {req.created_at.strftime('%d %b %Y')})"
                    )

                if dry_run:
                    self.stdout.write(self.style.WARNING(
                        f"  [DRY-RUN] Would send pending action reminders for {stale.count()} request(s)."
                    ))
                else:
                    try:
                        count = send_pending_action_reminders()
                        self.stdout.write(self.style.SUCCESS(
                            f"  [OK] Sent pending action reminders to {count} user(s)."
                        ))
                    except Exception as e:
                        self.stdout.write(self.style.ERROR(f"  [ERROR] Failed: {e}"))
                        logger.error(f"Pending action reminders failed: {e}")
            else:
                self.stdout.write("  [--] No stale pending requests.\n")

        # 3. Confirmatory Pre-Review Emails (3 days before review date)
        if reminder_type in ('all', 'review'):
            self.stdout.write("\n[LIST] Confirmatory Pre-Review Emails (3 days before):")
            target_date = today + timedelta(days=3)
            projects = Project.objects.filter(next_review_date=target_date)

            if projects.exists():
                for p in projects:
                    self.stdout.write(f"  * {p.code} -- {p.name} (Review: {p.next_review_date})")

                if dry_run:
                    self.stdout.write(self.style.WARNING(
                        f"  [DRY-RUN] Would send confirmatory emails for {projects.count()} project(s)."
                    ))
                else:
                    try:
                        count = send_confirmatory_review_emails()
                        self.stdout.write(self.style.SUCCESS(
                            f"  [OK] Sent confirmatory emails to {count} user(s)."
                        ))
                    except Exception as e:
                        self.stdout.write(self.style.ERROR(f"  [ERROR] Failed: {e}"))
                        logger.error(f"Confirmatory review emails failed: {e}")
            else:
                self.stdout.write("  [--] No projects with review date in 3 days.\n")

        self.stdout.write(f"\n{'='*60}")
        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN complete. No emails were sent."))
        else:
            self.stdout.write(self.style.SUCCESS("Reminder emails complete."))
        self.stdout.write(f"{'='*60}\n")
