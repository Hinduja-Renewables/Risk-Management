import io

import openpyxl
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from risk.models import Department, Project, RiskCategory, RiskEntry, SubRisk


HEADERS = ['Risk Category', 'Sub-Risk', 'Description', 'Likelihood', 'Impact', 'Weightage', 'Risk Score',
           'Trend', 'Justification for Rating', 'Existing Control', 'Mitigation Action', 'Owner']


def psp_workbook(serial_no=False):
    """Mirrors the PSP Risk Register template layout; serial_no=True is the Oct-26 layout (S.No in A)."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Assam_PSP 05'
    ws['A1'] = 'PROJECT RISK'
    ws.append([])
    for c, h in enumerate(HEADERS, 1):
        ws.cell(6, c, h)
    ws['A8'] = 'STRATEGIC & MARKET RISK'
    ws['A9'], ws['B9'], ws['C9'], ws['D9'], ws['E9'], ws['F9'] = 'x', 'Market Demand Risk', 'Peak price', 4, 3, 2
    ws['I9'], ws['K9'], ws['L9'] = 'why', 'mitigate', 'Finance'
    ws['A10'], ws['B10'] = 'x', 'Unrated Risk'  # template default: blank ratings
    ws['L10'] = 'Legal / Finance'  # first matching department wins
    ws['A12'] = 'NOT A REAL CATEGORY'
    ws['B13'], ws['D13'], ws['E13'] = 'Orphan', 2, 2
    if serial_no:
        ws.insert_cols(1)
        ws['A6'], ws['A9'], ws['A10'] = 'S.No', 1, 2
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    buf.name = 'psp.xlsx'
    return buf


class PspImportTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_superuser(username='admin', password='pw')
        self.client.force_authenticate(user=self.user)
        self.category = RiskCategory.objects.create(name='Strategic & Market Risk')
        self.dept = Department.objects.create(name='Finance')
        self.psp = Project.objects.create(name='Assam', code='Assam-1000', stage='Pipeline', is_psp=True)

    def url(self, project):
        return f'/api/projects/{project.id}/import_psp/'

    def test_imports_rows_defaulting_unrated_ones(self):
        res = self.client.post(self.url(self.psp), {'file': psp_workbook()}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        details = res.data['details']
        self.assertEqual((details['created'], details['updated'], details['unrated']), (3, 0, 1))
        self.assertEqual(details['new_categories'], ['Not A Real Category'])
        self.assertTrue(RiskEntry.objects.filter(project=self.psp, sub_risk__category__name='Not A Real Category',
                                                 sub_risk__name='Orphan').exists())

        unrated = RiskEntry.objects.get(project=self.psp, sub_risk__name='Unrated Risk')
        self.assertEqual((unrated.likelihood, unrated.impact), (1, 1))
        self.assertEqual(unrated.owner, self.dept)
        self.assertEqual(details['unowned'], 1)  # Orphan row: blank owner, no master data
        # A blank cell on re-import must not wipe a rating set in the app.
        unrated.likelihood = 4
        unrated.save()

        entry = RiskEntry.objects.get(project=self.psp, sub_risk__name='Market Demand Risk')
        self.assertEqual(entry.sub_risk, SubRisk.objects.get(category=self.category, name='Market Demand Risk'))
        self.assertEqual((entry.likelihood, entry.impact, float(entry.weightage)), (4, 3, 2.0))
        self.assertEqual(float(entry.risk_score), 4.8)  # (4*3*2)/5
        self.assertEqual(entry.owner, self.dept)
        self.assertEqual(entry.mitigation_action, 'mitigate')

        # Re-import updates in place rather than duplicating.
        res = self.client.post(self.url(self.psp), {'file': psp_workbook()}, format='multipart')
        self.assertEqual(res.data['details']['updated'], 3)
        self.assertEqual(RiskEntry.objects.filter(project=self.psp).count(), 3)
        unrated.refresh_from_db()
        self.assertEqual(unrated.likelihood, 4)

    def test_imports_serial_number_layout(self):
        res = self.client.post(self.url(self.psp), {'file': psp_workbook(serial_no=True)}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual((res.data['details']['created'], res.data['details']['unrated']), (3, 1))
        entry = RiskEntry.objects.get(project=self.psp, sub_risk__name='Market Demand Risk')
        self.assertEqual((entry.likelihood, entry.impact, entry.owner), (4, 3, self.dept))
        self.assertEqual(entry.mitigation_action, 'mitigate')

    def test_blank_owner_falls_back_to_master_data_owner(self):
        sub = SubRisk.objects.create(category=self.category, name='Market Demand Risk')
        other = Project.objects.create(name='Solar', code='HRSPL-1', stage='Pipeline')
        RiskEntry.objects.create(project=other, sub_risk=sub, owner=self.dept)
        wb = openpyxl.load_workbook(psp_workbook())
        wb.active['L9'] = None
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        buf.name = 'psp.xlsx'
        res = self.client.post(self.url(self.psp), {'file': buf}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(RiskEntry.objects.get(project=self.psp, sub_risk=sub).owner, self.dept)

    def test_rejects_non_psp_project(self):
        other = Project.objects.create(name='Solar', code='HRSPL-1', stage='Pipeline')
        res = self.client.post(self.url(other), {'file': psp_workbook()}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(RiskEntry.objects.exists())
