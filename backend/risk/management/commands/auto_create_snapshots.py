import calendar
import logging
from django.core.management.base import BaseCommand
from django.utils import timezone
from zoneinfo import ZoneInfo
from risk.models import Project, RiskSnapshot

logger = logging.getLogger(__name__)

class Command(BaseCommand):
    help = 'Auto create snapshots for all projects on specific calendar days (1st, 7th, 14th, 21st, 28th, and last day) at 7PM IST.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help='Force snapshot creation regardless of the calendar day',
        )

    def handle(self, *args, **options):
        force = options['force']
        
        # Get current time in IST (Asia/Kolkata)
        try:
            ist_tz = ZoneInfo('Asia/Kolkata')
        except Exception:
            # Fallback if ZoneInfo doesn't find it directly on the OS/system
            from datetime import timezone as datetime_timezone, timedelta
            ist_tz = datetime_timezone(timedelta(hours=5, minutes=30))
            
        ist_now = timezone.now().astimezone(ist_tz)
        ist_date = ist_now.date()
        day = ist_date.day
        
        _, last_day = calendar.monthrange(ist_date.year, ist_date.month)
        
        is_snapshot_day = day in (1, 7, 14, 21, 28) or day == last_day
        
        if not is_snapshot_day and not force:
            self.stdout.write(f"Today is {ist_date} (day {day}, last day of month is {last_day}). Not a snapshot day. Skipping snapshot creation.")
            return

        self.stdout.write(f"Starting auto-creation of snapshots for date: {ist_date} (day {day})...")
        
        projects = Project.objects.all()
        snapshots_to_create = []
        
        for project in projects:
            risks = project.risk_entries.all()
            for r in risks:
                snapshots_to_create.append(RiskSnapshot(
                    project=project,
                    sub_risk=r.sub_risk,
                    risk_score=r.risk_score,
                    justification=r.justification,
                    mitigation_action=r.mitigation_action,
                    financial_impact=r.financial_impact,
                    other_impact=r.other_impact,
                    snapshot_date=ist_date
                ))
                
        if snapshots_to_create:
            RiskSnapshot.objects.bulk_create(snapshots_to_create)
            self.stdout.write(self.style.SUCCESS(
                f"Successfully created {len(snapshots_to_create)} snapshots for {projects.count()} projects for date {ist_date}."
            ))
        else:
            self.stdout.write("No active risk entries found to archive.")
