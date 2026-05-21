from django.core.management.base import BaseCommand
from django.db import transaction

from risk.models import Project
from seed_risk_data import seed_data


class Command(BaseCommand):
    help = "Delete all current projects and reseed the database from the risk workbook."

    def add_arguments(self, parser):
        parser.add_argument(
            "--seed-file",
            default="HREPL_RiskRegister_Apr2026.xlsm",
            help="Workbook path to seed from.",
        )

    def handle(self, *args, **options):
        seed_file = options["seed_file"]

        self.stdout.write(self.style.WARNING("Deleting all current projects and related project data..."))
        with transaction.atomic():
            deleted_count, _ = Project.objects.all().delete()
            self.stdout.write(f"Deleted {deleted_count} rows from the project tree.")

        self.stdout.write(self.style.WARNING(f"Reseeding from {seed_file}..."))
        seed_data(seed_file, force=True)
        self.stdout.write(self.style.SUCCESS("Reset and reseed completed successfully."))
