from datetime import date, timedelta
from rest_framework.test import APITestCase
from rest_framework import status
from django.contrib.auth.models import User
from django.utils import timezone
from risk.models import Department, Role, Project, UserProfile, RiskCategory, SubRisk, RiskEntry, RiskChangeRequest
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

    def test_dashboard_project_trend_matches_risk_trend(self):
        # Regression: the dashboard's per-project trend arrow used to come from
        # an independent month-over-month RiskSnapshot comparison, disconnected
        # from each risk's own real-time `trend` field -- a risk could show
        # "Increasing" on its own card while the dashboard still said "stable"
        # for that project. It should now be derived from the same risks.
        risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk,
            likelihood=3, impact=3, weightage=1.0, description="H",
        )  # score 1.8, likelihood <= 2's gt filter means it won't count -- bump likelihood
        risk.likelihood = 5
        risk.impact = 5
        risk.save()  # score jumps -> trend='up' on the risk itself
        self.assertEqual(risk.trend, 'up')

        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get('/api/dashboard/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['portfolio_summary'][0]['trend'], 'up')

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


class ChangeRequestApprovalTest(APITestCase):
    """Regression tests for RiskChangeRequestViewSet.approve() crashing on a
    stale/deleted FK referenced by the payload, instead of failing cleanly."""

    def setUp(self):
        self.dept = Department.objects.create(name="ApprovalDept")
        self.admin = User.objects.create_user(username="cr_admin", password="password", is_superuser=True)
        self.requester = User.objects.create_user(username="cr_requester", password="password")

        self.project = Project.objects.create(name="P1", code="CRP1", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")

    def test_approve_create_with_deleted_sub_risk_returns_clean_400(self):
        sub_risk_id = self.sub_risk.id
        change = RiskChangeRequest.objects.create(
            project=self.project, risk_entry=None, requested_by=self.requester,
            request_type='CREATE', status='PENDING',
            payload={
                'project': self.project.id, 'sub_risk': sub_risk_id,
                'likelihood': 3, 'impact': 3, 'weightage': 1.0, 'description': 'x',
            },
        )
        self.sub_risk.delete()  # orphan the payload's reference, filed before this

        self.client.force_authenticate(user=self.admin)
        response = self.client.post(f'/api/risk-change-requests/{change.id}/approve/')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('error', response.data)

        change.refresh_from_db()
        self.assertEqual(change.status, 'PENDING')  # not silently marked approved
        self.assertFalse(RiskEntry.objects.filter(project=self.project).exists())  # no half-created risk

    def test_approve_update_with_deleted_proposed_owner_returns_clean_400(self):
        risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk, owner=self.dept,
            likelihood=2, impact=2, weightage=1.0, description='R1',
        )
        other_dept = Department.objects.create(name="OtherDept")
        other_dept_id = other_dept.id
        change = RiskChangeRequest.objects.create(
            project=self.project, risk_entry=risk, requested_by=self.requester,
            request_type='UPDATE', status='PENDING',
            payload={'owner': other_dept_id},
        )
        other_dept.delete()  # the proposed new owner no longer exists

        self.client.force_authenticate(user=self.admin)
        response = self.client.post(f'/api/risk-change-requests/{change.id}/approve/')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        change.refresh_from_db()
        self.assertEqual(change.status, 'PENDING')
        risk.refresh_from_db()
        self.assertEqual(risk.owner_id, self.dept.id)  # untouched


class MitigationTimelineReasonTest(APITestCase):
    """A mitigation timeline is a commitment -- re-dating an existing risk's
    timeline must come with a reason, whether it saves directly (admin) or
    goes through the change-request queue (department user)."""

    def setUp(self):
        self.dept = Department.objects.create(name="MitDept")
        self.admin = User.objects.create_user(username="mit_admin", password="password", is_superuser=True)

        self.dept_role = Role.objects.create(
            name="DeptEditor", department=self.dept,
            module_permissions={"projects": "view", "risks": "department"},
        )
        self.dept_user = User.objects.create_user(username="mit_dept_user", password="password")
        self.dept_user.profile.role = self.dept_role
        self.dept_user.profile.departments.set([self.dept])
        self.dept_user.profile.save()

        self.project = Project.objects.create(name="P1", code="MITP1", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")
        self.risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk, owner=self.dept,
            likelihood=3, impact=3, weightage=1.0, description="R1",
            mitigation_timeline=date.today() + timedelta(days=30),
        )

    def test_direct_save_rejects_timeline_change_without_reason(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.patch(f'/api/risks/{self.risk.id}/', {
            'mitigation_timeline': str(date.today() + timedelta(days=60)),
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('mitigation_timeline_reason', response.data)
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.mitigation_timeline, date.today() + timedelta(days=30))

    def test_direct_save_accepts_timeline_change_with_reason_and_logs_it(self):
        self.client.force_authenticate(user=self.admin)
        new_date = date.today() + timedelta(days=60)
        response = self.client.patch(f'/api/risks/{self.risk.id}/', {
            'mitigation_timeline': str(new_date),
            'mitigation_timeline_reason': 'Vendor delay pushed the fix out.',
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.mitigation_timeline, new_date)

        from risk.models import AuditLog
        log = AuditLog.objects.filter(risk_entry=self.risk, action="UPDATE").latest('timestamp')
        self.assertEqual(log.comment, 'Vendor delay pushed the fix out.')

    def test_unrelated_field_change_does_not_require_reason(self):
        self.client.force_authenticate(user=self.admin)
        # description is Master-Data-only; justification is the stand-in for "some
        # field that has nothing to do with the mitigation timeline".
        response = self.client.patch(f'/api/risks/{self.risk.id}/', {'justification': 'Updated text'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_department_user_change_request_requires_reason(self):
        self.client.force_authenticate(user=self.dept_user)
        response = self.client.patch(f'/api/risks/{self.risk.id}/', {
            'mitigation_timeline': str(date.today() + timedelta(days=60)),
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(RiskChangeRequest.objects.filter(risk_entry=self.risk).exists())

    def test_department_user_change_request_with_reason_is_queued_for_approval(self):
        self.client.force_authenticate(user=self.dept_user)
        new_date = str(date.today() + timedelta(days=60))
        response = self.client.patch(f'/api/risks/{self.risk.id}/', {
            'mitigation_timeline': new_date,
            'mitigation_timeline_reason': 'Awaiting regulator sign-off.',
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        change = RiskChangeRequest.objects.get(risk_entry=self.risk, status='PENDING')
        self.assertEqual(change.payload['mitigation_timeline_reason'], 'Awaiting regulator sign-off.')
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.mitigation_timeline, date.today() + timedelta(days=30))  # unchanged until approved


class MitigationBreachNotificationTest(APITestCase):
    """A risk whose mitigation_timeline has passed without any owner update
    since should alert stakeholders, same as Assessment Overdue -- and stop
    alerting once it's no longer breached."""

    def setUp(self):
        self.dept = Department.objects.create(name="BreachDept")
        self.admin = User.objects.create_user(username="breach_admin", password="password", is_superuser=True)
        self.project = Project.objects.create(name="P1", code="BRP1", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")

    def _create_breached_risk(self):
        risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk, owner=self.dept,
            likelihood=3, impact=3, weightage=1.0, description="R1",
            mitigation_timeline=date.today() - timedelta(days=5),
        )
        # Backdate updated_at to before the timeline passed -- untouched since.
        RiskEntry.objects.filter(id=risk.id).update(updated_at=timezone.now() - timedelta(days=10))
        return risk

    def test_breached_untouched_risk_notifies_stakeholders(self):
        from risk.models import InAppNotification
        from risk.views import notify_mitigation_breaches

        self._create_breached_risk()
        notify_mitigation_breaches(self.admin)

        self.assertTrue(
            InAppNotification.objects.filter(user=self.admin, title='Mitigation timeline breached', is_read=False).exists()
        )

    def test_resolved_breach_auto_clears_notification(self):
        from risk.models import InAppNotification
        from risk.views import notify_mitigation_breaches

        risk = self._create_breached_risk()
        notify_mitigation_breaches(self.admin)
        self.assertTrue(
            InAppNotification.objects.filter(user=self.admin, title='Mitigation timeline breached', is_read=False).exists()
        )

        # Owner pushes the timeline out and touches the risk -- no longer breached.
        risk.mitigation_timeline = date.today() + timedelta(days=30)
        risk.save()
        notify_mitigation_breaches(self.admin)

        self.assertFalse(
            InAppNotification.objects.filter(user=self.admin, title='Mitigation timeline breached', is_read=False).exists()
        )


class ChangePasswordTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="pwuser", password="OldPass123")

    def test_change_password_without_old_password_rejected(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/profiles/change-password/', {'new_password': 'NewPass456'})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('OldPass123'))  # unchanged

    def test_change_password_with_wrong_old_password_rejected(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/profiles/change-password/', {
            'old_password': 'WrongPass', 'new_password': 'NewPass456',
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_change_password_success(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/profiles/change-password/', {
            'old_password': 'OldPass123', 'new_password': 'NewPass456',
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NewPass456'))


class RiskChangeRequestLockdownTest(APITestCase):
    """Regression tests: the approve/reject workflow's side effects (RiskEntry
    mutation, notifications, audit trail) must not be bypassable via a direct
    REST call on the change-request resource."""

    def setUp(self):
        self.dept = Department.objects.create(name="LockdownDept")
        self.admin = User.objects.create_user(username="lockdown_admin", password="password", is_superuser=True)
        self.project = Project.objects.create(name="LP1", code="LDP1", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="LC1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="LS1")
        self.risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk, owner=self.dept,
            likelihood=2, impact=2, weightage=1.0, description='R1',
        )
        self.change = RiskChangeRequest.objects.create(
            project=self.project, risk_entry=self.risk, requested_by=self.admin,
            request_type='UPDATE', status='PENDING', payload={'justification': 'x'},
        )

    def test_direct_delete_is_disabled(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.delete(f'/api/risk-change-requests/{self.change.id}/')
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertTrue(RiskChangeRequest.objects.filter(id=self.change.id).exists())

    def test_direct_put_is_disabled(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.put(f'/api/risk-change-requests/{self.change.id}/', {
            'project': self.project.id, 'request_type': 'UPDATE', 'payload': {},
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_patch_cannot_change_status_directly(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.patch(f'/api/risk-change-requests/{self.change.id}/', {'status': 'APPROVED'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)  # status is read_only, silently ignored
        self.change.refresh_from_db()
        self.assertEqual(self.change.status, 'PENDING')  # NOT actually approved -- no RiskEntry mutation happened

    def test_patch_payload_still_works_while_pending(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.patch(f'/api/risk-change-requests/{self.change.id}/', {'payload': {'justification': 'updated'}}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.change.refresh_from_db()
        self.assertEqual(self.change.payload.get('justification'), 'updated')

    def test_patch_rejected_after_already_reviewed(self):
        self.change.status = 'APPROVED'
        self.change.save(update_fields=['status'])
        self.client.force_authenticate(user=self.admin)
        response = self.client.patch(f'/api/risk-change-requests/{self.change.id}/', {'payload': {'justification': 'sneaky edit'}}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class LoginAxesLockoutTest(APITestCase):
    """Regression: /api/auth/login/ used to check the password directly
    (user.check_password()) instead of calling Django's authenticate(), which
    bypassed django-axes entirely -- failed-login lockout never engaged."""

    def setUp(self):
        self.user = User.objects.create_user(username="axes_target", password="CorrectPass123")

    def tearDown(self):
        from axes.models import AccessAttempt
        AccessAttempt.objects.all().delete()

    def test_correct_login_still_works(self):
        response = self.client.post('/api/auth/login/', {'username': 'axes_target', 'password': 'CorrectPass123'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_lockout_engages_after_repeated_failures(self):
        for _ in range(5):
            response = self.client.post('/api/auth/login/', {'username': 'axes_target', 'password': 'wrong'})
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # 6th attempt, even with the CORRECT password, must still be blocked --
        # this is the actual regression check: previously axes never saw any of
        # these attempts, so lockout could never trigger at all.
        response = self.client.post('/api/auth/login/', {'username': 'axes_target', 'password': 'CorrectPass123'})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)



class RiskOwnerAcknowledgeTest(APITestCase):
    """POST /api/risks/<id>/acknowledge/ resets aging for owners only."""

    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        other_dept = Department.objects.create(name="Legal")
        role = Role.objects.create(name="Member", department=self.dept, module_permissions={"risks": "department", "projects": "view"})
        self.project = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.owner = User.objects.create_user(username="owner", password="password")
        self.outsider = User.objects.create_user(username="outsider", password="password")
        for user, dept in ((self.owner, self.dept), (self.outsider, other_dept)):
            user.profile.departments.set([dept])
            user.profile.role = role
            user.profile.save()
            user.profile.assigned_projects.add(self.project)
        category = RiskCategory.objects.create(name="C1")
        self.risk = RiskEntry.objects.create(
            project=self.project, sub_risk=SubRisk.objects.create(category=category, name="S1"),
            owner=self.dept, likelihood=3, impact=3, weightage=1.0, description="R1",
        )
        RiskEntry.objects.filter(id=self.risk.id).update(updated_at=timezone.now() - timedelta(days=60))

    def test_owner_acknowledge_resets_aging(self):
        self.client.force_authenticate(self.owner)
        response = self.client.post(f'/api/risks/{self.risk.id}/acknowledge/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['aging_days'], 0)
        self.risk.refresh_from_db()
        self.assertIsNotNone(self.risk.owner_last_acknowledged_at)

    def test_non_owner_cannot_acknowledge(self):
        self.client.force_authenticate(self.outsider)
        response = self.client.post(f'/api/risks/{self.risk.id}/acknowledge/')
        self.assertIn(response.status_code, (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND))
        self.risk.refresh_from_db()
        self.assertIsNone(self.risk.owner_last_acknowledged_at)
