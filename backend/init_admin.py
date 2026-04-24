import os
import django
from django.contrib.auth import get_user_model

def init_admin():
    User = get_user_model()
    username = os.environ.get('ADMIN_USERNAME')
    password = os.environ.get('ADMIN_PASSWORD')
    email = os.environ.get('ADMIN_EMAIL', 'admin@hindujarenewables.com')

    if not username or not password:
        print("ADMIN_USERNAME or ADMIN_PASSWORD not set. Skipping admin initialization.")
        return

    if not User.objects.filter(username=username).exists():
        print(f"Creating initial admin user: {username}")
        user = User.objects.create_superuser(username=username, email=email, password=password)
        
        # We also need to ensure they have an 'Admin' role if it exists
        # or just let them be a superuser which usually bypasses portal checks
        # depending on how the frontend/backend is implemented.
        try:
            from risk.models import Role, Department, UserProfile
            dept, _ = Department.objects.get_or_create(name='IT', defaults={'description': 'Information Technology'})
            role, _ = Role.objects.get_or_create(
                name='Admin', 
                department=dept,
                defaults={
                    'description': 'Full System Access',
                    'module_permissions': {'all': 'edit'},
                    'column_permissions': {'all': 'edit'}
                }
            )
            profile = user.profile
            profile.departments.set([dept])
            profile.role = role
            profile.save()
            print("Assigned Admin role and IT department to the initial admin.")
        except Exception as e:
            print(f"Note: Could not assign Admin role/department: {e}")
    else:
        print(f"Admin user {username} already exists.")

if __name__ == "__main__":
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
    django.setup()
    init_admin()
