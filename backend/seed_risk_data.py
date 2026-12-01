import calendar
import os
import django
import openpyxl
import sys
from decimal import Decimal

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')

# Add current directory to sys.path to find 'core' and 'risk'
sys.path.append(os.getcwd())

django.setup()

from risk.models import Project, RiskCategory, SubRisk, RiskEntry, RiskSnapshot, Department, Role, UserProfile, AuditLog
from django.contrib.auth.models import User


def clean_val(val, default=''):
    if val is None:
        return default
    return str(val).strip()


def to_int(val, default=1):
    try:
        if val is None or val == '':
            return default
        return int(float(val))
    except Exception:
        return default


def to_decimal(val, default=Decimal('1.0')):
    try:
        if val is None or val == '':
            return default
        return Decimal(str(val))
    except Exception:
        return default


def to_decimal_or_none(val):
    try:
        if val is None or val == '':
            return None
        cleaned = str(val).replace(',', '').replace('MWp', '').replace('MW', '').strip()
        if cleaned == '':
            return None
        return Decimal(cleaned)
    except Exception:
        return None


def is_category_cell(cell):
    if not (cell.value and cell.fill and cell.fill.fgColor):
        return False
    rgb = str(cell.fill.fgColor.rgb)
    return rgb.endswith('006666')


