"""
Management command: send_daily_digest

Sends role-specific daily digest emails at 6:00 PM IST (weekdays).
Scheduled via django-crontab in settings.py.

Usage:
    python manage.py send_daily_digest           # Send all digests
    python manage.py send_daily_digest --dry-run  # Preview without sending
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Send daily risk digest emails to all users (User, Admin, Super Admin)'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Preview what would be sent without actually sending emails',
        )

    def handle(self, *args, **options):
        from risk.permissions import get_super_admins, get_project_admins, get_regular_users
        from risk.email_utils import send_daily_digest_for_user

        dry_run = options['dry_run']
        now = timezone.now()

        self.stdout.write(f"\n{'='*60}")
        self.stdout.write(f"  Daily Risk Digest -- {now.strftime('%A, %d %B %Y %I:%M %p')}")
        self.stdout.write(f"{'='*60}\n")

        # Check if it's a weekday
        if now.weekday() >= 5:  # Saturday=5, Sunday=6
            self.stdout.write(self.style.WARNING("Today is a weekend. Skipping digest."))
            return

        total_sent = 0
        total_skipped = 0

        # 1. Super Admins
        super_admins = get_super_admins()
        self.stdout.write(f"\n[EMAIL] Super Admins ({super_admins.count()}):")
        for user in super_admins:
            if dry_run:
                self.stdout.write(f"  [DRY-RUN] Would send to: {user.username} ({user.email})")
                total_skipped += 1
            else:
                try:
                    result = send_daily_digest_for_user(user, 'super_admin')
                    if result:
                        self.stdout.write(self.style.SUCCESS(f"  [OK] Sent to {user.username} ({user.email})"))
                        total_sent += 1
                    else:
                        self.stdout.write(f"  [SKIP] Skipped {user.username} (no activity / no email)")
                        total_skipped += 1
                except Exception as e:
                    self.stdout.write(self.style.ERROR(f"  [ERROR] Failed for {user.username}: {e}"))
                    logger.error(f"Daily digest failed for {user.username}: {e}")

        # 2. Project Admins
        admins = get_project_admins()
        self.stdout.write(f"\n[EMAIL] Admins ({admins.count()}):")
        for user in admins:
            if dry_run:
                self.stdout.write(f"  [DRY-RUN] Would send to: {user.username} ({user.email})")
                total_skipped += 1
            else:
                try:
                    result = send_daily_digest_for_user(user, 'admin')
                    if result:
                        self.stdout.write(self.style.SUCCESS(f"  [OK] Sent to {user.username} ({user.email})"))
                        total_sent += 1
                    else:
                        self.stdout.write(f"  [SKIP] Skipped {user.username} (no activity / no email)")
                        total_skipped += 1
                except Exception as e:
                    self.stdout.write(self.style.ERROR(f"  [ERROR] Failed for {user.username}: {e}"))
                    logger.error(f"Daily digest failed for {user.username}: {e}")

        # 3. Regular Users
        users = get_regular_users()
        self.stdout.write(f"\n[EMAIL] Users ({users.count()}):")
        for user in users:
            if dry_run:
                self.stdout.write(f"  [DRY-RUN] Would send to: {user.username} ({user.email})")
                total_skipped += 1
            else:
                try:
                    result = send_daily_digest_for_user(user, 'user')
                    if result:
                        self.stdout.write(self.style.SUCCESS(f"  [OK] Sent to {user.username} ({user.email})"))
                        total_sent += 1
                    else:
                        self.stdout.write(f"  [SKIP] Skipped {user.username} (no activity / no email)")
                        total_skipped += 1
                except Exception as e:
                    self.stdout.write(self.style.ERROR(f"  [ERROR] Failed for {user.username}: {e}"))
                    logger.error(f"Daily digest failed for {user.username}: {e}")

        self.stdout.write(f"\n{'='*60}")
        if dry_run:
            self.stdout.write(self.style.WARNING(f"DRY RUN complete. Would have processed {total_skipped} users."))
        else:
            self.stdout.write(self.style.SUCCESS(f"Digest complete: {total_sent} sent, {total_skipped} skipped."))
        self.stdout.write(f"{'='*60}\n")
