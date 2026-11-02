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