def seed_data(file_path, force=False, as_snapshot_date=None, user=None, portfolio=None):
    """
    Seed risk data from the Excel register.

    Idempotency rules (unless --force is passed):
      - Bootstrap admin/roles/departments: managed solely by init_admin.py.
        The seed script NEVER creates or restores these — deleted items
        stay deleted.
      - Taxonomy (categories & sub-risks): get_or_create only.
      - Projects: get_or_create (stage preserved for existing projects).
      - RiskEntry: NEW entries are created from the Excel data.
        EXISTING entries are left untouched so live production edits
        (likelihood, impact, weightage, justification, etc.) are preserved.

    Pass --force to re-run even if already seeded (bypasses the seed lock).
    """
    if not os.path.exists(file_path):
        print(f"Error: File {file_path} not found.")
        return

    # ── Seed lock ─────────────────────────────────────────────────────────────
    # Once the initial seed completes successfully it writes a SEED_COMPLETE
    # marker to AuditLog.  On every subsequent call (e.g. at deploy time) we
    # detect that marker and exit immediately — no Excel values will ever
    # overwrite production edits.
    # Use --force to bypass the lock and re-run a full import.
    if not as_snapshot_date:
        already_seeded = AuditLog.objects.filter(
            action="SEED_COMPLETE", module="System"
        ).exists()

        if already_seeded and not force:
            print("Seed lock detected (SEED_COMPLETE in AuditLog). Skipping — use --force to override.")
            return

    print(f"Starting data seeding from {file_path}...")
    if as_snapshot_date:
        print(f"  [Snapshot mode] Saving risks directly to RiskSnapshot for date {as_snapshot_date}.")
    elif force:
        print("  [FORCE mode] Existing risk entries WILL be overwritten.")
    else:
        print("  [Safe mode]  Existing risk entries will NOT be overwritten.")

    wb = openpyxl.load_workbook(file_path, data_only=True)

    # ── 1. Taxonomy from HRSPL-336 ───────────────────────────────────────────
    # NOTE: Bootstrap admin/roles are managed by init_admin.py (called at
    # deploy time). The seed script intentionally does NOT create or restore
    # departments or users — so deleted items stay deleted.
    ws_tax = wb['HRSPL-336']
    current_category = None

    print("Parsing Taxonomy...")
    for row in range(8, 80):
        c1 = ws_tax.cell(row=row, column=1)
        c2 = ws_tax.cell(row=row, column=2)

        if is_category_cell(c1):
            cat_name = clean_val(c1.value).title()
            current_category, cat_created = RiskCategory.objects.get_or_create(name=cat_name)
            if cat_created:
                print(f"  Created category: {cat_name}")
            continue

        if current_category and c2.value:
            sub_name = clean_val(c2.value)
            SubRisk.objects.get_or_create(category=current_category, name=sub_name)

    # ── 2. Projects from Dashboard ───────────────────────────────────────────
    ws_dash = wb['Dashboard']
    project_codes = []
    for row in range(6, 40):
        name_cell = ws_dash.cell(row=row, column=1)
        capacity_cell = ws_dash.cell(row=row, column=8)  # Col H in May 2026 register
        if not name_cell.value or 'Instructions' in str(name_cell.value):
            continue

        proj_code = clean_val(name_cell.value)
        capacity_mw = to_decimal_or_none(capacity_cell.value)
        # Only set stage on creation; never overwrite a stage that was manually
        # updated in production.
        project = Project.objects.filter(code=proj_code).first()
        proj_created = project is None
        # portfolio='psp' imports PSP projects only (new ones are created as PSP);
        # portfolio='utility' imports non-PSP projects only; None imports everything.
        if project and ((portfolio == 'psp' and not project.is_psp) or (portfolio == 'utility' and project.is_psp)):
            print(f"  Skipping {proj_code} (not in the selected portfolio)")
            continue
        if proj_created:
            project = Project.objects.create(
                code=proj_code, name=proj_code, stage='Pipeline', capacity_mw=capacity_mw,
                is_psp=(portfolio == 'psp'),
            )
        else:
            project.capacity_mw = capacity_mw
            project.save(update_fields=['capacity_mw', 'updated_at'])
        if proj_created:
            print(f"  Created project: {proj_code}")
        project_codes.append(proj_code)

    # ── 3. Assign new projects to all existing users ─────────────────────────
    # add() is idempotent — duplicate M2M relations are silently ignored.
    from risk.portfolio import portfolio_access
    all_projects = list(Project.objects.all())
    for profile in UserProfile.objects.select_related('user'):
        access = portfolio_access(profile.user)
        profile.assigned_projects.add(*[p for p in all_projects if ('psp' if p.is_psp else 'utility') in access])

    print(f"Importing risks for {len(project_codes)} projects...")

    created_count = 0
    skipped_count = 0
    updated_count = 0
    live_count = 0
    first_import_projects = []

    for proj_code in project_codes:
        if proj_code not in wb.sheetnames:
            print(f"  Skipping {proj_code} (sheet not found)")
            continue

        ws_p = wb[proj_code]
        project = Project.objects.get(code=proj_code)
        # First monthly snapshot ever imported for this project: it also becomes the
        # full live risk sheet, not just a history point.
        first_import = bool(as_snapshot_date) and not RiskSnapshot.objects.filter(project=project).exists()
        if first_import:
            first_import_projects.append(proj_code)

        # Sync project metadata from the sheet
        proj_name = clean_val(ws_p.cell(row=2, column=2).value)
        proj_stage = clean_val(ws_p.cell(row=2, column=4).value)
        proj_location = clean_val(ws_p.cell(row=3, column=2).value)
        proj_technology = clean_val(ws_p.cell(row=3, column=4).value)
        
        if proj_name:
            project.name = proj_name
        if proj_stage:
            project.stage = proj_stage
        if proj_location:
            project.location = proj_location
        if proj_technology:
            project.technology = proj_technology
            
        project.save()
        
        current_cat = None
        # Backfilling an older month must not overwrite newer live values. Only
        # newer month-ends count -- weekly Friday auto-snapshots don't.
        sync_live = bool(as_snapshot_date) and not any(
            d.day == calendar.monthrange(d.year, d.month)[1]
            for d in RiskSnapshot.objects.filter(
                project=project, snapshot_date__gt=as_snapshot_date
            ).values_list('snapshot_date', flat=True).distinct()
        )

        print(f"  Processing {proj_code}...", end=" ")
        p_created = p_skipped = p_updated = 0

        for r_row in range(8, 80):
            c1 = ws_p.cell(row=r_row, column=1)
            c2 = ws_p.cell(row=r_row, column=2)

            if is_category_cell(c1):
                cat_name = clean_val(c1.value).title()
                current_cat = RiskCategory.objects.filter(name=cat_name).first()
                continue

            if current_cat and c2.value:
                sub_name = clean_val(c2.value)
                # Normalize spelling mismatches (e.g. correct 'Evacuation' to 'Evactuation' to match DB taxonomy typo)
                normalized_name = sub_name.replace('Evacuation', 'Evactuation')
                sub_risk = SubRisk.objects.filter(category=current_cat, name=normalized_name).first()

                if not sub_risk:
                    continue

                if as_snapshot_date:
                    likelihood = to_int(ws_p.cell(row=r_row, column=4).value)
                    impact = to_int(ws_p.cell(row=r_row, column=5).value)
                    weight = to_decimal(ws_p.cell(row=r_row, column=6).value)
                    risk_score = (likelihood * impact * weight) / Decimal('5.0')

                    snapshot, snap_created = RiskSnapshot.objects.update_or_create(
                        project=project,
                        sub_risk=sub_risk,
                        snapshot_date=as_snapshot_date,
                        defaults={
                            'risk_score': risk_score,
                            'likelihood': likelihood,
                            'impact': impact,
                            'weightage': weight,
                            'justification': clean_val(ws_p.cell(row=r_row, column=9).value),
                            'mitigation_action': clean_val(ws_p.cell(row=r_row, column=11).value),
                        }
                    )
                    if snap_created:
                        p_created += 1
                    else:
                        p_updated += 1
                    if not sync_live:
                        continue
                    # Latest snapshot is the live state too. Only the fields the
                    # snapshot carries; save() recalculates score/trend.
                    existing = RiskEntry.objects.filter(project=project, sub_risk=sub_risk).first()
                    if existing and not first_import:
                        existing.likelihood = likelihood
                        existing.impact = impact
                        existing.weightage = weight
                        existing.justification = snapshot.justification
                        existing.mitigation_action = snapshot.mitigation_action
                        existing.save()
                        live_count += 1
                        continue
                    # No live risk yet (or the project's first import): fall through and
                    # write the live risk from the full row.
                    live_count += 1

                existing = RiskEntry.objects.filter(project=project, sub_risk=sub_risk).first()

                # Resolve owner department from column 12
                owner_raw = clean_val(ws_p.cell(row=r_row, column=12).value)
                owner_name = owner_raw.split('/')[0].strip()
                owner_dept = None
                if owner_name:
                    owner_dept, _ = Department.objects.get_or_create(name=owner_name)

                if existing and not force and not first_import:
                    # Safe mode: only update non-editable structural fields
                    # (description, owner, owner_legacy) — never touch live edits.
                    changed = False
                    new_desc = clean_val(ws_p.cell(row=r_row, column=3).value)
                    if existing.description != new_desc:
                        existing.description = new_desc
                        changed = True
                    if existing.owner != owner_dept:
                        existing.owner = owner_dept
                        existing.owner_legacy = owner_raw
                        changed = True
                    if changed:
                        # Use update() to bypass save() signal so trend/score
                        # are not recalculated from a description-only change.
                        RiskEntry.objects.filter(pk=existing.pk).update(
                            description=existing.description,
                            owner=existing.owner,
                            owner_legacy=existing.owner_legacy,
                        )
                        p_updated += 1
                    else:
                        p_skipped += 1
                else:
                    # New entry OR force mode: full upsert from Excel.
                    likelihood = to_int(ws_p.cell(row=r_row, column=4).value)
                    impact = to_int(ws_p.cell(row=r_row, column=5).value)
                    weight = to_decimal(ws_p.cell(row=r_row, column=6).value)

                    RiskEntry.objects.update_or_create(
                        project=project, sub_risk=sub_risk,
                        defaults={
                            'description': clean_val(ws_p.cell(row=r_row, column=3).value),
                            'likelihood': likelihood,
                            'impact': impact,
                            'weightage': weight,
                            'justification': clean_val(ws_p.cell(row=r_row, column=9).value),
                            'existing_control': clean_val(ws_p.cell(row=r_row, column=10).value),
                            'mitigation_action': clean_val(ws_p.cell(row=r_row, column=11).value),
                            'owner': owner_dept,
                            'owner_legacy': owner_raw,
                        }
                    )
                    if as_snapshot_date:
                        pass  # counted in live_count above
                    elif existing:
                        p_updated += 1
                    else:
                        p_created += 1

        print(f"(created={p_created}, updated={p_updated}, skipped={p_skipped})")
        created_count += p_created
        updated_count += p_updated
        skipped_count += p_skipped

    # ── 5. Audit log ─────────────────────────────────────────────────────────
    admin_user = user or User.objects.filter(is_superuser=True).first()
    mode_label = "FORCE" if force else "INITIAL"
    AuditLog.objects.create(
        user=admin_user,
        action="SEED",
        module="System",
        details=(
            f"Data import [{mode_label}] from {file_path}. "
            f"Created: {created_count}, Updated: {updated_count}, Skipped (preserved): {skipped_count}"
        ),
        ip_address="127.0.0.1"
    )

    # Write the seed lock so subsequent deploys are a silent no-op.
    # In --force mode we refresh the lock timestamp but don't remove it.
    if not as_snapshot_date and not force:
        AuditLog.objects.create(
            user=admin_user,
            action="SEED_COMPLETE",
            module="System",
            details=f"Seed lock written after successful initial import from {file_path}.",
            ip_address="127.0.0.1"
        )
        print("Seed lock written. Future deploys will skip seeding automatically.")

    print(
        f"\nDone! Created={created_count}, Updated={updated_count}, "
        f"Skipped/preserved={skipped_count}"
    )
    return {
        'created': created_count,
        'updated': updated_count,
        'skipped': skipped_count,
        'live_updated': live_count,
        'first_import_projects': first_import_projects,
    }


if __name__ == "__main__":
    force_mode = '--force' in sys.argv
    args = [a for a in sys.argv[1:] if a != '--force']
    file_arg = args[0] if args else 'HREPL_RiskRegister_Apr2026.xlsm'
    seed_data(file_arg, force=force_mode)
