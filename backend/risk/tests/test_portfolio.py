from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from risk.models import (
    Department, Role, Project, RiskCategory, SubRisk, RiskEntry, RiskChangeRequest,
    PspApprovalFlow, PspApprovalStage,
)


def make_user(name, utility=True, psp=False, role=None):
    user = User.objects.create_user(username=name, password='pw', email=f'{name}@example.com')
    user.profile.utility_access = utility
    user.profile.psp_access = psp
    user.profile.role = role
    user.profile.save()
    return user


class PortfolioScopingTest(APITestCase):
    def setUp(self):
        self.util = Project.objects.create(name='Solar A', code='SA')
        self.psp = Project.objects.create(name='PSP A', code='PA', is_psp=True)

    def _codes(self, user, header=None):
        user.profile.assigned_projects.set([self.util, self.psp])
        self.client.force_authenticate(user=user)
        extra = {'HTTP_X_PORTFOLIO': header} if header else {}
        res = self.client.get('/api/projects/', **extra)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        rows = res.data['results'] if isinstance(res.data, dict) else res.data
        return {p['code'] for p in rows}

    def test_selection_filters_for_user_with_both(self):
        user = make_user('both', utility=True, psp=True)
        self.assertEqual(self._codes(user, 'utility'), {'SA'})
        self.assertEqual(self._codes(user, 'psp'), {'PA'})
        self.assertEqual(self._codes(user, 'utility,psp'), {'SA', 'PA'})

    def test_header_cannot_widen_access(self):
        self.assertEqual(self._codes(make_user('u_only', utility=True, psp=False), 'psp,utility'), {'SA'})
        self.assertEqual(self._codes(make_user('p_only', utility=False, psp=True), 'utility'), {'PA'})

    def test_superuser_gets_everything(self):
        admin = User.objects.create_superuser(username='root', password='pw', email='r@example.com')
        self.client.force_authenticate(user=admin)
        res = self.client.get('/api/projects/')
        rows = res.data['results'] if isinstance(res.data, dict) else res.data
        self.assertEqual({p['code'] for p in rows}, {'SA', 'PA'})


