import os
import django
import openpyxl
import sys
from datetime import datetime
from decimal import Decimal

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')

# Add current directory to sys.path to find 'core' and 'risk'
sys.path.append(os.getcwd())

django.setup()

from risk.models import Project, RiskCategory, SubRisk, RiskEntry, Department, Role, UserProfile, AuditLog
from django.contrib.auth.models import User

def clean_val(val, default=''):
    if val is None: return default
    return str(val).strip()

def to_int(val, default=1):
    try:
        if val is None or val == '': return default
        return int(float(val))
    except:
        return default

def to_decimal(val, default=Decimal('1.0')):
    try:
        if val is None or val == '': return default
        return Decimal(str(val))
    except:
        return default

def is_category_cell(cell):
    if not (cell.value and cell.fill and cell.fill.fgColor):
        return False
    rgb = str(cell.fill.fgColor.rgb)
    return rgb.endswith('006666')

def seed_data(file_path):
    if not os.path.exists(file_path):
        print(f"Error: File {file_path} not found.")
        return

    print(f"Starting data seeding from {file_path}...")
    
    wb = openpyxl.load_workbook(file_path, data_only=True)

    # 1. Departments & Roles
    dept = Department.objects.filter(name="Management").first()
    if not dept:
        dept = Department.objects.create(name="Management")
        
    admin_role = Role.objects.filter(name="Administrator", department=dept).first()
    if not admin_role:
        admin_role = Role.objects.create(
            name="Administrator", 
            department=dept,
            module_permissions={"all": "edit"},
            column_permissions={"all": "edit"}
        )
    if not admin_role.module_permissions:
        admin_role.module_permissions = {"all": "edit"}
        admin_role.column_permissions = {"all": "edit"}
        admin_role.save()

    # 2. Taxonomy from HRSPL-336
    ws_tax = wb['HRSPL-336']
    current_category = None
    
    print("Parsing Taxonomy...")
    for row in range(8, 80):
        c1 = ws_tax.cell(row=row, column=1)
        c2 = ws_tax.cell(row=row, column=2)
        
        if is_category_cell(c1):
            cat_name = clean_val(c1.value).title()
            current_category = RiskCategory.objects.filter(name=cat_name).first()
            if not current_category:
                current_category = RiskCategory.objects.create(name=cat_name)
            print(f"  Category: {cat_name}")
            continue
            
        if current_category and c2.value:
            sub_name = clean_val(c2.value)
            SubRisk.objects.get_or_create(category=current_category, name=sub_name)

    # 3. Projects from Dashboard
    ws_dash = wb['Dashboard']
    project_codes = []
    for row in range(6, 40):
        name_cell = ws_dash.cell(row=row, column=1)
        if not name_cell.value or 'Instructions' in str(name_cell.value): continue
            
        proj_code = clean_val(name_cell.value)
        project, _ = Project.objects.update_or_create(code=proj_code, defaults={'name': proj_code, 'stage': 'Pipeline'})
        project_codes.append(proj_code)

    # 4. Assign projects to all existing users so they can see them
    print("Assigning projects to users...")
    all_projects = Project.objects.all()
    for profile in UserProfile.objects.all():
        profile.assigned_projects.add(*all_projects)
        print(f"  Assigned projects to {profile.user.username}")

    print(f"Importing risks for {len(project_codes)} projects...")
    
    risk_count = 0
    for proj_code in project_codes:
        if proj_code not in wb.sheetnames:
            print(f"  Skipping {proj_code} (sheet not found)")
            continue
            
        ws_p = wb[proj_code]
        project = Project.objects.get(code=proj_code)
        current_cat = None
        
        print(f"  Processing {proj_code}...", end=" ")
        p_risk_count = 0
        for r_row in range(8, 80):
            c1 = ws_p.cell(row=r_row, column=1)
            c2 = ws_p.cell(row=r_row, column=2)
            
            if is_category_cell(c1):
                cat_name = clean_val(c1.value).title()
                current_cat = RiskCategory.objects.filter(name=cat_name).first()
                continue
            
            if current_cat and c2.value:
                sub_name = clean_val(c2.value)
                sub_risk = SubRisk.objects.filter(category=current_cat, name=sub_name).first()
                
                if sub_risk:
                    likelihood = to_int(ws_p.cell(row=r_row, column=4).value)
                    impact = to_int(ws_p.cell(row=r_row, column=5).value)
                    weight = to_decimal(ws_p.cell(row=r_row, column=6).value)
                    
                    RiskEntry.objects.update_or_create(
                        project=project, sub_risk=sub_risk,
                        defaults={
                            'description': clean_val(ws_p.cell(row=r_row, column=3).value),
                            'likelihood': likelihood, 'impact': impact, 'weightage': weight,
                            'justification': clean_val(ws_p.cell(row=r_row, column=9).value),
                            'existing_control': clean_val(ws_p.cell(row=r_row, column=10).value),
                            'mitigation_action': clean_val(ws_p.cell(row=r_row, column=11).value),
                            'owner': (lambda name: Department.objects.filter(name=name).first() or Department.objects.create(name=name))(clean_val(ws_p.cell(row=r_row, column=12).value).split('/')[0].strip()) if clean_val(ws_p.cell(row=r_row, column=12).value).strip() else None,
                            'owner_legacy': clean_val(ws_p.cell(row=r_row, column=12).value),
                        }
                    )
                    p_risk_count += 1
                    risk_count += 1
        print(f"({p_risk_count} risks)")

    # 5. Create audit log for seeding
    admin_user = User.objects.filter(is_superuser=True).first()
    AuditLog.objects.create(
        user=admin_user,
        action="SEED",
        module="System",
        details=f"Mass data import completed from {file_path}. Total risks: {risk_count}",
        ip_address="127.0.0.1"
    )

    print(f"\nDone! Total risks: {risk_count}")

if __name__ == "__main__":
    file_arg = sys.argv[1] if len(sys.argv) > 1 else 'HREPL_RiskRegister_Apr2026.xlsm'
    seed_data(file_arg)
