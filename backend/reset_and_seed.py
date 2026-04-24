import os
import sys

import django
from django.db import transaction


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")
sys.path.append(os.getcwd())
django.setup()

from risk.models import Project  # noqa: E402
from seed_risk_data import seed_data  # noqa: E402


def reset_projects_and_reseed(seed_file="HREPL_RiskRegister_Apr2026.xlsm"):
    """
    Delete all current projects and cascade-remove project-owned risk data,
    then reseed from the Excel register.

    This keeps taxonomy tables intact and repopulates projects/risk entries
    from the seed workbook.
    """
    print("Deleting all current projects and cascading related project data...")
    with transaction.atomic():
        deleted_count, _ = Project.objects.all().delete()
        print(f"Deleted {deleted_count} rows from the project tree.")

    print("Reseeding database from workbook...")
    seed_data(seed_file, force=True)


if __name__ == "__main__":
    workbook = sys.argv[1] if len(sys.argv) > 1 else "HREPL_RiskRegister_Apr2026.xlsm"
    reset_projects_and_reseed(workbook)
