"""
Management command: send_weekly_digest

Sends the same role-specific "summary of undone work" digest as
send_daily_digest, on a weekly cadence (Thursday 2:00 PM IST) instead of
daily. Runs alongside the daily digest, not instead of it.

Usage:
    python manage.py send_weekly_digest           # Send all digests
    python manage.py send_weekly_digest --dry-run  # Preview without sending
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Send weekly risk digest emails to all users (User, Admin, Super Admin)'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Preview what would be sent without actually sending emails',
        )

    def handle(self, *args, **options):
        from datetime import timedelta
        from risk.permissions import get_super_admins, get_project_admins, get_regular_users
        from risk.email_utils import send_daily_digest_for_user

        dry_run = options['dry_run']
        now = timezone.now()
        since = now - timedelta(days=7)

        self.stdout.write(f"\n{'='*60}")
        self.stdout.write(f"  Weekly Risk Digest -- {now.strftime('%A, %d %B %Y %I:%M %p')}")
        self.stdout.write(f"{'='*60}\n")

        total_sent = 0
        total_skipped = 0

        groups = [
            ('Super Admins', get_super_admins(), 'super_admin'),
            ('Admins', get_project_admins(), 'admin'),
            ('Users', get_regular_users(), 'user'),
        ]

        for label, users, role_type in groups:
            self.stdout.write(f"\n[EMAIL] {label} ({users.count()}):")
            for user in users:
                if dry_run:
                    self.stdout.write(f"  [DRY-RUN] Would send to: {user.username} ({user.email})")
                    total_skipped += 1
                    continue
                try:
                    result = send_daily_digest_for_user(user, role_type, since=since, digest_kind='weekly')
                    if result:
                        self.stdout.write(self.style.SUCCESS(f"  [OK] Sent to {user.username} ({user.email})"))
                        total_sent += 1
                    else:
                        self.stdout.write(f"  [SKIP] Skipped {user.username} (no activity / no email)")
                        total_skipped += 1
                except Exception as e:
                    self.stdout.write(self.style.ERROR(f"  [ERROR] Failed for {user.username}: {e}"))
                    logger.error(f"Weekly digest failed for {user.username}: {e}")

        self.stdout.write(f"\n{'='*60}")
        if dry_run:
            self.stdout.write(self.style.WARNING(f"DRY RUN complete. Would have processed {total_skipped} users."))
        else:
            self.stdout.write(self.style.SUCCESS(f"Digest complete: {total_sent} sent, {total_skipped} skipped."))
        self.stdout.write(f"{'='*60}\n")
