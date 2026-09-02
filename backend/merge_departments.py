import argparse
import os
import django
import sys

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
sys.path.append(os.getcwd())
django.setup()

from django.db import transaction
from risk.models import Department, UserProfile, RiskEntry, Role

# NOTE: Department.name now has a DB-level unique=True constraint (added in a
# later migration than this script), so two Department rows sharing a name --
# the entire scenario this script cleans up -- can no longer exist going
# forward. It's kept for historical/emergency use (e.g. if that constraint is
# ever relaxed, or against a pre-constraint data dump) but is currently a no-op
# on this schema: the len(depts) > 1 branch below will never be reached.


def merge_departments(dry_run=False):
    print("Starting Department merge cleanup..." + (" [DRY RUN -- no changes will be made]" if dry_run else ""))

    all_names = list(Department.objects.values_list('name', flat=True).distinct())

    for name in all_names:
        depts = list(Department.objects.filter(name=name).order_by('id'))
        if len(depts) <= 1:
            continue

        primary = depts[0]
        duplicates = depts[1:]

        print(f"Merging duplicates for department: '{name}'")
        print(f"  Primary ID: {primary.id}")

        for dup in duplicates:
            print(f"  Duplicate ID: {dup.id}")

            # UserProfile.department was a singular FK when this script was first
            # written; it's a ManyToMany (`departments`) now (migrations 0023/0024)
            # -- .filter(department=dup) on the old field name would raise
            # FieldError today. .update() doesn't work on M2M either, so this
            # reassigns each profile's membership individually.
            profiles = list(UserProfile.objects.filter(departments=dup))
            verb = "Would reassign" if dry_run else "Reassigned"
            if profiles:
                print(f"    {verb} {len(profiles)} UserProfiles")
                if not dry_run:
                    for profile in profiles:
                        profile.departments.remove(dup)
                        profile.departments.add(primary)

            risk_count = RiskEntry.objects.filter(owner=dup).count()
            if risk_count:
                print(f"    {verb} {risk_count} RiskEntries")
                if not dry_run:
                    RiskEntry.objects.filter(owner=dup).update(owner=primary)

            # Known edge case, unaddressed here (same as before): if a Role with
            # the same name already exists under `primary`, this produces a
            # duplicate/conflicting role rather than merging the two.
            role_count = Role.objects.filter(department=dup).count()
            if role_count:
                print(f"    {verb} {role_count} Roles")
                if not dry_run:
                    Role.objects.filter(department=dup).update(department=primary)

            if dry_run:
                print(f"    Would delete duplicate ID {dup.id}")
            else:
                dup.delete()
                print(f"    Deleted duplicate ID {dup.id}")

    print("\nMerge cleanup completed successfully." + (" (dry run -- nothing was actually changed)" if dry_run else ""))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Merge duplicate Department rows that share the same name.")
    parser.add_argument('--dry-run', action='store_true', help="Preview what would change without modifying the database.")
    args = parser.parse_args()

    if args.dry_run:
        merge_departments(dry_run=True)
    else:
        # The whole sweep is one transaction now: an interruption or error
        # partway through used to be able to leave the DB partially merged
        # (e.g. RiskEntry reassigned but Role not yet, then the process dies
        # before the delete). Any failure now rolls back everything.
        with transaction.atomic():
            merge_departments(dry_run=False)
