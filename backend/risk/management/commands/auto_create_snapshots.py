import calendar
import logging
from django.core.management.base import BaseCommand
from django.utils import timezone
from zoneinfo import ZoneInfo
from risk.models import Project, RiskSnapshot

logger = logging.getLogger(__name__)

class Command(BaseCommand):
    help = 'Auto create snapshots for all projects every Friday and on the last day of the month, at 7PM IST.'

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

        is_snapshot_day = ist_date.weekday() == 4 or day == last_day  # Friday = weekday 4

        if not is_snapshot_day and not force:
            self.stdout.write(f"Today is {ist_date} (not a Friday, and last day of month is {last_day}). Not a snapshot day. Skipping snapshot creation.")
            return

        self.stdout.write(f"Starting auto-creation of snapshots for date: {ist_date}...")

        projects = Project.objects.all()
        created_count = 0
        updated_count = 0

        for project in projects:
            risks = project.risk_entries.all()
            for r in risks:
                _, snap_created = RiskSnapshot.objects.update_or_create(
                    project=project,
                    sub_risk=r.sub_risk,
                    snapshot_date=ist_date,
                    defaults={
                        'risk_score': r.risk_score,
                        'likelihood': r.likelihood,
                        'impact': r.impact,
                        'weightage': r.weightage,
                        'justification': r.justification,
                        'mitigation_action': r.mitigation_action,
                        'financial_impact': r.financial_impact,
                        'other_impact': r.other_impact,
                    }
                )
                if snap_created:
                    created_count += 1
                else:
                    updated_count += 1

        if created_count or updated_count:
            try:
                from risk.realtime import broadcast
                broadcast('snapshots')
            except Exception as e:
                logger.warning(f"Could not broadcast snapshot update: {e}")

            msg = (
                f"Successfully archived {created_count + updated_count} risk entries ({created_count} created, {updated_count} updated) "
                f"across {projects.count()} projects for date {ist_date}."
            )
            logger.info(msg)
            self.stdout.write(self.style.SUCCESS(msg))
        else:
            self.stdout.write("No active risk entries found to archive.")
