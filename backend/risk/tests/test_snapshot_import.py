import datetime
import os
import tempfile

import openpyxl
from openpyxl.styles import PatternFill
from django.test import TestCase

from risk.models import Project, RiskCategory, RiskEntry, RiskSnapshot, SubRisk
from seed_risk_data import seed_data


def snapshot_workbook(likelihood, impact):
    wb = openpyxl.Workbook()
    fill = PatternFill('solid', fgColor='FF006666')
    tax = wb.active
    tax.title = 'HRSPL-336'
    tax['A8'] = 'STRATEGIC RISK'
    tax['A8'].fill = fill
    tax['B9'] = 'Market Risk'
    wb.create_sheet('Dashboard')['A6'] = 'P1'
    ws = wb.create_sheet('P1')
    ws['A8'] = 'STRATEGIC RISK'
    ws['A8'].fill = fill
    ws['B9'], ws['C9'], ws['D9'], ws['E9'], ws['F9'] = 'Market Risk', 'desc', likelihood, impact, 1
    ws['I9'], ws['K9'] = 'why', 'mitigate'
    fd, path = tempfile.mkstemp(suffix='.xlsx')
    os.close(fd)
    wb.save(path)
    return path


class SnapshotImportSyncsLiveTest(TestCase):
    def run_import(self, month_end, likelihood, impact):
        path = snapshot_workbook(likelihood, impact)
        try:
            return seed_data(path, force=True, as_snapshot_date=month_end)
        finally:
            os.unlink(path)

    def test_latest_snapshot_updates_live_risk_and_backfill_does_not(self):
        sep, aug = datetime.date(2026, 9, 30), datetime.date(2026, 8, 31)

        stats = self.run_import(sep, 4, 3)
        entry = RiskEntry.objects.get(project__code='P1', sub_risk__name='Market Risk')
        self.assertEqual((entry.likelihood, entry.impact, entry.justification), (4, 3, 'why'))
        self.assertEqual(stats['live_updated'], 1)

        # A weekly Friday auto-snapshot after month-end doesn't block the sync.
        RiskSnapshot.objects.create(project=entry.project, sub_risk=entry.sub_risk,
                                    risk_score=entry.risk_score, snapshot_date=datetime.date(2026, 10, 2))
        # Re-importing the latest month updates the existing live risk in place.
        self.run_import(sep, 5, 3)
        entry.refresh_from_db()
        self.assertEqual((entry.likelihood, entry.trend), (5, 'up'))

        # An older month only lands in history.
        stats = self.run_import(aug, 1, 1)
        entry.refresh_from_db()
        self.assertEqual(entry.likelihood, 5)
        self.assertEqual(stats['live_updated'], 0)
        self.assertEqual(RiskSnapshot.objects.filter(snapshot_date=aug).count(), 1)


class FirstSnapshotBecomesLiveTest(TestCase):
    def run_import(self, month_end, portfolio=None):
        path = snapshot_workbook(4, 3)
        try:
            return seed_data(path, force=True, as_snapshot_date=month_end, portfolio=portfolio)
        finally:
            os.unlink(path)

    def test_first_import_overwrites_live_sheet_fully_but_later_ones_do_not(self):
        cat = RiskCategory.objects.create(name='Strategic Risk')
        sub = SubRisk.objects.create(category=cat, name='Market Risk')
        project = Project.objects.create(code='P1', name='P1', stage='Pipeline')
        RiskEntry.objects.create(project=project, sub_risk=sub, description='old', likelihood=1, impact=1, weightage=1)

        stats = self.run_import(datetime.date(2026, 9, 30))
        self.assertEqual(stats['first_import_projects'], ['P1'])
        entry = RiskEntry.objects.get(project=project, sub_risk=sub)
        self.assertEqual((entry.description, entry.likelihood), ('desc', 4))  # description comes from the full row

        entry.description = 'edited live'
        entry.save()
        stats = self.run_import(datetime.date(2026, 10, 31))
        self.assertEqual(stats['first_import_projects'], [])
        entry.refresh_from_db()
        self.assertEqual(entry.description, 'edited live')  # not a first import: live text untouched

    def test_portfolio_filter_skips_other_portfolio_and_creates_psp(self):
        Project.objects.create(code='P1', name='P1', stage='Pipeline')  # Utility
        self.run_import(datetime.date(2026, 9, 30), portfolio='psp')
        self.assertFalse(RiskSnapshot.objects.filter(project__code='P1').exists())

        Project.objects.filter(code='P1').delete()
        self.run_import(datetime.date(2026, 9, 30), portfolio='psp')
        self.assertTrue(Project.objects.get(code='P1').is_psp)


PSP_REGISTER = os.path.join(os.path.dirname(__file__), 'fixtures', 'psp_register_dummy.xlsx')


class PspRegisterImportTest(TestCase):
    def test_register_without_dashboard_imports_as_psp_projects(self):
        stats = seed_data(PSP_REGISTER, force=True, as_snapshot_date=datetime.date(2026, 10, 31))
        p = Project.objects.get(code='PSP-Dummy-B')
        self.assertTrue(p.is_psp)
        self.assertEqual((p.name, p.stage, p.technology), ('Dummy PSP 1360 MW', 'Pipeline', 'PSP 1360 MW'))
        self.assertEqual(float(p.capacity_mw), 1360)
        self.assertEqual(p.next_review_date, datetime.date(2026, 11, 16))
        # 109 risk rows (all distinct), each a snapshot and (first import) a live risk.
        self.assertEqual(RiskEntry.objects.filter(project=p).count(), 109)
        self.assertEqual(RiskSnapshot.objects.filter(project=p).count(), 109)
        e = RiskEntry.objects.get(project=p, sub_risk__name='Sub-Risk 1')
        self.assertEqual((e.likelihood >= 1, e.impact >= 1), (True, True))
        self.assertTrue(Project.objects.get(code='PSP-Dummy-A').is_psp)
        self.assertEqual(stats['first_import_projects'], ['PSP-Dummy-A', 'PSP-Dummy-B'])

    def test_utility_portfolio_never_imports_a_psp_register(self):
        seed_data(PSP_REGISTER, force=True, as_snapshot_date=datetime.date(2026, 10, 31), portfolio='utility')
        self.assertFalse(Project.objects.exists())
