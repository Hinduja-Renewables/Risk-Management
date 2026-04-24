from django.test import TestCase
from django.core import mail
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from risk.models import Department, Role, UserProfile, Project
from risk.permissions import get_system_edit_admins

class UserManagementNotificationTest(TestCase):
    def setUp(self):
        self.dept = Department.objects.create(name="IT Department")
        
        # Create a system setting edit admin role
        self.admin_role = Role.objects.create(
            name="System Manager",
            department=self.dept,
            module_permissions={"system_settings": {"view": True, "edit": True}}
        )
        
        # Create a user with admin role (system edit admin)
        self.admin_user = User.objects.create_user(username="admin_user", email="admin@example.com", password="Password123")
        self.admin_profile = self.admin_user.profile
        self.admin_profile.role = self.admin_role
        self.admin_profile.departments.set([self.dept])
        self.admin_profile.save()
        
        # Create a standard user (not an admin)
        self.staff_role = Role.objects.create(
            name="Staff Member",
            department=self.dept,
            module_permissions={"system_settings": {"view": True, "edit": False}}
        )
        self.staff_user = User.objects.create_user(username="staff_user", email="staff@example.com", password="Password123")
        self.staff_profile = self.staff_user.profile
        self.staff_profile.role = self.staff_role
        self.staff_profile.departments.set([self.dept])
        self.staff_profile.save()
        
        self.client = APIClient()

    def test_get_system_edit_admins(self):
        """Test retrieving users with system edit access."""
        admins = list(get_system_edit_admins())
        
        # admin_user should be included
        self.assertIn(self.admin_user, admins)
        # staff_user should NOT be included
        self.assertNotIn(self.staff_user, admins)

    def test_new_user_welcome_email(self):
        """Test welcome email is sent to newly created users."""
        mail.outbox = []
        
        self.client.force_authenticate(user=self.admin_user)
        
        # Create a new user profile via API
        response = self.client.post('/api/profiles/', {
            'username': 'new_guy',
            'email': 'new_guy@hindujarenewables.com',
            'department': self.dept.id,
            'role': self.staff_role.id
        })
        
        self.assertEqual(response.status_code, 201)
        
        # Check welcome email
        self.assertEqual(len(mail.outbox), 1)
        email = mail.outbox[0]
        self.assertEqual(email.to, ['new_guy@hindujarenewables.com'])
        self.assertIn('Welcome to Hinduja Renewables', email.subject)
        
        # Retrieve the user and verify they have a usable password set (temporary password)
        user = User.objects.get(username='new_guy')
        self.assertTrue(user.has_usable_password())

    def test_user_edit_notification(self):
        """Test notification email is sent to admins when user is updated."""
        # Create another user first
        user_to_edit = User.objects.create_user(username="to_edit", email="edit_me@example.com")
        profile_to_edit = user_to_edit.profile
        profile_to_edit.department = self.dept
        profile_to_edit.save()
        
        mail.outbox = []
        self.client.force_authenticate(user=self.admin_user)
        
        # Update user profile via API
        response = self.client.patch(f'/api/profiles/{profile_to_edit.id}/', {
            'designation': 'Senior Manager'
        })
        
        self.assertEqual(response.status_code, 200)
        
        # Check notification email is sent to admin_user
        self.assertEqual(len(mail.outbox), 1)
        email = mail.outbox[0]
        self.assertEqual(email.to, [self.admin_user.email])
        self.assertIn('User Profile Updated', email.subject)

    def test_project_edit_notification(self):
        """Test notification email is sent to admins when a project is updated."""
        project = Project.objects.create(name="Project Alpha", code="PA-01", stage="Pipeline")
        
        mail.outbox = []
        superuser = User.objects.create_superuser(username="super_user_proj", email="superproj@example.com", password="Password123")
        self.client.force_authenticate(user=superuser)
        
        response = self.client.patch(f'/api/projects/{project.id}/', {
            'name': 'Project Alpha Updated'
        })
        
        self.assertEqual(response.status_code, 200)
        
        # Check notification email is sent to admin_user
        recipient_emails = [addr for msg in mail.outbox for addr in msg.to]
        self.assertIn(self.admin_user.email, recipient_emails)
        
        subjects = [msg.subject for msg in mail.outbox]
        self.assertTrue(any('Project Updated' in s for s in subjects))

    def test_risk_edit_notification_direct(self):
        """Test notification email is sent to admins when a risk is directly updated."""
        project = Project.objects.create(name="Project Beta", code="PB-01", stage="Pipeline")
        from risk.models import RiskCategory, SubRisk, RiskEntry
        category = RiskCategory.objects.create(name="Financial", display_order=1)
        sub_risk = SubRisk.objects.create(category=category, name="Currency Fluctuation")
        risk = RiskEntry.objects.create(
            project=project,
            sub_risk=sub_risk,
            description="Beta risk description",
            likelihood=3,
            impact=3,
            owner=self.dept
        )
        
        mail.outbox = []
        # Force authenticate with a superuser to allow direct edit
        superuser = User.objects.create_superuser(username="super_user", email="super@example.com", password="Password123")
        self.client.force_authenticate(user=superuser)
        
        response = self.client.patch(f'/api/risks/{risk.id}/', {
            'description': 'Updated beta risk description'
        })
        
        self.assertEqual(response.status_code, 200)
        
        # Check notification email is sent to admin_user
        recipient_emails = [addr for msg in mail.outbox for addr in msg.to]
        self.assertIn(self.admin_user.email, recipient_emails)
        
        subjects = [msg.subject for msg in mail.outbox]
        self.assertTrue(any('Risk Updated' in s for s in subjects))

    def test_risk_edit_notification_approval(self):
        """Test notification email is sent to admins when a risk change request is approved."""
        project = Project.objects.create(name="Project Gamma", code="PG-01", stage="Pipeline")
        from risk.models import RiskCategory, SubRisk, RiskEntry, RiskChangeRequest
        category = RiskCategory.objects.create(name="Operational", display_order=1)
        sub_risk = SubRisk.objects.create(category=category, name="Hardware Failure")
        risk = RiskEntry.objects.create(
            project=project,
            sub_risk=sub_risk,
            description="Gamma risk description",
            likelihood=3,
            impact=3,
            owner=self.dept
        )
        
        # Create a pending update change request
        change_request = RiskChangeRequest.objects.create(
            project=project,
            risk_entry=risk,
            request_type='UPDATE',
            payload={'description': 'Approved update description'},
            requested_by=self.staff_user
        )
        
        mail.outbox = []
        superuser = User.objects.create_superuser(username="super_user_appr", email="superappr@example.com", password="Password123")
        self.client.force_authenticate(user=superuser)
        
        response = self.client.post(f'/api/risk-change-requests/{change_request.id}/approve/', {
            'review_comment': 'Approving change request'
        })
        
        self.assertEqual(response.status_code, 200)
        
        # Check that a "Risk Updated" email was sent to admins
        recipient_emails = [addr for msg in mail.outbox for addr in msg.to]
        self.assertIn(self.admin_user.email, recipient_emails)
        
        subjects = [msg.subject for msg in mail.outbox]
        self.assertTrue(any('Risk Updated' in s for s in subjects))

    def test_manual_welcome_email(self):
        """Test manually triggering welcome email for an existing user."""
        mail.outbox = []
        
        self.client.force_authenticate(user=self.admin_user)
        
        # Trigger welcome email via POST on the action endpoint
        response = self.client.post(f'/api/profiles/{self.staff_profile.id}/send-welcome-email/')
        
        self.assertEqual(response.status_code, 200)
        self.assertIn("Welcome email sent", response.data['message'])
        
        # Verify email was sent
        self.assertEqual(len(mail.outbox), 1)
        email = mail.outbox[0]
        self.assertEqual(email.to, [self.staff_user.email])
        self.assertIn('Welcome to Hinduja Renewables', email.subject)
        
        # Verify password got updated/set
        self.staff_user.refresh_from_db()
        self.assertTrue(self.staff_user.has_usable_password())
