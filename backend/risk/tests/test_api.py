from datetime import date, timedelta
from rest_framework.test import APITestCase
from rest_framework import status
from django.contrib.auth.models import User
from django.utils import timezone
from risk.models import Department, Role, Project, UserProfile, RiskCategory, SubRisk, RiskEntry
from risk.views import notify_overdue_assessments
from unittest.mock import patch, MagicMock

class RiskAPITest(APITestCase):
    def setUp(self):
        # Setup hierarchy
        self.dept = Department.objects.create(name="Finance")
        self.admin_role = Role.objects.create(
            name="Admin", 
            department=self.dept,
            module_permissions={"dashboard": "view", "projects": "edit"},
            column_permissions={"likelihood": "edit", "impact": "edit"}
        )
        self.viewer_role = Role.objects.create(
            name="Viewer", 
            department=self.dept,
            module_permissions={"dashboard": "view", "projects": "view"},
            column_permissions={"likelihood": "view", "impact": "view"}
        )
        
        # Setup users
        self.admin_user = User.objects.create_user(username="admin", password="password")
        self.admin_profile = self.admin_user.profile
        self.admin_profile.departments.set([self.dept])
        self.admin_profile.role = self.admin_role
        self.admin_profile.save()
        
        self.viewer_user = User.objects.create_user(username="viewer", password="password")
        self.viewer_profile = self.viewer_user.profile
        self.viewer_profile.departments.set([self.dept])
        self.viewer_profile.role = self.viewer_role
        self.viewer_profile.save()
        
        # Setup data
        self.project = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.admin_profile.assigned_projects.add(self.project)
        
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")

    def test_jwt_login(self):
        """Test obtaining JWT tokens"""
        response = self.client.post('/api/auth/login/', {
            'username': 'admin',
            'password': 'password'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', response.cookies)
        self.assertIn('refresh_token', response.cookies)

    def test_unauthenticated_access_denied(self):
        """Test that unauthenticated requests are rejected"""
        response = self.client.get('/api/projects/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_project_assignment_restriction(self):
        """Test that users can only see projects they are assigned to"""
        # Admin is assigned P1
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get('/api/projects/')
        self.assertEqual(len(response.data), 1)
        
        # Viewer is not assigned any projects
        self.client.force_authenticate(user=self.viewer_user)
        response = self.client.get('/api/projects/')
        self.assertEqual(len(response.data), 0)

    def test_dashboard_aggregation(self):
        """Test the dashboard custom action data"""
        RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk,
            likelihood=5, impact=5, weightage=1.0, description="H"
        ) # Score 5.0
        
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get('/api/dashboard/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['portfolio_summary']), 1)
        self.assertEqual(response.data['portfolio_summary'][0]['avg_score'], 5.0)

    @patch('risk.views.acquire_token_by_auth_code')
    @patch('requests.get')
    def test_azure_login_unregistered_user(self, mock_get, mock_acquire):
        """Test that unregistered users attempting Azure AD login via POST are rejected"""
        mock_acquire.return_value = {"access_token": "mock-access-token"}
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "mail": "nonexistent@example.com",
            "givenName": "Nonexistent",
            "surname": "User",
            "id": "some-id"
        }
        mock_get.return_value = mock_response

        response = self.client.post('/api/auth/azure-login/', {"code": "mock-code"})
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"], "User is not registered in this system. Please contact the administrator.")

    @patch('risk.views.acquire_token_by_auth_code')
    @patch('requests.get')
    def test_azure_login_get_unregistered_user(self, mock_get, mock_acquire):
        """Test that unregistered users attempting Azure AD login via GET are redirected with an error"""
        mock_acquire.return_value = {"access_token": "mock-access-token"}
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "mail": "nonexistent@example.com",
            "givenName": "Nonexistent",
            "surname": "User",
            "id": "some-id"
        }
        mock_get.return_value = mock_response

        response = self.client.get('/api/auth/azure-login/', {"code": "mock-code"})
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        self.assertIn('/login?error=', response.url)


class AssessmentAcknowledgeTest(APITestCase):
    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.approver_role = Role.objects.create(
            name="Approver", department=self.dept,
            module_permissions={"projects": "view", "system_approvals": True},
        )
        self.viewer_role = Role.objects.create(
            name="Viewer", department=self.dept,
            module_permissions={"projects": "view"},
        )
        self.project_approver_role = Role.objects.create(
            name="Project Approver", department=self.dept,
            module_permissions={"projects": "view", "risk_approvals": {"view": True, "edit": True, "project": True}},
        )
        self.approver = User.objects.create_user(username="approver", password="password")
        self.approver.profile.role = self.approver_role
        self.approver.profile.save()

        self.viewer = User.objects.create_user(username="viewer", password="password")
        self.viewer.profile.role = self.viewer_role
        self.viewer.profile.save()

        self.project_approver = User.objects.create_user(username="project_approver", password="password")
        self.project_approver.profile.role = self.project_approver_role
        self.project_approver.profile.save()

        self.overdue_date = date.today() - timedelta(days=1)
        self.project = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        # Project.save() derives assessment_date from next_review_date, clobbering the
        # kwarg above on most calendar days; force the overdue date the way production
        # does (queryset .update() bypasses the recompute).
        Project.objects.filter(id=self.project.id).update(assessment_date=self.overdue_date)
        self.project.refresh_from_db()
        self.approver.profile.assigned_projects.add(self.project)
        self.viewer.profile.assigned_projects.add(self.project)
        self.project_approver.profile.assigned_projects.add(self.project)

        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")

    def _create_risk(self, owner_stale_days=None):
        """Create a risk entry on self.project, optionally backdating updated_at
        past the owner-staleness threshold used by notify_overdue_assessments."""
        risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk, owner=self.dept,
            likelihood=3, impact=3, weightage=1.0, description="R1"
        )
        if owner_stale_days is not None:
            RiskEntry.objects.filter(id=risk.id).update(
                updated_at=timezone.now() - timedelta(days=owner_stale_days)
            )
        return risk

    def test_regular_user_cannot_acknowledge(self):
        self.client.force_authenticate(user=self.viewer)
        response = self.client.post(f'/api/projects/{self.project.id}/acknowledge_assessment/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_project_approval_only_user_can_acknowledge(self):
        self.client.force_authenticate(user=self.project_approver)
        response = self.client.post(f'/api/projects/{self.project.id}/acknowledge_assessment/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_approver_can_acknowledge_and_it_clears_overdue_flag(self):
        self.client.force_authenticate(user=self.approver)

        detail = self.client.get(f'/api/projects/{self.project.id}/')
        self.assertTrue(detail.data['is_overdue'])

        response = self.client.post(f'/api/projects/{self.project.id}/acknowledge_assessment/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        detail = self.client.get(f'/api/projects/{self.project.id}/')
        self.assertFalse(detail.data['is_overdue'])
        self.assertTrue(detail.data['is_assessment_acknowledged'])

    def test_acknowledgement_does_not_survive_a_new_assessment_cycle(self):
        self.project.assessment_ack_for_date = self.overdue_date
        self.project.save(update_fields=['assessment_ack_for_date'])

        # New assessment cycle begins (mirrors how ProjectViewSet.perform_update syncs
        # assessment_date via a queryset .update(), bypassing Project.save()'s recompute)
        new_overdue_date = date.today() - timedelta(days=2)
        Project.objects.filter(id=self.project.id).update(assessment_date=new_overdue_date)

        self.client.force_authenticate(user=self.approver)
        detail = self.client.get(f'/api/projects/{self.project.id}/')
        self.assertTrue(detail.data['is_overdue'])
        self.assertFalse(detail.data['is_assessment_acknowledged'])

    def test_notify_overdue_assessments_skips_acknowledged_projects(self):
        self.project.assessment_ack_for_date = self.overdue_date
        self.project.save(update_fields=['assessment_ack_for_date'])

        notify_overdue_assessments(self.approver)

        from risk.models import InAppNotification
        self.assertFalse(
            InAppNotification.objects.filter(user=self.approver, title='Assessment overdue').exists()
        )

    @patch('risk.email_utils.send_auto_email')
    def test_overdue_email_sent_at_most_once_per_day(self, mock_send_email):
        # A stale risk entry is required: the project only counts as genuinely
        # overdue once its owner has gone quiet for 45+ days, not merely because
        # the auto-computed assessment_date has passed.
        self._create_risk(owner_stale_days=46)

        # Make the approver part of the notified audience (dept match on the project).
        self.approver.email = 'approver@example.com'
        self.approver.save(update_fields=['email'])
        self.approver.profile.departments.set([self.dept])

        # project_approver isn't part of the notified audience, so their own
        # per-user guard never flips true and every call re-runs the full scan -
        # this is what happens when the same non-audience user's login
        # (e.g. viewing /api/in-app-notifications/) re-triggers the check daily.
        notify_overdue_assessments(self.project_approver)
        notify_overdue_assessments(self.project_approver)
        notify_overdue_assessments(self.project_approver)

        from risk.models import InAppNotification
        self.assertEqual(
            InAppNotification.objects.filter(user=self.approver, title='Assessment overdue').count(), 1
        )

    def test_no_overdue_notification_when_owner_recently_active(self):
        # assessment_date has lapsed (set in setUp), but the risk's owner touched
        # it yesterday -- shouldn't be treated as overdue yet.
        self._create_risk(owner_stale_days=1)

        notify_overdue_assessments(self.approver)

        from risk.models import InAppNotification
        self.assertFalse(
            InAppNotification.objects.filter(title='Assessment overdue').exists()
        )

    def test_no_overdue_notification_with_no_risk_entries(self):
        # A project with no risks yet (assessment_date auto-defaulted on creation,
        # never consciously assigned) shouldn't be flagged overdue.
        notify_overdue_assessments(self.approver)

        from risk.models import InAppNotification
        self.assertFalse(
            InAppNotification.objects.filter(title='Assessment overdue').exists()
        )

