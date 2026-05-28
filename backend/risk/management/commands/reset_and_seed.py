import datetime
from django.core.management.base import BaseCommand
from django.db import transaction

from risk.models import Project, RiskEntry, RiskSnapshot, RiskChangeRequest, InAppNotification, ProjectAttachment, NotificationSetting
from seed_risk_data import seed_data


class Command(BaseCommand):
    help = "Delete all current projects and reseed the database from April 2026, May 2026, and Live registers."

    def add_arguments(self, parser):
        parser.add_argument(
            "--seed-file",
            default="HREPL_RiskRegister_Live.xlsm",
            help="Live workbook path to seed from.",
        )
        parser.add_argument(
            "--past-file",
            default="HREPL_RiskRegister_Apr2026.xlsm",
            help="April workbook path to seed snapshots from.",
        )
        parser.add_argument(
            "--may-file",
            default="HREPL_RiskRegister_May2026.xlsm",
            help="May workbook path to seed snapshots from.",
        )

    def handle(self, *args, **options):
        seed_file = options["seed_file"]
        past_file = options["past_file"]
        may_file = options["may_file"]

        self.stdout.write(self.style.WARNING("Deleting all current projects and related project data..."))
        with transaction.atomic():
            # Explicitly delete dependent objects to avoid FK violations if CASCADE is not working at DB level
            RiskChangeRequest.objects.all().delete()
            RiskEntry.objects.all().delete()
            RiskSnapshot.objects.all().delete()
            InAppNotification.objects.all().delete()
            ProjectAttachment.objects.all().delete()
            NotificationSetting.objects.all().delete()
            
            deleted_count, _ = Project.objects.all().delete()
            self.stdout.write(f"Deleted {deleted_count} rows from the project tree.")

        self.stdout.write(self.style.WARNING(f"Reseeding past snapshots from {past_file}..."))
        # Seed past data as snapshots for 2026-04-30
        seed_data(past_file, force=True, as_snapshot_date=datetime.date(2026, 4, 30))

        self.stdout.write(self.style.WARNING(f"Reseeding past snapshots from {may_file}..."))
        # Seed past data as snapshots for 2026-05-31
        seed_data(may_file, force=True, as_snapshot_date=datetime.date(2026, 5, 31))

        self.stdout.write(self.style.WARNING(f"Reseeding live entries from {seed_file}..."))
        # Seed live data as current entries
        seed_data(seed_file, force=True)
#C
        self.stdout.write(self.style.SUCCESS("Reset and reseed completed successfully for all registers."))
