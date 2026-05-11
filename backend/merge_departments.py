import os
import django
import sys

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
sys.path.append(os.getcwd())
django.setup()

from risk.models import Department, UserProfile, RiskEntry, Role

def merge_departments():
    print("Starting Department merge cleanup...")
    
    # Get all department names
    all_names = list(Department.objects.values_list('name', flat=True).distinct())
    
    for name in all_names:
        depts = list(Department.objects.filter(name=name).order_by('id'))
        if len(depts) > 1:
            primary = depts[0]
            duplicates = depts[1:]
            
            print(f"Merging duplicates for department: '{name}'")
            print(f"  Primary ID: {primary.id}")
            
            for dup in duplicates:
                print(f"  Duplicate ID: {dup.id}")
                
                # Reassign UserProfiles
                user_count = UserProfile.objects.filter(department=dup).update(department=primary)
                if user_count:
                    print(f"    Reassigned {user_count} UserProfiles")
                
                # Reassign RiskEntries
                risk_count = RiskEntry.objects.filter(owner=dup).update(owner=primary)
                if risk_count:
                    print(f"    Reassigned {risk_count} RiskEntries")
                
                # Reassign Roles
                # Note: This is tricky if Role names also collide, but we'll reassign them first
                role_count = Role.objects.filter(department=dup).update(department=primary)
                if role_count:
                    print(f"    Reassigned {role_count} Roles")
                
                # Delete the duplicate
                dup.delete()
                print(f"    Deleted duplicate ID {dup.id}")
    
    print("\nMerge cleanup completed successfully.")

if __name__ == "__main__":
    merge_departments()
