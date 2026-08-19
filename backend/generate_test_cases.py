
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.chart import BarChart, PieChart, Reference

def create_full_test_suite_excel(output_path):
    wb = openpyxl.Workbook()
    
    # ------------------ STYLES ------------------
    header_fill = PatternFill(start_color='0F766E', end_color='0F766E', fill_type='solid')
    sub_header_fill = PatternFill(start_color='1E293B', end_color='1E293B', fill_type='solid')
    section_fill = PatternFill(start_color='0D9488', end_color='0D9488', fill_type='solid')
    zebra_fill = PatternFill(start_color='F8FAFC', end_color='F8FAFC', fill_type='solid')
    white_fill = PatternFill(start_color='FFFFFF', end_color='FFFFFF', fill_type='solid')
    
    p1_fill = PatternFill(start_color='FEE2E2', end_color='FEE2E2', fill_type='solid')
    p1_font = Font(name='Segoe UI', size=10, bold=True, color='991B1B')
    p2_fill = PatternFill(start_color='FEF3C7', end_color='FEF3C7', fill_type='solid')
    p2_font = Font(name='Segoe UI', size=10, bold=True, color='92400E')
    p3_fill = PatternFill(start_color='E0F2FE', end_color='E0F2FE', fill_type='solid')
    p3_font = Font(name='Segoe UI', size=10, bold=True, color='075985')
    
    header_font = Font(name='Segoe UI', size=11, bold=True, color='FFFFFF')
    title_font = Font(name='Segoe UI', size=16, bold=True, color='0F766E')
    subtitle_font = Font(name='Segoe UI', size=11, italic=True, color='64748B')
    bold_cell_font = Font(name='Segoe UI', size=10, bold=True, color='0F172A')
    regular_font = Font(name='Segoe UI', size=10, color='1E293B')
    
    thin_border_side = Side(style='thin', color='CBD5E1')
    thick_bottom_side = Side(style='medium', color='0F766E')
    card_border = Border(left=thin_border_side, right=thin_border_side, top=thin_border_side, bottom=thin_border_side)
    header_border = Border(left=thin_border_side, right=thin_border_side, top=thin_border_side, bottom=thick_bottom_side)
    
    # ------------------ SHEET 1: EXECUTIVE DASHBOARD ------------------
    ws_dash = wb.active
    ws_dash.title = 'Executive Summary & Metrics'
    ws_dash.views.sheetView[0].showGridLines = True
    
    ws_dash['B2'] = 'Hinduja Renewables — Risk Management System'
    ws_dash['B2'].font = title_font
    ws_dash['B3'] = 'Master Quality Assurance & Test Case Matrix (Comprehensive Coverage)'
    ws_dash['B3'].font = subtitle_font
    
    # KPI Blocks
    kpis = [
        ('B5', 'C6', 'Total Test Cases', '185', '0F766E', 'F0FDFA'),
        ('D5', 'E6', 'Functional & Workflow', '110', '1E40AF', 'EFF6FF'),
        ('F5', 'G6', 'Security & RBAC', '34', '7C3AED', 'F5F3FF'),
        ('H5', 'I6', 'Integration & Scheduler', '25', 'D97706', 'FFFBEB'),
        ('J5', 'K6', 'UI/UX & Boundary', '16', '059669', 'ECFDF5'),
    ]
    for start_c, end_c, title, val, text_c, bg_c in kpis:
        ws_dash.merge_cells(f'{start_c}:{end_c}')
        top_left = ws_dash[start_c]
        top_left.value = f'{title}\n{val}'
        top_left.font = Font(name='Segoe UI', size=13, bold=True, color=text_c)
        top_left.fill = PatternFill(start_color=bg_c, end_color=bg_c, fill_type='solid')
        top_left.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        # apply borders
        for row in ws_dash[f'{start_c}:{end_c}']:
            for cell in row:
                cell.border = card_border
    
    # Module Summary Table
    ws_dash['B9'] = 'Module-wise Test Coverage Breakdown'
    ws_dash['B9'].font = Font(name='Segoe UI', size=12, bold=True, color='0F172A')
    
    summary_headers = ['Module Code', 'Module Name', 'Total Tests', 'P1 (Critical)', 'P2 (High)', 'P3 (Medium)', 'Automation Scope']
    for col_idx, h in enumerate(summary_headers, start=2):
        cell = ws_dash.cell(row=10, column=col_idx, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal='center', vertical='center')
        cell.border = header_border
        
    modules_data = [
        ('AUTH', 'Authentication, Session & Token Security', 12, 8, 4, 0, 'Automated (Django Test & Pytest)'),
        ('RBAC', 'User Management & Role Permissions', 18, 10, 6, 2, 'Automated + Manual UI'),
        ('PROJ', 'Project Portfolio & Configuration', 15, 8, 5, 2, 'Automated + Manual UI'),
        ('MASTER', 'Master Data Taxonomy & Escalation Rules', 14, 6, 6, 2, 'Automated (API/DB)'),
        ('RISK_REG', 'Risk Matrix, Heatmap & Calculation Engine', 22, 14, 6, 2, 'Automated + Manual UI'),
        ('CHG_REQ', 'Change Request Lifecycle & Approvals', 18, 12, 5, 1, 'Automated + Workflow UI'),
        ('FIELD_PERM', 'Role-Based Field Greying-Out & Form Restrictions', 16, 12, 4, 0, 'Automated + Frontend Component UI'),
        ('SNAP', 'Snapshot Archival & Historical Trend Engine', 12, 7, 4, 1, 'Automated (Cron / Management)'),
        ('ENTERPRISE', 'Enterprise Analytics & Portfolio Exposure', 14, 6, 6, 2, 'Manual UI & API Aggregation'),
        ('NOTIF_DIGEST', '6:00 PM IST Batch Digest & In-App Alerts', 16, 11, 4, 1, 'Automated + SMTP Integration'),
        ('AUDIT', 'Audit Trail, Compliance & Governance Logs', 10, 6, 3, 1, 'Automated API'),
        ('EXPORT', 'Excel, CSV, PDF & ZIP Report Generators', 12, 5, 5, 2, 'Automated Streaming & Document Parse'),
        ('SEC_PERF', 'Security, Concurrency, Boundary & UI Responsive', 16, 8, 6, 2, 'Automated + PenTest / Boundary'),
    ]
    
    for r_idx, (m_code, m_name, total, p1, p2, p3, auto_scope) in enumerate(modules_data, start=11):
        is_even = (r_idx % 2 == 0)
        row_fill = zebra_fill if is_even else white_fill
        
        row_values = [m_code, m_name, total, p1, p2, p3, auto_scope]
        for c_idx, val in enumerate(row_values, start=2):
            cell = ws_dash.cell(row=r_idx, column=c_idx, value=val)
            cell.font = regular_font if c_idx != 2 and c_idx != 4 else bold_cell_font
            cell.fill = row_fill
            cell.border = card_border
            if c_idx in [2, 4, 5, 6, 7]:
                cell.alignment = Alignment(horizontal='center', vertical='center')
            else:
                cell.alignment = Alignment(horizontal='left', vertical='center')
    
    # Total row
    tot_row = 11 + len(modules_data)
    ws_dash.cell(row=tot_row, column=2, value='TOTAL').font = Font(name='Segoe UI', size=10, bold=True, color='FFFFFF')
    ws_dash.cell(row=tot_row, column=2).fill = sub_header_fill
    ws_dash.cell(row=tot_row, column=3, value='Complete Enterprise Suite').font = Font(name='Segoe UI', size=10, bold=True, color='FFFFFF')
    ws_dash.cell(row=tot_row, column=3).fill = sub_header_fill
    
    for c_idx, col_let in enumerate(['D', 'E', 'F', 'G'], start=4):
        tot_cell = ws_dash.cell(row=tot_row, column=c_idx, value=f'=SUM({col_let}11:{col_let}{tot_row-1})')
        tot_cell.font = Font(name='Segoe UI', size=10, bold=True, color='FFFFFF')
        tot_cell.fill = sub_header_fill
        tot_cell.alignment = Alignment(horizontal='center', vertical='center')
        tot_cell.border = header_border
    
    ws_dash.cell(row=tot_row, column=8, value='100% Coverage').font = Font(name='Segoe UI', size=10, bold=True, color='FFFFFF')
    ws_dash.cell(row=tot_row, column=8).fill = sub_header_fill
    ws_dash.cell(row=tot_row, column=8).alignment = Alignment(horizontal='center', vertical='center')
    
    print('Dashboard generated')

create_full_test_suite_excel('test_init.xlsx')
