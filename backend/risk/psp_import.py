import openpyxl
from django.db import transaction

from .models import Department, RiskCategory, RiskEntry, SubRisk


def _text(val):
    return "" if val is None else str(val).strip()


def _rating(val):
    """1-5 integer, or None when blank/out of range (the template ships unrated)."""
    try:
        n = int(float(val))
    except (TypeError, ValueError):
        return None
    return n if 1 <= n <= 5 else None


def import_psp_register(project, file_path, sheet_name=None, user=None):
    """
    Upsert a PSP project's risk entries from the PSP Risk Register template.

    Layout (per sheet): a header row with "Sub-Risk" in column B, then category
    rows (A set, B empty) followed by sub-risk rows:
      B sub-risk, C description, D likelihood, E impact, F weightage,
      I justification, J existing control, K mitigation action, L owner.
    The template ships unrated: a blank likelihood/impact keeps the entry's current
    rating, or 1 for a new entry (L<=2 is excluded from project scores, so these
    placeholders don't skew dashboards until someone rates them).
    """
    wb = openpyxl.load_workbook(file_path, data_only=True)
    if sheet_name:
        if sheet_name not in wb.sheetnames:
            raise ValueError(f'Sheet "{sheet_name}" not found in workbook.')
        ws = wb[sheet_name]
    else:
        ws = wb[project.code] if project.code in wb.sheetnames else wb.worksheets[0]

    header_row = next(
        (r for r in range(1, min(ws.max_row, 30) + 1) if _text(ws.cell(r, 2).value).lower() == 'sub-risk'),
        None,
    )
    if header_row is None:
        raise ValueError(f'Sheet "{ws.title}" does not match the PSP template (no "Sub-Risk" header in column B).')

    stats = {'sheet': ws.title, 'created': 0, 'updated': 0, 'unrated': 0, 'unknown_categories': [],
             'unowned': 0, 'unknown_owners': []}
    category = None
    with transaction.atomic():
        for r in range(header_row + 1, ws.max_row + 1):
            a, b = _text(ws.cell(r, 1).value), _text(ws.cell(r, 2).value)
            if a and not b:
                category = RiskCategory.objects.filter(name__iexact=a).first()
                if category is None and a not in stats['unknown_categories']:
                    stats['unknown_categories'].append(a)
                continue
            if not b or category is None:
                continue

            likelihood, impact = _rating(ws.cell(r, 4).value), _rating(ws.cell(r, 5).value)
            if likelihood is None or impact is None:
                stats['unrated'] += 1

            # Same get-or-create-by-name as adding a risk from the risk sheet.
            sub_risk, _ = SubRisk.objects.get_or_create(
                category=category, name=b, defaults={'default_description': _text(ws.cell(r, 3).value)},
            )
            entry = RiskEntry.objects.filter(project=project, sub_risk=sub_risk).first()
            created = entry is None
            if created:
                entry = RiskEntry(project=project, sub_risk=sub_risk)

            weightage = ws.cell(r, 6).value
            owner = _text(ws.cell(r, 12).value)
            entry.description = _text(ws.cell(r, 3).value)
            entry.likelihood = likelihood or entry.likelihood or 1
            entry.impact = impact or entry.impact or 1
            if isinstance(weightage, (int, float)):
                entry.weightage = weightage
            entry.justification = _text(ws.cell(r, 9).value)
            entry.existing_control = _text(ws.cell(r, 10).value)
            entry.mitigation_action = _text(ws.cell(r, 11).value)
            # "Projects / Finance" -> first part that names a real department, same split
            # as the monthly import. Unowned risks are invisible to department-scoped users.
            entry.owner = next(filter(None, (
                Department.objects.filter(name__iexact=part.strip()).first()
                for part in owner.split('/') if part.strip()
            )), None)
            if entry.owner is None and not owner:
                # Blank cell: take the Master Data owner (same sub-risk in another project).
                master = RiskEntry.objects.filter(sub_risk=sub_risk, owner__isnull=False).exclude(
                    project=project).select_related('owner').first()
                entry.owner = master.owner if master else None
            if entry.owner is None:
                stats['unowned'] += 1
                if owner and owner not in stats['unknown_owners']:
                    stats['unknown_owners'].append(owner)
            entry.owner_legacy = owner
            entry.updated_by = user
            entry.save()
            stats['created' if created else 'updated'] += 1
    return stats
