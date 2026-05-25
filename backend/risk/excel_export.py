import os
import openpyxl
from django.conf import settings
from .models import Project, RiskEntry, RiskSnapshot
from django.db.models import Avg

def export_risk_portfolio_to_excel():
    # Path to the template in backend/
    template_path = os.path.join(settings.BASE_DIR, 'HREPL_RiskRegister_Live.xlsm')
    if not os.path.exists(template_path):
        raise FileNotFoundError(f"Template Excel file not found at: {template_path}")

    # Load workbook preserving macros (keep_vba=True) and keeping formulas (data_only=False)
    wb = openpyxl.load_workbook(template_path, keep_vba=True, data_only=False)
    
    projects = Project.objects.all()
    
    # helper to clean string values
    def clean_str(val):
        if val is None:
            return ""
        return str(val).strip()

    # 1. Update Project Sheets
    for project in projects:
        sheet_name = project.code
        if sheet_name not in wb.sheetnames:
            continue
            
        ws = wb[sheet_name]
        
        # Update Project Meta Info (preserve headers, just update values)
        ws.cell(row=2, column=2, value=project.name)
        ws.cell(row=2, column=4, value=project.stage)
        if project.assessment_date:
            ws.cell(row=2, column=7, value=project.assessment_date)
        else:
            ws.cell(row=2, column=7, value="")
            
        if project.location:
            ws.cell(row=3, column=2, value=project.location)
        else:
            ws.cell(row=3, column=2, value="")
            
        if project.technology:
            ws.cell(row=3, column=4, value=project.technology)
        else:
            ws.cell(row=3, column=4, value="")
            
        if project.next_review_date:
            ws.cell(row=3, column=7, value=project.next_review_date)
        else:
            ws.cell(row=3, column=7, value="")
            
        # Update Risk Entries
        # Scan row 8 onwards
        for row in range(8, 80):
            c1 = ws.cell(row=row, column=1)
            c2 = ws.cell(row=row, column=2)
            
            # Check if it's a category header
            if not c2.value and c1.value:
                continue
                
            if c2.value:
                sub_risk_name = clean_str(c2.value)
                # Find database entry for this sub_risk and project
                entry = RiskEntry.objects.filter(project=project, sub_risk__name=sub_risk_name).first()
                if entry:
                    ws.cell(row=row, column=3, value=entry.description)
                    ws.cell(row=row, column=4, value=entry.likelihood)
                    ws.cell(row=row, column=5, value=entry.impact)
                    ws.cell(row=row, column=6, value=float(entry.weightage))
                    
                    # Trend mapping
                    trend_symbol = '−'
                    if entry.trend == 'up':
                        trend_symbol = '↑'
                    elif entry.trend == 'down':
                        trend_symbol = '↓'
                    ws.cell(row=row, column=8, value=trend_symbol)
                    
                    ws.cell(row=row, column=9, value=entry.justification)
                    ws.cell(row=row, column=10, value=entry.existing_control)
                    ws.cell(row=row, column=11, value=entry.mitigation_action)
                    
                    if entry.owner:
                        ws.cell(row=row, column=12, value=entry.owner.name)

    # 2. Update Dashboard Sheet Trend symbols
    if 'Dashboard' in wb.sheetnames:
        ws_dash = wb['Dashboard']
        for row in range(6, 40):
            code_cell = ws_dash.cell(row=row, column=1)
            if code_cell.value:
                proj_code = clean_str(code_cell.value)
                project = Project.objects.filter(code=proj_code).first()
                if project:
                    # Calculate project-level trend
                    current_avg = RiskEntry.objects.filter(project=project).aggregate(Avg('risk_score'))['risk_score__avg']
                    last_snapshot_date = RiskSnapshot.objects.filter(project=project).order_by('-snapshot_date').values_list('snapshot_date', flat=True).first()
                    trend_symbol = '−'
                    if current_avg is not None and last_snapshot_date:
                        snapshot_avg = RiskSnapshot.objects.filter(project=project, snapshot_date=last_snapshot_date).aggregate(Avg('risk_score'))['risk_score__avg']
                        if snapshot_avg is not None:
                            if float(current_avg) > float(snapshot_avg):
                                trend_symbol = '↑'
                            elif float(current_avg) < float(snapshot_avg):
                                trend_symbol = '↓'
                    
                    ws_dash.cell(row=row, column=7, value=trend_symbol)
                    
    return wb