class ProjectCreateDefaultsTest(APITestCase):
    def setUp(self):
        self.role = Role.objects.create(name='Sys', department=Department.objects.create(name='IT'), module_permissions={'system_approvals': True})

    def _create(self, user, is_psp):
        self.client.force_authenticate(user=user)
        res = self.client.post('/api/projects/', {'name': 'N', 'code': f'N{user.id}', 'stage': 'Pipeline', 'is_psp': is_psp}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        return Project.objects.get(pk=res.data['id']).is_psp

    def test_psp_only_forced_to_psp(self):
        self.assertTrue(self._create(make_user('p', utility=False, psp=True, role=self.role), False))

    def test_utility_only_forced_to_utility(self):
        self.assertFalse(self._create(make_user('u', utility=True, psp=False, role=self.role), True))

    def test_both_users_choose(self):
        self.assertTrue(self._create(make_user('b1', psp=True, role=self.role), True))
        self.assertFalse(self._create(make_user('b2', psp=True, role=self.role), False))


class PspApprovalFlowTest(APITestCase):
    def setUp(self):
        self.project = Project.objects.create(name='PSP A', code='PA', is_psp=True)
        self.l1 = make_user('l1', utility=False, psp=True)
        self.l2 = make_user('l2', utility=False, psp=True)
        self.requester = make_user('req', utility=False, psp=True)
        for u in (self.l1, self.l2, self.requester):
            u.profile.assigned_projects.add(self.project)
        self.flow = PspApprovalFlow.objects.create(name='Flow')
        PspApprovalStage.objects.create(flow=self.flow, order=1, label='Approver 1').approvers.add(self.l1)
        self.stage2 = PspApprovalStage.objects.create(flow=self.flow, order=2, label='Approver 2')
        self.stage2.approvers.add(self.l2)
        self.project.psp_flow = self.flow
        self.project.save()
        cat = RiskCategory.objects.create(name='Cat')
        sub = SubRisk.objects.create(category=cat, name='Sub')
        dept = Department.objects.create(name='D')
        risk = RiskEntry.objects.create(project=self.project, sub_risk=sub, owner=dept, likelihood=3, impact=3, weightage=1)
        self.change = RiskChangeRequest.objects.create(
            project=self.project, risk_entry=risk, request_type='UPDATE',
            payload={'likelihood': 4}, old_payload={'likelihood': 3}, requested_by=self.requester)
        self.risk = risk

    def _ids(self, user):
        self.client.force_authenticate(user=user)
        res = self.client.get('/api/risk-change-requests/')
        rows = res.data['results'] if isinstance(res.data, dict) else res.data
        return {r['id'] for r in rows}

    def test_l2_cannot_see_or_act_until_l1_passes(self):
        self.assertEqual(self._ids(self.l1), {self.change.id})
        self.assertEqual(self._ids(self.l2), set())
        self.client.force_authenticate(user=self.l2)
        res = self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_l1_approval_advances_then_l2_applies(self):
        self.client.force_authenticate(user=self.l1)
        res = self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.change.refresh_from_db()
        self.assertEqual((self.change.status, self.change.current_level), ('PENDING', 2))
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.likelihood, 3)  # not applied yet

        # L1 can no longer act; L2 now sees and approves it.
        res = self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self._ids(self.l2), {self.change.id})
        res = self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.change.refresh_from_db()
        self.risk.refresh_from_db()
        self.assertEqual(self.change.status, 'APPROVED')
        self.assertEqual(self.risk.likelihood, 4)

    def _stale_post(self, user, action):
        """POST as `user` while the view still holds a pre-race copy of the request,
        i.e. the other approver's action landed between our read and our write."""
        from unittest import mock
        from risk.models import RiskChangeRequest
        from risk.views import RiskChangeRequestViewSet
        stale = RiskChangeRequest.objects.get(pk=self.change.pk)
        self.client.force_authenticate(user=user)
        with mock.patch.object(RiskChangeRequestViewSet, 'get_object', return_value=stale):
            return self.client.post(f'/api/risk-change-requests/{self.change.id}/{action}/', {'review_comment': 'no'}, format='json')

    def test_simultaneous_stage_approval_advances_only_once(self):
        self.client.force_authenticate(user=self.l1)
        self.assertEqual(self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/').status_code, 200)
        # A second L1 click that read the request before the first one finished.
        from risk.models import RiskChangeRequest
        stale = RiskChangeRequest.objects.get(pk=self.change.pk)
        stale.current_level = 1
        from unittest import mock
        from risk.views import RiskChangeRequestViewSet
        with mock.patch.object(RiskChangeRequestViewSet, 'get_object', return_value=stale):
            res = self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.change.refresh_from_db()
        self.assertEqual((self.change.status, self.change.current_level), ('PENDING', 2))

    def test_simultaneous_final_approval_and_reject_only_one_wins(self):
        self.stage2.delete()
        self.assertEqual(self._stale_post(self.l1, 'approve').status_code, 200)
        # The other approver's reject was based on the same pending snapshot.
        from risk.models import RiskChangeRequest
        from unittest import mock
        from risk.views import RiskChangeRequestViewSet
        stale = RiskChangeRequest.objects.get(pk=self.change.pk)
        stale.status = 'PENDING'
        with mock.patch.object(RiskChangeRequestViewSet, 'get_object', return_value=stale):
            res = self.client.post(f'/api/risk-change-requests/{self.change.id}/reject/', {'review_comment': 'no'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.change.refresh_from_db()
        self.assertEqual(self.change.status, 'APPROVED')
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.likelihood, 4)

    def test_l1_only_flow_is_final(self):
        self.stage2.delete()
        self.client.force_authenticate(user=self.l1)
        res = self.client.post(f'/api/risk-change-requests/{self.change.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.change.refresh_from_db()
        self.assertEqual(self.change.status, 'APPROVED')


class PspApprovalFlowApiTest(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(username='root', password='pw', email='r@example.com')
        self.a = make_user('a', utility=False, psp=True)
        self.b = make_user('b', utility=False, psp=True)
        self.project = Project.objects.create(name='PSP A', code='PA', is_psp=True)
        self.client.force_authenticate(user=self.admin)

    def _body(self, **over):
        body = {
            'name': 'North',
            'project_ids': [self.project.id],
            'stages': [
                {'label': 'Approver 1', 'approvers': [self.a.id], 'sla_hours': 24, 'tat_days': 1},
                {'label': 'Approver 2', 'approvers': [self.b.id], 'sla_hours': 48, 'tat_days': 2},
            ],
        }
        body.update(over)
        return body

    def test_create_list_update_roundtrip(self):
        res = self.client.post('/api/psp-approval-flows/', self._body(), format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        flow_id = res.data['id']
        self.project.refresh_from_db()
        self.assertEqual(self.project.psp_flow_id, flow_id)

        listed = self.client.get('/api/psp-approval-flows/')
        self.assertEqual(listed.status_code, status.HTTP_200_OK)
        rows = listed.data['results'] if isinstance(listed.data, dict) else listed.data
        self.assertEqual([s['order'] for s in rows[0]['stages']], [1, 2])
        self.assertEqual(rows[0]['project_ids'], [self.project.id])

        # Reordering / dropping a stage replaces the sequence.
        body = self._body(stages=[{'label': 'Only', 'approvers': [self.b.id], 'sla_hours': 1, 'tat_days': 1}])
        res = self.client.put(f'/api/psp-approval-flows/{flow_id}/', body, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual([s['label'] for s in res.data['stages']], ['Only'])

    def test_stage_needs_approver_and_psp_access(self):
        res = self.client.post('/api/psp-approval-flows/', self._body(
            stages=[{'label': 'X', 'approvers': [], 'sla_hours': 1, 'tat_days': 1}]), format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        outsider = make_user('out', utility=True, psp=False)
        res = self.client.post('/api/psp-approval-flows/', self._body(
            stages=[{'label': 'X', 'approvers': [outsider.id], 'sla_hours': 1, 'tat_days': 1}]), format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_risk_analyst_cannot_be_approver(self):
        role = Role.objects.create(name='Risk Analyst', department=Department.objects.create(name='RA'))
        analyst = make_user('analyst', utility=False, psp=True, role=role)
        res = self.client.post('/api/psp-approval-flows/', self._body(
            stages=[{'label': 'X', 'approvers': [analyst.id], 'sla_hours': 1, 'tat_days': 1}]), format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
