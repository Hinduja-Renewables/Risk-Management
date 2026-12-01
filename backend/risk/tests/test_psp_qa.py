"""API-level checks backing PSP_QA_TestCases.xlsx. Each test names the QA case ids it covers."""
import io
import json

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APITestCase

from risk.models import (
    Department, Role, Project, RiskCategory, SubRisk, RiskEntry, RiskChangeRequest,
    PspApprovalFlow, PspApprovalStage,
)
from risk.tests.test_portfolio import make_user

URL = '/api/psp-approval-flows/'


def rows(res):
    return res.data['results'] if isinstance(res.data, dict) and 'results' in res.data else res.data


class FlowSetupQA(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(username='root', password='pw', email='r@example.com')
        self.a = make_user('a', utility=False, psp=True)
        self.b = make_user('b', utility=False, psp=True)
        self.p1 = Project.objects.create(name='P1', code='P1', is_psp=True)
        self.p2 = Project.objects.create(name='P2', code='P2', is_psp=True)
        self.util = Project.objects.create(name='U', code='U1')
        self.client.force_authenticate(user=self.admin)

    def body(self, **over):
        b = {'name': 'F', 'project_ids': [self.p1.id],
             'stages': [{'label': 'S1', 'approvers': [self.a.id], 'sla_hours': 24, 'tat_days': 1}]}
        b.update(over)
        return b

    def test_041_042_043_044_create_variants(self):
        stages = [{'label': 'S1', 'approvers': [self.a.id, self.b.id], 'sla_hours': 12, 'tat_days': 3},
                  {'label': 'S2', 'approvers': [self.b.id], 'sla_hours': 48, 'tat_days': 2}]
        res = self.client.post(URL, self.body(stages=stages), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual([s['label'] for s in res.data['stages']], ['S1', 'S2'])
        self.assertEqual(sorted(res.data['stages'][0]['approvers']), sorted([self.a.id, self.b.id]))
        self.assertEqual((res.data['stages'][0]['sla_hours'], res.data['stages'][0]['tat_days']), (12, 3))

    def test_045_defaults(self):
        res = self.client.post(URL, self.body(stages=[{'label': 'S', 'approvers': [self.a.id]}]), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data['stages'][0]['sla_hours'], res.data['stages'][0]['tat_days']), (24, 1))

    def test_046_reorder_persists(self):
        stages = [{'label': 'B', 'approvers': [self.b.id]}, {'label': 'A', 'approvers': [self.a.id]}]
        res = self.client.post(URL, self.body(stages=stages), format='json')
        self.assertEqual([(s['order'], s['label']) for s in res.data['stages']], [(1, 'B'), (2, 'A')])

    def test_048_049_050_051_validation(self):
        self.assertEqual(self.client.post(URL, self.body(name=''), format='json').status_code, 400)
        self.assertEqual(self.client.post(URL, self.body(), format='json').status_code, 201)
        self.assertEqual(self.client.post(URL, self.body(project_ids=[self.p2.id]), format='json').status_code, 400)  # dup name
        self.assertEqual(self.client.post(URL, self.body(name='N2', stages=[]), format='json').status_code, 400)
        self.assertEqual(self.client.post(URL, self.body(name='N3', stages=[{'label': 'x', 'approvers': []}]), format='json').status_code, 400)

    def test_056_057_project_rules(self):
        self.assertEqual(self.client.post(URL, self.body(name='A'), format='json').status_code, 201)
        self.assertEqual(self.client.post(URL, self.body(name='B'), format='json').status_code, 400)  # P1 already used
        self.assertEqual(self.client.post(URL, self.body(name='C', project_ids=[self.util.id]), format='json').status_code, 400)

    def test_058_059_060_edit_delete_multiple(self):
        f1 = self.client.post(URL, self.body(name='A'), format='json').data['id']
        self.client.post(URL, self.body(name='B', project_ids=[self.p2.id]), format='json')
        self.assertEqual(len(rows(self.client.get(URL))), 2)
        res = self.client.put(f'{URL}{f1}/', self.body(name='A2'), format='json')
        self.assertEqual((res.status_code, res.data['name']), (200, 'A2'))
        self.assertEqual(self.client.delete(f'{URL}{f1}/').status_code, 204)
        self.p1.refresh_from_db()
        self.assertIsNone(self.p1.psp_flow_id)

    def test_061_062_unauthorised_write_blocked(self):
        self.client.force_authenticate(user=self.a)
        self.assertEqual(self.client.post(URL, self.body(), format='json').status_code, 403)
        self.assertEqual(self.client.get(URL).status_code, 200)

    def test_039_040_flow_api_requires_psp_access(self):
        self.client.force_authenticate(user=make_user('u', utility=True, psp=False))
        self.assertEqual(self.client.get(URL).status_code, 403)


class ApprovalFlowQA(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(username='root', password='pw', email='r@example.com')
        self.l1 = make_user('l1', utility=False, psp=True)
        self.l1b = make_user('l1b', utility=False, psp=True)
        self.l2 = make_user('l2', utility=False, psp=True)
        self.l3 = make_user('l3', utility=False, psp=True)
        self.req = make_user('req', utility=False, psp=True)
        self.project = Project.objects.create(name='P', code='P', is_psp=True)
        for u in (self.l1, self.l1b, self.l2, self.l3, self.req):
            u.profile.assigned_projects.add(self.project)
        cat = RiskCategory.objects.create(name='C')
        self.sub = SubRisk.objects.create(category=cat, name='S')
        self.dept = Department.objects.create(name='D')
        self.risk = RiskEntry.objects.create(project=self.project, sub_risk=self.sub, owner=self.dept, likelihood=3, impact=3, weightage=1)

    def flow(self, *stage_users):
        f = PspApprovalFlow.objects.create(name=f'F{PspApprovalFlow.objects.count()}')
        for i, users in enumerate(stage_users, 1):
            PspApprovalStage.objects.create(flow=f, order=i, label=f'L{i}').approvers.add(*users)
        self.project.psp_flow = f
        self.project.save()

    def change(self, project=None, rtype='UPDATE'):
        return RiskChangeRequest.objects.create(
            project=project or self.project, risk_entry=self.risk, request_type=rtype,
            payload={'likelihood': 5}, old_payload={'likelihood': 3}, requested_by=self.req)

    def act(self, user, change, action='approve'):
        self.client.force_authenticate(user=user)
        return self.client.post(f'/api/risk-change-requests/{change.id}/{action}/', {'review_comment': 'nope'}, format='json')

    def test_073_074_rejection_ends_request(self):
        self.flow([self.l1], [self.l2])
        c = self.change()
        self.assertEqual(self.act(self.l1, c, 'reject').status_code, 200)
        c.refresh_from_db(); self.risk.refresh_from_db()
        self.assertEqual((c.status, self.risk.likelihood), ('REJECTED', 3))
        c2 = self.change()
        self.act(self.l1, c2)
        self.assertEqual(self.act(self.l2, c2, 'reject').status_code, 200)
        c2.refresh_from_db()
        self.assertEqual(c2.status, 'REJECTED')

    def test_075_any_one_approver_enough(self):
        self.flow([self.l1, self.l1b], [self.l2])
        c = self.change()
        self.assertEqual(self.act(self.l1b, c).status_code, 200)
        c.refresh_from_db()
        self.assertEqual(c.current_level, 2)

    def test_076_old_stage_approver_cannot_act_again(self):
        self.flow([self.l1], [self.l2])
        c = self.change(); self.act(self.l1, c)
        self.assertEqual(self.act(self.l1, c).status_code, 403)

    def test_077_superuser_acts_at_any_stage(self):
        self.flow([self.l1], [self.l2])
        c = self.change()
        self.assertEqual(self.act(self.admin, c).status_code, 200)
        c.refresh_from_db()
        self.assertEqual((c.status, c.current_level), ('PENDING', 2))
        self.assertEqual(self.act(self.admin, c).status_code, 200)
        c.refresh_from_db()
        self.assertEqual(c.status, 'APPROVED')

    def test_079_three_stage_end_to_end(self):
        self.flow([self.l1], [self.l2], [self.l3])
        c = self.change()
        self.assertEqual(self.act(self.l3, c).status_code, 404)
        self.act(self.l1, c)
        self.assertEqual(self.act(self.l3, c).status_code, 404)
        self.act(self.l2, c)
        self.assertEqual(self.act(self.l3, c).status_code, 200)
        c.refresh_from_db(); self.risk.refresh_from_db()
        self.assertEqual((c.status, self.risk.likelihood), ('APPROVED', 5))

    def test_080_stage_label_exposed(self):
        self.flow([self.l1], [self.l2])
        c = self.change(); self.act(self.l1, c)
        self.client.force_authenticate(user=self.l2)
        res = self.client.get(f'/api/risk-change-requests/{c.id}/')
        self.assertEqual(res.data['current_stage_label'], 'L2')

    def test_083_no_flow_uses_normal_approval(self):
        c = self.change()
        res = self.act(self.l1, c)  # no role / no flow: not an approver
        self.assertIn(res.status_code, (403, 404))
        c.refresh_from_db()
        self.assertEqual((c.status, c.current_level), ('PENDING', 1))

    def test_084_flow_without_approvers_falls_back(self):
        f = PspApprovalFlow.objects.create(name='Empty')
        PspApprovalStage.objects.create(flow=f, order=1, label='L1')
        self.project.psp_flow = f; self.project.save()
        from risk.portfolio import psp_route
        self.assertIsNone(psp_route(self.change()))

    def test_085_utility_project_unaffected(self):
        util = Project.objects.create(name='U', code='U')
        from risk.portfolio import psp_route
        self.assertIsNone(psp_route(self.change(project=util)))

    def test_087_flow_member_without_role_can_reach_approvals(self):
        self.flow([self.l1])
        self.change()
        self.client.force_authenticate(user=self.l1)
        res = self.client.get('/api/risk-change-requests/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(rows(res)), 1)

    def test_066_071_visibility_per_stage(self):
        self.flow([self.l1], [self.l2])
        c = self.change()
        ids = lambda u: {r['id'] for r in rows((self.client.force_authenticate(user=u), self.client.get('/api/risk-change-requests/'))[1])}
        self.assertEqual((ids(self.l1), ids(self.l2)), ({c.id}, set()))
        self.act(self.l1, c)
        self.assertEqual((ids(self.l1), ids(self.l2)), ({c.id}, {c.id}))  # earlier-stage approver keeps read access


class CategoryAndPortfolioQA(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(username='root', password='pw', email='r@example.com')
        self.psp = Project.objects.create(name='P', code='P', is_psp=True)
        self.util = Project.objects.create(name='U', code='U')
        dept = Department.objects.create(name='D')
        self.c_psp = RiskCategory.objects.create(name='PSP only')
        self.c_util = RiskCategory.objects.create(name='Util only')
        self.c_both = RiskCategory.objects.create(name='Both')
        self.c_empty = RiskCategory.objects.create(name='Empty')
        mk = lambda c, n, p: RiskEntry.objects.create(project=p, sub_risk=SubRisk.objects.create(category=c, name=n), owner=dept, likelihood=2, impact=2, weightage=1)
        mk(self.c_psp, 'a', self.psp); mk(self.c_util, 'b', self.util)
        mk(self.c_both, 'c', self.psp); mk(self.c_both, 'd', self.util)
        self.client.force_authenticate(user=self.admin)

    def test_099_100_101_psp_badge_flag(self):
        flags = {c['name']: c['psp_only'] for c in rows(self.client.get('/api/risk-categories/')) if c['name'] in ('PSP only', 'Util only', 'Both', 'Empty')}
        self.assertEqual(flags, {'PSP only': True, 'Util only': False, 'Both': False, 'Empty': False})

    def test_090_091_dashboard_scoped(self):
        def dash(h):
            res = self.client.get('/api/dashboard/', HTTP_X_PORTFOLIO=h)
            self.assertEqual(res.status_code, 200, res.content[:300])
            return json.dumps(res.json())
        psp, util = dash('psp'), dash('utility')
        self.assertIn('"P"', psp) if '"code"' in psp else None
        self.assertNotEqual(psp, util)

    def test_094_095_psp_only_user_dashboard_and_empty(self):
        Project.objects.filter(is_psp=True).delete()
        u = make_user('pu', utility=False, psp=True)
        self.client.force_authenticate(user=u)
        self.assertEqual(self.client.get('/api/dashboard/').status_code, 200)


class ImportApiQA(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(username='root', password='pw', email='r@example.com')
        self.client.force_authenticate(user=self.admin)

    def post(self, **data):
        return self.client.post('/api/projects/import_snapshot/', data, format='multipart')

    def test_117_118_invalid_inputs(self):
        f = SimpleUploadedFile('x.xlsx', b'x')
        self.assertEqual(self.post(month='bad', file=f).status_code, 400)
        self.assertEqual(self.post(file=SimpleUploadedFile('x.xlsx', b'x')).status_code, 400)
        res = self.post(month='2026-10', file=SimpleUploadedFile('x.pdf', b'%PDF not a workbook'))
        self.assertGreaterEqual(res.status_code, 400)

    def test_112_non_system_approver_blocked(self):
        self.client.force_authenticate(user=make_user('nu', utility=True))
        self.assertEqual(self.post(month='2026-10', file=SimpleUploadedFile('x.xlsx', b'x')).status_code, 403)

    def test_130_131_register_cleanup_and_skip(self):
        import datetime, os, openpyxl
        from seed_risk_data import seed_data
        import tempfile
        wb = openpyxl.Workbook()
        ws = wb.active; ws.title = 'PSP-X'
        ws['A2'], ws['B2'], ws['A3'], ws['B3'], ws['C3'], ws['D3'] = 'Project Name:', 'X Project', 'Location:', 'Loc', 'Technology:', 'PSP 500 MW'
        for i, h in enumerate(['Risk Category', 'Sub-Risk', 'Description', 'Likelihood', 'Impact', 'Weightage'], 1):
            ws.cell(6, i, h)
        ws['A8'] = 'SOME RISK'
        ws['A9'], ws['B9'], ws['C9'], ws['D9'], ws['E9'], ws['F9'] = 'Some Risk', 'Messy \n  Name ', 'd', 2, 3, 1
        junk = wb.create_sheet('Notes'); junk['A1'] = 'nothing here'
        fd, path = tempfile.mkstemp(suffix='.xlsx'); os.close(fd)
        wb.save(path)
        try:
            seed_data(path, force=True, as_snapshot_date=datetime.date(2026, 10, 31))
        finally:
            os.unlink(path)
        self.assertEqual(list(Project.objects.values_list('code', flat=True)), ['PSP-X'])
        self.assertTrue(SubRisk.objects.filter(name='Messy Name').exists())
        self.assertEqual(float(Project.objects.get(code='PSP-X').capacity_mw), 500)


class EmailQA(ApprovalFlowQA):
    def test_065_070_134_135_136_137_emails_and_in_app(self):
        from django.core import mail
        from risk.email_utils import notify_psp_level
        from risk.models import InAppNotification as Notification
        self.flow([self.l1], [self.l2])
        c = self.change()
        notify_psp_level(c, 1)
        to = lambda: sorted(a for m in mail.outbox for a in m.to)
        self.assertEqual(to(), ['l1@example.com'])          # stage 2 not mailed at submission
        self.assertIn(self.project.code, mail.outbox[0].subject)
        self.assertTrue(Notification.objects.filter(user=self.l1).exists())
        self.assertFalse(Notification.objects.filter(user=self.l2).exists())
        self.act(self.l1, c)                                # approval at stage 1 mails stage 2
        self.assertEqual(to(), ['l1@example.com', 'l2@example.com'])
        self.assertTrue(Notification.objects.filter(user=self.l2).exists())

    def test_138_requester_notified_on_final_outcome(self):
        from risk.models import InAppNotification as Notification
        self.flow([self.l1])
        c = self.change()
        self.act(self.l1, c)
        self.assertTrue(Notification.objects.filter(user=self.req).exists())
        c2 = self.change()
        Notification.objects.all().delete()
        self.act(self.l1, c2, 'reject')
        self.assertTrue(Notification.objects.filter(user=self.req).exists())
