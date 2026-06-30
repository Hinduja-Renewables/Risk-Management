import os
import openpyxl
from django.conf import settings
from .models import Project, RiskEntry, RiskSnapshot
from django.db.models import Avg


def export_risk_portfolio_to_excel(month_str=None, selected_project_codes=None):
    """
    Export the risk portfolio to Excel, using the live template as a base.

    Strategy:
    - Load the template with keep_vba=True so macros and styles are preserved.
    - Remove the Dashboard sheet (it uses ArrayFormulas/INDIRECT that openpyxl cannot
      evaluate, so it would appear blank/broken). Users open the individual project sheets.
    - Update Sheet2 column E (Y/N) to control which projects appear if Dashboard is later
      manually re-added in Excel.
    - Write live risk data (D=Likelihood, E=Impact, trend, justification, etc.) into each
      selected project sheet. Leave formula columns (F=weightage, G=score) intact so Excel
      recalculates them on open.
    """
    template_path = os.path.join(settings.BASE_DIR, 'HREPL_RiskRegister_Live.xlsm')
    if not os.path.exists(template_path):
        raise FileNotFoundError(f"Template Excel file not found at: {template_path}")

    wb = openpyxl.load_workbook(template_path, keep_vba=True, data_only=False)

    # ── 1. Normalise selected project codes ─────────────────────────────────────
    all_project_codes = list(Project.objects.values_list('code', flat=True))
    if selected_project_codes is not None:
        selected_project_codes = [c.strip() for c in selected_project_codes if c.strip()]
    else:
        selected_project_codes = all_project_codes

    def clean_str(val):
        return "" if val is None else str(val).strip()

    # ── 2. Parse optional historical month ──────────────────────────────────────
    year, month = None, None
    if month_str and month_str != 'live':
        try:
            year, month = map(int, month_str.split('-'))
        except ValueError:
            pass

    # ── 3. Build a set of project codes that actually exist in the template ─────
    template_sheet_codes = set(wb.sheetnames)

    # ── 4. Update Sheet2 – column E: Y/N for Dashboard filter ───────────────────
    #
    # Sheet2 layout (from inspection):
    #   Row 3:  Header row  (D3=SheetNames, E3=Y/N)
    #   Row 4:  ArrayFormula (auto-populated – skip)
    #   Rows 5–35: Static project codes in column D, flags in column E
    #   Rows 36+: Non-project rows (legend etc.) – stop here
    #
    # Also build an ordered list of "Y" project codes so we can map Dashboard rows.
    sheet2_project_order = []   # All project codes as they appear in Sheet2 D5:D35
    if 'Sheet2' in wb.sheetnames:
        ws_s2 = wb['Sheet2']
        for row in range(5, 40):
            d_val = ws_s2.cell(row=row, column=4).value  # Column D
            if d_val is None:
                continue
            d_str = str(d_val).strip()
            # Stop if this is a non-project entry (legend etc.)
            if d_str in ('Risk Scores Legend', 'Lifecycle Risk Heatmap',
                         'Control & Mitigation Tracker', 'Sheet2', 'SheeNames'):
                continue
            sheet2_project_order.append(d_str)
            flag = 'Y' if d_str in selected_project_codes else 'N'
            ws_s2.cell(row=row, column=5).value = flag   # Column E

    # Build an ordered list of selected projects as they will appear in the Dashboard
    # (same order as Sheet2, only "Y" entries)
    dashboard_project_order = [c for c in sheet2_project_order if c in selected_project_codes]

    # ── 5. Compute trend symbols per project ────────────────────────────────────
    def compute_trend_symbol(project):
        """Return ↑, ↓ or − based on comparing current avg risk score vs last snapshot."""
        current_avg = RiskEntry.objects.filter(project=project).aggregate(
            avg=Avg('risk_score'))['avg']
        last_snapshot_date = (
            RiskSnapshot.objects.filter(project=project)
            .order_by('-snapshot_date')
            .values_list('snapshot_date', flat=True)
            .first()
        )
        if current_avg is not None and last_snapshot_date:
            snapshot_avg = RiskSnapshot.objects.filter(
                project=project, snapshot_date=last_snapshot_date
            ).aggregate(avg=Avg('risk_score'))['avg']
            if snapshot_avg is not None:
                if float(current_avg) > float(snapshot_avg):
                    return '↑'
                elif float(current_avg) < float(snapshot_avg):
                    return '↓'
        return '−'

    # ── 6. Update each project sheet ────────────────────────────────────────────
    for project in Project.objects.all():
        sheet_name = project.code
        if sheet_name not in template_sheet_codes:
            continue
        ws = wb[sheet_name]

        if project.code not in selected_project_codes:
            # Don't remove the sheet – the Dashboard ArrayFormula in col A only
            # shows projects that are "Y" in Sheet2, so the sheet can stay empty.
            # But we also don't need to touch it.
            continue

        # ── Project meta rows ────────────────────────────────────────────────
        ws.cell(row=2, column=2).value = project.name
        ws.cell(row=2, column=4).value = project.stage
        ws.cell(row=2, column=7).value = project.assessment_date or ""
        ws.cell(row=3, column=2).value = project.location or ""
        ws.cell(row=3, column=4).value = project.technology or ""
        ws.cell(row=3, column=7).value = project.next_review_date or ""

        # ── Risk data rows (rows 9 – 80) ────────────────────────────────────
        # Column mapping:
        #   B = sub-risk name (template already has it)
        #   C = description
        #   D = likelihood   ← we write
        #   E = impact       ← we write
        #   F = weightage    (formula from Lifecycle Heatmap – leave intact)
        #   G = risk score   (=D*E*F/5 formula – leave intact)
        #   H = trend
        #   I = justification
        #   J = existing control
        #   K = mitigation action
        #   L = owner
        for row in range(9, 81):
            b_val = ws.cell(row=row, column=2).value
            if not b_val:
                continue   # skip category header rows and blank rows
            sub_risk_name = clean_str(b_val)

            if year and month:
                # Historical snapshot mode
                snap = RiskSnapshot.objects.filter(
                    project=project,
                    sub_risk__name=sub_risk_name,
                    snapshot_date__year=year,
                    snapshot_date__month=month,
                ).order_by('-snapshot_date').first()
                if snap:
                    # For historical data write the computed score directly into G
                    # (overrides the formula, which is acceptable for a snapshot export)
                    ws.cell(row=row, column=7).value = float(snap.risk_score)
                    ws.cell(row=row, column=8).value = '−'
                    ws.cell(row=row, column=9).value = snap.justification or ""
                    ws.cell(row=row, column=11).value = snap.mitigation_action or ""
            else:
                # Live data mode
                entry = RiskEntry.objects.filter(
                    project=project, sub_risk__name=sub_risk_name
                ).first()
                if entry:
                    ws.cell(row=row, column=3).value = entry.description or ""
                    ws.cell(row=row, column=4).value = int(entry.likelihood)
                    ws.cell(row=row, column=5).value = int(entry.impact)
                    # Leave column F (weightage formula) and G (score formula) intact

                    trend_map = {'up': '↑', 'down': '↓', 'stable': '−', 'new': '−'}
                    ws.cell(row=row, column=8).value = trend_map.get(entry.trend, '−')
                    ws.cell(row=row, column=9).value = entry.justification or ""
                    ws.cell(row=row, column=10).value = entry.existing_control or ""
                    ws.cell(row=row, column=11).value = entry.mitigation_action or ""
                    if entry.owner:
                        ws.cell(row=row, column=12).value = entry.owner.name
                    elif entry.owner_legacy:
                        ws.cell(row=row, column=12).value = entry.owner_legacy

    # ── 7. Remove the Dashboard sheet ───────────────────────────────────────────
    #
    # The Dashboard relies on ArrayFormulas and INDIRECT() that openpyxl cannot
    # evaluate. Leaving it in the export would result in an empty/broken sheet.
    # We remove it so users get a clean workbook containing only the individual
    # project sheets (and the supporting sheets like Sheet2, Lifecycle Heatmap, etc.).
    #
    if 'Dashboard' in wb.sheetnames:
        wb.remove(wb['Dashboard'])

    # ── 8. Remove sheets for unselected projects ─────────────────────────────────
    # Keep only the project sheets the user chose, plus all non-project sheets.
    non_project_sheets = {
        'Sheet1', 'Sheet2', 'Risk Scores Legend',
        'Lifecycle Risk Heatmap', 'Control & Mitigation Tracker',
    }
    for sheet_name in list(wb.sheetnames):
        if sheet_name in non_project_sheets:
            continue
        # Check if this sheet corresponds to a project not in the selection
        proj = Project.objects.filter(code=sheet_name).first()
        if proj and proj.code not in selected_project_codes:
            wb.remove(wb[sheet_name])

    return wb
