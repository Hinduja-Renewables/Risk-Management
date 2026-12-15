from django.shortcuts import get_object_or_404
from rest_framework import viewsets, permissions, status, views, serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Min, Avg, Count, Q, Exists, OuterRef, Subquery, Value, BooleanField, F
from django.db.models.functions import Coalesce
from django.db.models import Prefetch
from django.db import transaction, IntegrityError
from django.contrib.auth.models import User
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.conf import settings
from django.utils import timezone
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from django.core.mail import send_mail
from datetime import datetime, timedelta
import random
import logging
import requests
from decouple import config
from .auth_utils import acquire_token_by_auth_code, get_auth_url

logger = logging.getLogger(__name__)


from .models import (
    Department, Role, UserProfile, Project,
    RiskCategory, SubRisk, RiskEntry, RiskSnapshot, AuditLog,
    ProjectAttachment, InAppNotification, RiskChangeRequest, EnterpriseRisk, EscalationSetting, RiskEscalation,
    PspApprovalFlow, PspApprovalStage,
)
from .serializers import (
    DepartmentSerializer, RoleSerializer, UserProfileSerializer,
    ProjectSerializer, RiskCategorySerializer, SubRiskSerializer,
    RiskEntrySerializer, RiskSnapshotSerializer, UserSerializer,
    AuditLogSerializer,
    ProjectAttachmentSerializer, DepartmentRiskEntrySerializer, InAppNotificationSerializer,
    RiskChangeRequestSerializer, EnterpriseRiskSerializer, EscalationSettingSerializer,
    PspApprovalFlowSerializer,
)
from .portfolio import portfolio_access, scope_projects, psp_route, can_act_on, is_risk_analyst, effective_level, next_level, stage_label, not_yet_at_my_stage
from .email_utils import notify_psp_level
from .realtime import broadcast
from .permissions import (
    HasModuleAccess, get_effective_risk_access_level, is_project_approver_only, is_admin_or_approver,
    is_leadership, leadership_assigned_project_ids, leadership_assigned_department_ids,
)
from .email_utils import (
    notify_risk_creation, notify_project_change,
    notify_new_risk_request, notify_field_change_request,
    notify_approval_to_requester, notify_approval_to_admin,
    notify_rejection, send_auto_email, notify_risk_escalation,
    resolve_escalation_extra_recipients,
)


def notify_overdue_assessments(user):
    today = timezone.now().date()
    now = timezone.now()
    # assessment_date is auto-computed on every Project.save() (from next_review_date,
    # which itself defaults to the 13th of this/next month), so it can already be in
    # the past the moment a project is created -- before anyone ever assigned it on
    # purpose. Lapsing alone isn't "overdue": only nudge people once the project's risk
    # owners have actually gone quiet (same signal escalate_stale_risks uses).
    OWNER_STALE_THRESHOLD_DAYS = 45
    stale_cutoff = now - timedelta(days=OWNER_STALE_THRESHOLD_DAYS)

    candidate_projects = list(
        Project.objects.filter(assessment_date__lt=today)
        .exclude(assessment_ack_for_date=F('assessment_date'))
        # A pending RiskChangeRequest means the user already acted and it's sitting
        # with an admin -- don't also nag them that the assessment is "overdue".
        .exclude(risk_change_requests__status='PENDING')
        .distinct()
    )
    projects = [
        p for p in candidate_projects
        if p.risk_entries.annotate(
            last_owner_activity=Coalesce('owner_last_acknowledged_at', 'updated_at')
        ).filter(last_owner_activity__lte=stale_cutoff).exists()
    ]
    overdue_project_ids = {p.id for p in projects}

    # Auto-resolve: a project that is no longer overdue (assessment acknowledged,
    # or date pushed out) shouldn't leave a stale "Assessment overdue" alert behind.
    InAppNotification.objects.filter(
        title='Assessment overdue', is_read=False,
    ).exclude(project_id__in=overdue_project_ids).update(is_read=True)

    if not projects:
        return

    for project in projects:
        risk_owner_depts = list(project.risk_entries.values_list('owner_id', flat=True))
        assigned_user_depts = list(project.assigned_users.values_list('departments__id', flat=True))
        dept_ids = set([d for d in (risk_owner_depts + assigned_user_depts) if d is not None])

        matching_users = User.objects.filter(
            Q(profile__departments__id__in=dept_ids) |
            Q(is_superuser=True) |
            Q(username__in=['Raj', 'Swatantra', 'raj', 'swatantra'])
        ).distinct()

        message = f"Assessment date has been crossed for project {project.code}."

        for u in matching_users:
            # Skip if this project already has an unresolved overdue alert for this user
            # (rather than re-alerting every day the project stays overdue).
            already_alerted = InAppNotification.objects.filter(
                user=u, project=project, title='Assessment overdue', is_read=False,
            ).exists()
            if not already_alerted:
                InAppNotification.objects.create(
                    user=u,
                    project=project,
                    title='Assessment overdue',
                    message=message,
                    link=f"/projects/{project.id}/risks",
                )

    # Individual "Assessment overdue" emails disabled here; the in-app
    # notifications created above are picked up by the 6:00 PM IST daily
    # digest instead of firing a separate email per user, per day.


def notify_mitigation_breaches(user):
    """A risk's mitigation is "breached" once its own target timeline has
    passed without the owner coming back to update it -- same staleness
    signal escalate_stale_risks uses, but keyed off this risk's own
    mitigation_timeline instead of a fixed 45-day window. Recipients and
    dedup/auto-resolve follow the same pattern as Assessment Overdue above,
    so this alert reaches the same stakeholders alongside it."""
    from collections import defaultdict
    today = timezone.now().date()

    candidates = RiskEntry.objects.annotate(
        last_owner_activity=Coalesce('owner_last_acknowledged_at', 'updated_at')
    ).filter(
        mitigation_timeline__isnull=False,
        mitigation_timeline__lt=today,
    ).select_related('project', 'sub_risk', 'owner')

    breached_by_project = defaultdict(list)
    for risk in candidates:
        if risk.last_owner_activity.date() <= risk.mitigation_timeline:
            breached_by_project[risk.project_id].append(risk)

    breached_project_ids = set(breached_by_project.keys())

    # Auto-resolve: a project with no more breached risks (timeline pushed out
    # and approved, or owner updated it) shouldn't keep a stale alert around.
    InAppNotification.objects.filter(
        title='Mitigation timeline breached', is_read=False,
    ).exclude(project_id__in=breached_project_ids).update(is_read=True)

    if not breached_by_project:
        return

    for project_id, risks in breached_by_project.items():
        project = risks[0].project
        risk_owner_depts = [r.owner_id for r in risks]
        assigned_user_depts = list(project.assigned_users.values_list('departments__id', flat=True))
        dept_ids = set([d for d in (risk_owner_depts + assigned_user_depts) if d is not None])

        matching_users = User.objects.filter(
            Q(profile__departments__id__in=dept_ids) |
            Q(is_superuser=True) |
            Q(username__in=['Raj', 'Swatantra', 'raj', 'swatantra'])
        ).distinct()

        names = ', '.join(r.sub_risk.name for r in risks)
        message = f"Mitigation timeline has passed without an update for: {names} ({project.code})."

        for u in matching_users:
            already_alerted = InAppNotification.objects.filter(
                user=u, project=project, title='Mitigation timeline breached', is_read=False,
            ).exists()
            if not already_alerted:
                InAppNotification.objects.create(
                    user=u,
                    project=project,
                    title='Mitigation timeline breached',
                    message=message,
                    link=f"/projects/{project.id}/risks",
                )

    # Individual emails disabled here too; picked up by the 6:00 PM IST daily
    # digest, same as Assessment Overdue.


def create_audit_log(user, action, module, details, request=None, risk_entry=None, change_request=None, comment=''):
    ip = None
    if request:
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip = x_forwarded_for.split(',')[0]
        else:
            ip = request.META.get('REMOTE_ADDR')

    AuditLog.objects.create(
        user=user,
        action=action,
        module=module,
        details=details,
        comment=comment,
        ip_address=ip,
        risk_entry=risk_entry,
        change_request=change_request,
    )


def _maybe_ack_owner(risk, user):
    """
    Stamp owner_last_acknowledged_at when the given user belongs to the risk's
    owning department (or holds its owning role), so "risk aging" reflects the
    owner's own activity rather than an admin/approver edit made on the owner's
    behalf. A risk is owned by either a department or a role, not both.
    """
    is_owner = (
        (risk.owner_id and hasattr(user, 'profile') and user.profile.departments.filter(id=risk.owner_id).exists())
        or (risk.owner_role_id and hasattr(user, 'profile') and user.profile.role_id == risk.owner_role_id)
    )
    if is_owner:
        risk.owner_last_acknowledged_at = timezone.now()
        risk.save(update_fields=['owner_last_acknowledged_at'])
    return bool(is_owner)


def _set_auth_cookies(response, request, access_token, refresh_token):
    """Set the httponly access/refresh JWT cookies shared by every login flow."""
    response.set_cookie(
        key='access_token',
        value=access_token,
        httponly=True,
        secure=request.is_secure(),
        samesite='Strict',
        max_age=24 * 60 * 60
    )
    response.set_cookie(
        key='refresh_token',
        value=refresh_token,
        httponly=True,
        secure=request.is_secure(),
        samesite='Strict',
        max_age=7 * 24 * 60 * 60
    )
    return response


def _diff_fields(old_data, new_data):
    """Compare two {field: value} dicts and return the changed entries as
    [{'field': 'Field Name', 'old': str, 'new': str}, ...] for edit-notification emails."""
    changes = []
    for key in old_data:
        if old_data[key] != new_data[key]:
            changes.append({
                'field': key.replace('_', ' ').title(),
                'old': str(old_data[key]) if old_data[key] is not None else '—',
                'new': str(new_data[key]) if new_data[key] is not None else '—'
            })
    return changes


def sync_risk_across_projects(source_risk, *, previous_sub_risk_id=None, delete=False):
    """
    Mirror a risk change across every project.

    The edited risk acts as the canonical source for shared fields such as
    category/sub-risk, description, and owner.
    """
    if delete:
        match_ids = {previous_sub_risk_id or source_risk.sub_risk_id}
        deleted_count, _ = RiskEntry.objects.filter(sub_risk_id__in=match_ids).delete()
        return {'deleted': deleted_count, 'updated': 0, 'created': 0}

    match_ids = {source_risk.sub_risk_id}
    if previous_sub_risk_id and previous_sub_risk_id != source_risk.sub_risk_id:
        match_ids.add(previous_sub_risk_id)

    updated_count = 0
    created_count = 0
    source_project_id = source_risk.project_id

    for project in Project.objects.all():
        if project.id == source_project_id:
            continue

        project_risks = RiskEntry.objects.filter(project=project, sub_risk_id__in=match_ids)
        if project_risks.exists():
            for entry in project_risks:
                entry.sub_risk = source_risk.sub_risk
                entry.description = source_risk.description
                entry.owner = source_risk.owner
                entry.updated_by = source_risk.updated_by
                entry.save()
                updated_count += 1
            continue

        RiskEntry.objects.create(
            project=project,
            sub_risk=source_risk.sub_risk,
            description=source_risk.description,
            likelihood=source_risk.likelihood,
            impact=source_risk.impact,
            weightage=source_risk.weightage,
            trend=source_risk.trend,
            justification=source_risk.justification,
            existing_control=source_risk.existing_control,
            mitigation_action=source_risk.mitigation_action,
            financial_impact=source_risk.financial_impact,
            other_impact=source_risk.other_impact,
            owner=source_risk.owner,
            updated_by=source_risk.updated_by,
            is_justification_acknowledged=source_risk.is_justification_acknowledged,
        )
        created_count += 1

    return {'deleted': 0, 'updated': updated_count, 'created': created_count}


def wants_all_projects(request):
    """
    Whether this write should fan out to every project.

    Propagation is opt-in per request, not implied by being a superuser. The
    Master Data page (the central risk repository) sets the flag; the per-project
    risk sheet and the approval queue don't -- an admin editing one project's
    risk must not silently rewrite that risk on all the others.
    """
    raw = getattr(request, 'data', None) or {}
    val = raw.get('apply_to_all_projects') if hasattr(raw, 'get') else None
    if val is None:
        val = request.query_params.get('apply_to_all_projects')
    return str(val).lower() in ('true', '1')


class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        from django.contrib.auth import authenticate
        from django.core.exceptions import PermissionDenied

        username = attrs.get(self.username_field, '')
        password = attrs.get('password')

        user = User.objects.filter(Q(username__iexact=username) | Q(email__iexact=username)).first()
        if not user:
            raise drf_serializers.ValidationError({'error': 'No user found with that username or email.'})
        if not user.is_active:
            raise drf_serializers.ValidationError({'error': 'Account is disabled. Please contact administrator.'})
        if not user.has_usable_password():
            raise drf_serializers.ValidationError({'error': 'Password is not set for this account.'})

        # Route the actual credential check through Django's authenticate() --
        # calling check_password() directly bypassed django-axes entirely (it
        # hooks into authenticate() via AUTHENTICATION_BACKENDS), so failed-login
        # lockout was never actually engaging on this path.
        try:
            authenticated_user = authenticate(request=self.context.get('request'), username=user.username, password=password)
        except PermissionDenied:
            raise drf_serializers.ValidationError({'error': 'Too many failed login attempts. Please try again in a few minutes.'})
        if authenticated_user is None:
            raise drf_serializers.ValidationError({'error': 'Incorrect password.'})
        user = authenticated_user

        # last_login is never set by this JWT flow otherwise (no django login()
        # signal fires), so it doubles as a free "has this user ever signed in
        # before" check -- used by the frontend to say "Welcome" vs "Welcome back".
        is_first_login = user.last_login is None
        user.last_login = timezone.now()
        user.save(update_fields=['last_login'])

        refresh = RefreshToken.for_user(user)
        return {
            'refresh': str(refresh),
            'access': str(refresh.access_token),
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'is_superuser': user.is_superuser,
                'is_first_login': is_first_login,
            }
        }


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer

    def post(self, request, *args, **kwargs):
        from rest_framework.exceptions import ValidationError as DRFValidationError
        try:
            response = super().post(request, *args, **kwargs)
        except DRFValidationError as exc:
            # Re-raise simplejwt/DRF validation errors as clean JSON with 'error' key
            detail = exc.detail
            if isinstance(detail, dict) and 'error' in detail:
                raw = detail['error']
                msg = raw[0] if isinstance(raw, list) else raw
            elif isinstance(detail, list):
                msg = detail[0] if detail else 'Authentication failed.'
            else:
                msg = str(detail)
            return Response({'error': str(msg)}, status=status.HTTP_400_BAD_REQUEST)

        if response.status_code == 200:
            access_token = response.data.pop('access', None)
            refresh_token = response.data.pop('refresh', None)
            
            _set_auth_cookies(response, request, access_token, refresh_token)
        return response

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    
    def get_queryset(self):
        user = self.request.user
        # select_related('user') -- the serializer reads obj.user.username per row.
        logs = AuditLog.objects.select_related('user').order_by('-timestamp')
        if user.is_superuser:
            return logs
            
        # Check if user has role-based permission to view all logs
        try:
            role = user.profile.role
            perms = role.module_permissions if role else {}
            if perms.get('all') in ['edit', 'view'] or perms.get('audit_logs', {}).get('view'):
                return logs
        except:
            pass
            
        return logs.filter(user=user)
    
    module_name = 'audit_logs'

    @action(detail=False, methods=['get'])
    def export(self, request):
        import openpyxl
        from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
        from django.http import HttpResponse
        import tempfile
        import os
        from risk.models import SubRisk

        logs = self.filter_queryset(self.get_queryset())

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Audit Logs"
        ws.views.sheetView[0].showGridLines = True

        # Header Row
        headers = [
            "Timestamp", 
            "User", 
            "Action", 
            "Module", 
            "Details", 
            "Target Risk / Entity", 
            "Proposed/Actual Changes", 
            "IP Address"
        ]
        
        # Styles
        header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        header_fill = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
        center_align = Alignment(horizontal="center", vertical="center", wrap_text=True)
        left_align = Alignment(horizontal="left", vertical="center", wrap_text=True)
        
        thin_border = Border(
            left=Side(style='thin', color='D9D9D9'),
            right=Side(style='thin', color='D9D9D9'),
            top=Side(style='thin', color='D9D9D9'),
            bottom=Side(style='thin', color='D9D9D9')
        )
        
        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.value = header
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center_align
            cell.border = thin_border

        # Populate rows
        for row_idx, log in enumerate(logs, 2):
            target_risk = ""
            proposed_changes = ""

            if log.module == 'Risk':
                risk_entry = log.risk_entry
                change_req = log.change_request
                if not risk_entry and change_req:
                    risk_entry = change_req.risk_entry

                if risk_entry:
                    target_risk = f"[{risk_entry.project.code}] {risk_entry.sub_risk.name}"
                elif change_req:
                    sub_risk_name = None
                    sub_risk_id = (change_req.payload or {}).get('sub_risk') or (change_req.payload or {}).get('sub_risk_id')
                    if sub_risk_id:
                        try:
                            sub_risk_name = SubRisk.objects.get(pk=sub_risk_id).name
                        except SubRisk.DoesNotExist:
                            pass
                    target_risk = f"[{change_req.project.code}]" + (f" {sub_risk_name}" if sub_risk_name else "")

                if change_req:
                    payload = change_req.payload or {}
                    lines = []
                    lines.append(f"Request Type: {change_req.request_type}")
                    lines.append(f"Status: {change_req.status}")
                    if change_req.review_comment:
                        lines.append(f"Review Comment: {change_req.review_comment}")
                    
                    if change_req.request_type == 'UPDATE' and change_req.old_payload:
                        old_p = change_req.old_payload
                        lines.append("\nProposed Changes (Old ➔ New):")
                        fields_to_compare = [
                            ('description', 'Description'),
                            ('likelihood', 'Likelihood'),
                            ('impact', 'Impact'),
                            ('weightage', 'Weightage'),
                            ('justification', 'Justification'),
                            ('existing_control', 'Existing Control'),
                            ('mitigation_action', 'Mitigation Action'),
                            ('financial_impact', 'Financial Impact'),
                            ('other_impact', 'Other Impact'),
                        ]
                        
                        has_changes = False
                        for key, label in fields_to_compare:
                            new_val = payload.get(key)
                            old_val = old_p.get(key)
                            if new_val == '': new_val = None
                            if old_val == '': old_val = None
                            
                            str_new = str(new_val) if new_val is not None else '—'
                            str_old = str(old_val) if old_val is not None else '—'
                            
                            if str_new != str_old:
                                lines.append(f"  {label}: {str_old} ➔ {str_new}")
                                has_changes = True
                                
                        new_owner_id = payload.get('owner') or payload.get('owner_id')
                        old_owner_id = old_p.get('owner_id')
                        if str(new_owner_id) != str(old_owner_id) and (new_owner_id is not None or old_owner_id is not None):
                            from risk.models import Department
                            new_owner_name = "—"
                            old_owner_name = old_p.get('owner', '—')
                            if new_owner_id:
                                try:
                                    new_owner_name = Department.objects.get(pk=new_owner_id).name
                                except:
                                    new_owner_name = str(new_owner_id)
                            lines.append(f"  Owner Department: {old_owner_name} ➔ {new_owner_name}")
                            has_changes = True

                        if not has_changes:
                            lines.append("  (No fields modified)")
                    else:
                        lines.append("\nProposed Values:")
                        for key, val in payload.items():
                            if key in ('project', 'sub_risk', 'owner', 'project_id', 'sub_risk_id', 'owner_id'):
                                if key in ('sub_risk', 'sub_risk_id') and val:
                                    try:
                                        sub = SubRisk.objects.get(pk=val)
                                        lines.append(f"  Sub Risk: {sub.name}")
                                    except:
                                        lines.append(f"  Sub Risk ID: {val}")
                                elif key in ('owner', 'owner_id') and val:
                                    from risk.models import Department
                                    try:
                                        dept = Department.objects.get(pk=val)
                                        lines.append(f"  Owner Department: {dept.name}")
                                    except:
                                        lines.append(f"  Owner Department ID: {val}")
                                continue
                            
                            if key in ['description', 'likelihood', 'impact', 'weightage', 'justification', 'existing_control', 'mitigation_action', 'financial_impact', 'other_impact']:
                                field_name = key.replace('_', ' ').title()
                                lines.append(f"  {field_name}: {val}")
                    
                    proposed_changes = "\n".join(lines)

                elif risk_entry and log.action in ('CREATE', 'UPDATE'):
                    lines = [
                        f"Action: Direct {log.action}",
                        "\nCurrent Values:",
                        f"  Description: {risk_entry.description}",
                        f"  Likelihood: {risk_entry.likelihood}",
                        f"  Impact: {risk_entry.impact}",
                        f"  Weightage: {risk_entry.weightage}",
                        f"  Owner: {risk_entry.owner.name if risk_entry.owner else 'None'}",
                        f"  Mitigation: {risk_entry.mitigation_action}"
                    ]
                    proposed_changes = "\n".join(lines)

            ts_str = log.timestamp.strftime('%Y-%m-%d %H:%M:%S')
            user_str = log.user.username if log.user else "System"

            row_data = [
                ts_str,
                user_str,
                log.action,
                log.module,
                log.details,
                target_risk,
                proposed_changes,
                log.ip_address or "Internal"
            ]

            bg_color = "F2F2F2" if row_idx % 2 == 0 else "FFFFFF"
            row_fill = PatternFill(start_color=bg_color, end_color=bg_color, fill_type="solid")

            for col_idx, val in enumerate(row_data, 1):
                cell = ws.cell(row=row_idx, column=col_idx, value=val)
                cell.fill = row_fill
                cell.alignment = left_align
                cell.border = thin_border
                cell.font = Font(name="Calibri", size=10)

        for col in ws.columns:
            max_len = 0
            for cell in col:
                val_str = str(cell.value or '')
                lines = val_str.split('\n')
                for line in lines:
                    if len(line) > max_len:
                        max_len = len(line)
            col_letter = openpyxl.utils.get_column_letter(col[0].column)
            target_width = min(max(max_len + 3, 10), 70 if col_letter in ('G', 'E') else 45)
            ws.column_dimensions[col_letter].width = target_width

        with tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx') as tmp:
            wb.save(tmp.name)
            tmp_path = tmp.name

        with open(tmp_path, 'rb') as f:
            file_data = f.read()

        if os.path.exists(tmp_path):
            os.unlink(tmp_path)

        response = HttpResponse(
            file_data,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="Audit_Logs.xlsx"'
        return response

class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    module_name = 'system_settings'

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated(), HasModuleAccess()]

    def perform_destroy(self, instance):
        name = instance.name
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Department", f"Deleted department: {name}", self.request)

    @action(detail=False, methods=['get'])
    def my_head_scores(self, request):
        """For a Department Head (Department.head == request.user): this
        department's own overall score on every project it has risks on --
        the cross-project view get_department_scores (per-project only) doesn't
        provide. A 'Leadership' role sees every department's scores, not just
        one they head."""
        if is_leadership(request.user):
            dept_ids = leadership_assigned_department_ids(request.user)
            headed_depts = Department.objects.filter(id__in=dept_ids) if dept_ids else Department.objects.all()
        else:
            headed_depts = Department.objects.filter(head=request.user)
        if not headed_depts.exists():
            return Response([])

        entries = (
            RiskEntry.objects.filter(owner__in=headed_depts, likelihood__gt=2)
            .select_related('project', 'owner')
        )
        entries = scope_projects(entries, request, 'project__')
        buckets = {}
        for e in entries:
            key = (e.owner_id, e.project_id)
            bucket = buckets.setdefault(key, {
                'department_id': e.owner_id,
                'department_name': e.owner.name,
                'project_id': e.project_id,
                'project_name': e.project.name,
                'project_code': e.project.code,
                'scores': [],
            })
            bucket['scores'].append(float(e.risk_score))

        result = [{
            **{k: v for k, v in b.items() if k != 'scores'},
            'avg_score': round(sum(b['scores']) / len(b['scores']), 1),
            'risk_count': len(b['scores']),
        } for b in buckets.values()]
        result.sort(key=lambda d: d['avg_score'], reverse=True)
        return Response(result)

class RoleViewSet(viewsets.ModelViewSet):
    queryset = Role.objects.all()
    serializer_class = RoleSerializer
    module_name = 'system_settings'

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated(), HasModuleAccess()]

    def perform_destroy(self, instance):
        name = instance.name
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Role", f"Deleted role: {name}", self.request)

class ProjectViewSet(viewsets.ModelViewSet):
    queryset = Project.objects.all()
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'projects'

    def _clamped_is_psp(self, requested):
        # PSP-only users always create PSP projects, Utility-only users never do;
        # users with both get to choose.
        access = portfolio_access(self.request.user)
        if access == {'psp'}:
            return True
        if 'psp' not in access:
            return False
        return bool(requested)

    def perform_create(self, serializer):
        project = serializer.save(is_psp=self._clamped_is_psp(serializer.validated_data.get('is_psp', False)))
        user = self.request.user
        if hasattr(user, 'profile'):
            user.profile.assigned_projects.add(project)
        create_audit_log(user, "CREATE", "Project", f"Created project: {project.name}", self.request)
        notify_project_change(project, "created")

    def perform_update(self, serializer):
        old_instance = self.get_object()
        old_data = {
            'name': old_instance.name,
            'code': old_instance.code,
            'stage': old_instance.stage,
            'operational_status': old_instance.operational_status,
            'location': old_instance.location,
            'technology': old_instance.technology,
            'taken_type': old_instance.taken_type,
            'capacity_mw': old_instance.capacity_mw,
            'assessment_date': old_instance.assessment_date,
            'next_review_date': old_instance.next_review_date,
        }

        original_review_date = old_instance.next_review_date
        extra = {}
        if 'is_psp' in serializer.validated_data:
            extra['is_psp'] = self._clamped_is_psp(serializer.validated_data['is_psp'])
            if not extra['is_psp']:
                extra['psp_flow'] = None
        project = serializer.save(**extra)
        
        # If next_review_date changed, synchronize it to all other projects
        if project.next_review_date != original_review_date:
            Project.objects.exclude(id=project.id).update(
                next_review_date=project.next_review_date,
                assessment_date=project.assessment_date
            )
            create_audit_log(
                self.request.user, 
                "UPDATE", 
                "Project", 
                f"Synced next review date ({project.next_review_date}) and assessment date ({project.assessment_date}) to all projects", 
                self.request
            )
            
        create_audit_log(self.request.user, "UPDATE", "Project", f"Updated project: {project.name}", self.request)
        notify_project_change(project, "updated")

        new_data = {
            'name': project.name,
            'code': project.code,
            'stage': project.stage,
            'operational_status': project.operational_status,
            'location': project.location,
            'technology': project.technology,
            'taken_type': project.taken_type,
            'capacity_mw': project.capacity_mw,
            'assessment_date': project.assessment_date,
            'next_review_date': project.next_review_date,
        }

        changes = _diff_fields(old_data, new_data)

        try:
            from risk.email_utils import notify_project_edit
            notify_project_edit(project, self.request.user, changes)
        except Exception as e:
            logger.error(f"Failed to send project edit notification: {e}")
    
    def perform_destroy(self, instance):
        name = instance.name
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Project", f"Deleted project: {name}", self.request)

    def get_queryset(self):
        user = self.request.user
        # Card status reflects the whole project's pending state, not just this
        # viewer's own requests -- otherwise it goes green for one user while other
        # departments still have unapproved changes outstanding.
        pending_exists = Exists(
            RiskChangeRequest.objects.filter(
                project=OuterRef('pk'),
                status='PENDING'
            )
        )
        hidden = Q() if user.is_superuser else not_yet_at_my_stage(user)
        if hidden:
            pending_exists = Exists(RiskChangeRequest.objects.filter(project=OuterRef('pk'), status='PENDING').exclude(hidden))
        # Leadership's "Assigned projects" field can't itself signal "no subset" --
        # the user admin form requires picking at least one project for every
        # account, Leadership included. Departmental association has no such
        # requirement, so that's the real on/off switch for scoping Leadership
        # down to their assigned_projects vs. the whole portfolio.
        if user.is_superuser or (is_leadership(user) and leadership_assigned_department_ids(user) is None):
            qs = Project.objects.all()
        else:
            qs = Project.objects.filter(assigned_users__user=user)
        return scope_projects(qs, self.request).annotate(
            _has_pending_approvals=pending_exists
        ).prefetch_related('attachments', 'risk_entries')

    @action(detail=True, methods=['post'])
    def acknowledge_assessment(self, request, pk=None):
        project = self.get_object()
        user = request.user

        if not is_admin_or_approver(user):
            return Response(
                {'detail': 'Only users with project or system approval permissions can acknowledge an assessment.'},
                status=status.HTTP_403_FORBIDDEN
            )
        if not project.assessment_date:
            return Response({'detail': 'This project has no assessment date set.'}, status=status.HTTP_400_BAD_REQUEST)

        project.assessment_ack_for_date = project.assessment_date
        project.assessment_acknowledged_by = user
        project.assessment_acknowledged_at = timezone.now()
        project.save(update_fields=['assessment_ack_for_date', 'assessment_acknowledged_by', 'assessment_acknowledged_at'])

        InAppNotification.objects.filter(
            project=project, title='Assessment overdue', is_read=False,
        ).update(is_read=True)

        create_audit_log(
            user, "ACKNOWLEDGE", "Project",
            f"Acknowledged assessment for {project.code} (due {project.assessment_date})",
            request
        )
        return Response({'status': 'assessment acknowledged'})

    @action(detail=True, methods=['post'])
    def snapshot(self, request, pk=None):
        project = self.get_object()
        risks = project.risk_entries.all()
        snapshots = []
        for r in risks:
            snapshots.append(RiskSnapshot(
                project=project,
                sub_risk=r.sub_risk,
                risk_score=r.risk_score,
                justification=r.justification,
                mitigation_action=r.mitigation_action,
                financial_impact=r.financial_impact,
                other_impact=r.other_impact
            ))
        RiskSnapshot.objects.bulk_create(snapshots)
        broadcast('snapshots', project=project.pk)  # bulk_create skips model signals
        create_audit_log(self.request.user, "SNAPSHOT", "Project", f"Captured monthly snapshot for {project.name}", self.request)
        return Response({'status': f'Captured {len(snapshots)} snapshots'})

    @action(detail=False, methods=['get'])
    def history(self, request):
        date_str = request.query_params.get('date')
        month = request.query_params.get('month')
        project_id = request.query_params.get('project')
        latest = request.query_params.get('latest')
        snapshots = scope_projects(RiskSnapshot.objects.select_related('project', 'sub_risk__category').all(), request, 'project__')

        # `date` takes precedence over `month` when both are supplied.
        if date_str:
            try:
                exact_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            except ValueError:
                return Response({'date': 'Use YYYY-MM-DD format.'}, status=status.HTTP_400_BAD_REQUEST)

            snapshots = snapshots.filter(snapshot_date=exact_date)

        elif month:
            try:
                month_date = datetime.strptime(month, '%Y-%m').date()
            except ValueError:
                return Response({'month': 'Use YYYY-MM format.'}, status=status.HTTP_400_BAD_REQUEST)

            snapshots = snapshots.filter(snapshot_date__year=month_date.year, snapshot_date__month=month_date.month)

            if latest == 'true':
                from django.db.models import OuterRef, Subquery
                latest_dates = RiskSnapshot.objects.filter(
                    project=OuterRef('project'),
                    snapshot_date__year=month_date.year,
                    snapshot_date__month=month_date.month
                ).order_by('-snapshot_date').values('snapshot_date')
                snapshots = snapshots.filter(snapshot_date=Subquery(latest_dates[:1]))

        if project_id:
            snapshots = snapshots.filter(project_id=project_id)

        if not request.user.is_superuser:
            snapshots = snapshots.filter(project__assigned_users__user=request.user)

        serializer = RiskSnapshotSerializer(snapshots.order_by('-snapshot_date'), many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def snapshot_dates(self, request):
        project_id = request.query_params.get('project')
        snapshots = scope_projects(RiskSnapshot.objects.all(), request, 'project__')

        if project_id:
            snapshots = snapshots.filter(project_id=project_id)

        if not request.user.is_superuser:
            snapshots = snapshots.filter(project__assigned_users__user=request.user)

        dates = snapshots.order_by('snapshot_date').values_list('snapshot_date', flat=True).distinct()
        return Response([d.isoformat() for d in dates])

    @action(detail=False, methods=['get'])
    def compare_snapshots(self, request):
        project_id = request.query_params.get('project')
        date_a_str = request.query_params.get('date_a')
        date_b_str = request.query_params.get('date_b')

        if not date_a_str or not date_b_str:
            return Response({'detail': 'Both date_a and date_b are required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            date_a = datetime.strptime(date_a_str, '%Y-%m-%d').date()
            date_b = datetime.strptime(date_b_str, '%Y-%m-%d').date()
        except ValueError:
            return Response({'detail': 'Dates must use YYYY-MM-DD format.'}, status=status.HTTP_400_BAD_REQUEST)

        visible_projects = self.get_queryset()
        if project_id and project_id != 'all':
            target_projects = visible_projects.filter(pk=project_id)
            if not target_projects.exists():
                return Response({'project': 'Project not found.'}, status=status.HTTP_404_NOT_FOUND)
            single_project = target_projects.first()
        else:
            target_projects = visible_projects
            single_project = None

        compare_fields = [
            'likelihood', 'impact', 'weightage', 'risk_score',
            'financial_impact', 'other_impact', 'justification', 'mitigation_action',
        ]

        def snapshots_by_key(snap_date):
            rows = RiskSnapshot.objects.select_related('project', 'sub_risk__category').filter(
                project__in=target_projects, snapshot_date=snap_date
            )
            return {(row.project_id, row.sub_risk_id): row for row in rows}

        snaps_a = snapshots_by_key(date_a)
        snaps_b = snapshots_by_key(date_b)

        def field_value(snapshot, field):
            value = getattr(snapshot, field)
            return str(value) if value is not None else None

        def values_differ(old_val, new_val):
            if old_val is None or new_val is None:
                return old_val != new_val
            try:
                return float(old_val) != float(new_val)
            except (TypeError, ValueError):
                return old_val != new_val

        results = []
        for key in set(snaps_a.keys()) | set(snaps_b.keys()):
            row_a = snaps_a.get(key)
            row_b = snaps_b.get(key)
            sample_row = row_a or row_b
            sub_risk = sample_row.sub_risk
            proj = sample_row.project

            if row_a and not row_b:
                status_label = 'removed'
            elif row_b and not row_a:
                status_label = 'added'
            else:
                status_label = 'changed'

            old_data = {f: field_value(row_a, f) for f in compare_fields} if row_a else {f: None for f in compare_fields}
            new_data = {f: field_value(row_b, f) for f in compare_fields} if row_b else {f: None for f in compare_fields}

            if status_label == 'changed':
                changed_fields = [f for f in compare_fields if values_differ(old_data[f], new_data[f])]
                if not changed_fields:
                    continue
            else:
                changed_fields = compare_fields

            results.append({
                'project_id': proj.id,
                'project_code': proj.code,
                'project_name': proj.name,
                'sub_risk_id': sub_risk.id,
                'sub_risk_name': sub_risk.name,
                'category_name': sub_risk.category.name if sub_risk.category else 'Uncategorized',
                'status': status_label,
                'changed_fields': changed_fields,
                'old': old_data,
                'new': new_data,
            })

        results.sort(key=lambda r: (r['project_code'], r['category_name'], r['sub_risk_name']))

        return Response({
            'project': single_project.id if single_project else 'all',
            'project_name': single_project.name if single_project else 'All Projects',
            'date_a': date_a.isoformat(),
            'date_b': date_b.isoformat(),
            'results': results,
        })

    @action(detail=False, methods=['get'])
    def export_portfolio(self, request):
        user = request.user

        # Must be superuser, have system_approvals, or have project risk approvals.
        if not is_admin_or_approver(user):
            return Response(
                {'detail': 'Only users with project or system approval permissions can export the risk portfolio.'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            import os
            from django.http import HttpResponse
            import tempfile
            from .excel_export import export_risk_portfolio_to_excel
            
            month_str = request.query_params.get('month')
            projects_str = request.query_params.get('projects')
            selected_project_codes = [p.strip() for p in projects_str.split(',')] if projects_str else None
            
            wb = export_risk_portfolio_to_excel(month_str=month_str, selected_project_codes=selected_project_codes)
            
            with tempfile.NamedTemporaryFile(delete=False, suffix='.xlsm') as tmp:
                wb.save(tmp.name)
                tmp_path = tmp.name
                
            with open(tmp_path, 'rb') as f:
                file_data = f.read()
                
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
                
            response = HttpResponse(
                file_data, 
                content_type='application/vnd.ms-excel.sheet.macroEnabled.12'
            )
            response['Content-Disposition'] = 'attachment; filename="HREPL_RiskRegister_Live.xlsm"'
            return response
            
        except Exception as e:
            return Response(
                {'detail': f'Failed to export risk portfolio: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser])
    def import_snapshot(self, request):
        import os
        import calendar
        import tempfile
        
        # 1. Check permissions (must be a superuser or have system_approvals)
        user = request.user
        has_system_approvals = user.is_superuser or (
            hasattr(user, 'profile') and 
            user.profile.role and 
            user.profile.role.module_permissions.get('system_approvals')
        )
        if not has_system_approvals:
            return Response(
                {'detail': 'Only system approvers can import monthly snapshots.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Retrieve parsed data and files directly from DRF's standard parsed request
        month_str = request.data.get('month')  # expected format: "YYYY-MM"
        excel_file = request.FILES.get('file')

        # PSP-only users always import PSP projects, Utility-only users never do; users
        # with both choose via the "PSP projects only" option (omitted = every project).
        access = portfolio_access(user)
        psp_only = str(request.data.get('psp_only', '')).lower() in ('1', 'true', 'on')
        if access == {'psp'}:
            portfolio = 'psp'
        elif 'psp' not in access:
            portfolio = 'utility'
        else:
            portfolio = 'psp' if psp_only else None

        if not month_str:
            return Response({'detail': 'Month is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not excel_file:
            return Response({'detail': 'Excel file is required.'}, status=status.HTTP_400_BAD_REQUEST)

        # 3. Parse month to last day of that month
        try:
            date_parsed = datetime.strptime(month_str, '%Y-%m').date()
            last_day = calendar.monthrange(date_parsed.year, date_parsed.month)[1]
            snapshot_date = date_parsed.replace(day=last_day)
        except ValueError:
            return Response({'detail': 'Invalid month format. Use YYYY-MM.'}, status=status.HTTP_400_BAD_REQUEST)

        # 4. Save uploaded workbook into a temporary file
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix='.xlsm') as tmp:
                for chunk in excel_file.chunks():
                    tmp.write(chunk)
                tmp_path = tmp.name
        except Exception as e:
            return Response({'detail': f'Failed to write uploaded file: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # 5. Execute import
        try:
            from seed_risk_data import seed_data
            
            # Run the seed in snapshot mode for the specified date
            stats = seed_data(tmp_path, force=True, as_snapshot_date=snapshot_date, user=request.user, portfolio=portfolio)
            
            # Clean up
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
                
            return Response({
                'status': 'success',
                'message': f'Monthly snapshot for {month_str} imported successfully as of {snapshot_date}; '
                           f'{stats["live_updated"]} live risks synced.'
                           + (f' First snapshot for {len(stats["first_import_projects"])} project(s): also set as their live risk sheet.'
                              if stats['first_import_projects'] else ''),
                'details': stats
            })
        except Exception as e:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            return Response({'detail': f'Error importing excel data: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)


class PspApprovalFlowViewSet(viewsets.ModelViewSet):
    """Settings for the PSP L1/L2 approval flows. Managed by system approvers; visible to
    anyone with PSP access."""
    queryset = PspApprovalFlow.objects.prefetch_related('stages__approvers', 'projects').all()
    serializer_class = PspApprovalFlowSerializer
    permission_classes = [permissions.IsAuthenticated]

    def _can_manage(self):
        user = self.request.user
        if user.is_superuser:
            return True
        role = getattr(getattr(user, 'profile', None), 'role', None)
        return bool(role and role.module_permissions.get('system_approvals'))

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if 'psp' not in portfolio_access(request.user):
            raise PermissionDenied('PSP access is required.')
        if request.method not in permissions.SAFE_METHODS and not self._can_manage():
            raise PermissionDenied('Only system approvers can change approval flows.')

    def perform_create(self, serializer):
        flow = serializer.save()
        create_audit_log(self.request.user, "CREATE", "Settings", f"Created PSP approval flow: {flow.name}", self.request)

    def perform_update(self, serializer):
        flow = serializer.save()
        create_audit_log(self.request.user, "UPDATE", "Settings", f"Updated PSP approval flow: {flow.name}", self.request)

    def perform_destroy(self, instance):
        name = instance.name
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Settings", f"Deleted PSP approval flow: {name}", self.request)


class ProjectAttachmentViewSet(viewsets.ModelViewSet):
    queryset = ProjectAttachment.objects.all()
    serializer_class = ProjectAttachmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    # No module_name here on purpose: attaching a supporting document is meant to
    # be available to anyone who can see the project (per the "Attach File" button
    # being unconditional in the UI), not gated to system approvers the way
    # ProjectViewSet's own writes are (HasModuleAccess special-cases 'projects'
    # writes to require system_approvals, which would be too strict here). The
    # actual gap this closes is queryset scoping, not a module permission.

    def get_queryset(self):
        qs = scope_projects(ProjectAttachment.objects.all(), self.request, 'project__')
        if self.request.user.is_superuser:
            return qs
        return qs.filter(project__assigned_users__user=self.request.user)

    def perform_create(self, serializer):
        project = serializer.validated_data.get('project')
        if not self.request.user.is_superuser and project is not None:
            if not project.assigned_users.filter(user=self.request.user).exists():
                raise PermissionDenied("You can only attach files to a project you're assigned to.")
        attachment = serializer.save(uploaded_by=self.request.user)
        create_audit_log(
            self.request.user, 
            "UPLOAD", 
            "Project", 
            f"Uploaded file '{attachment.filename}' to project {attachment.project.code}", 
            self.request
        )

    def perform_destroy(self, instance):
        details = f"Deleted file '{instance.filename}' from project {instance.project.code}"
        create_audit_log(self.request.user, "DELETE", "Project", details, self.request)
        instance.delete()

class RiskCategoryViewSet(viewsets.ModelViewSet):
    # psp_only: the category is used by PSP projects and by no Utility project.
    queryset = RiskCategory.objects.prefetch_related('sub_risks').annotate(
        psp_only=Exists(RiskEntry.objects.filter(sub_risk__category=OuterRef('pk'), project__is_psp=True))
        & ~Exists(RiskEntry.objects.filter(sub_risk__category=OuterRef('pk'), project__is_psp=False))
    ).order_by('display_order')
    serializer_class = RiskCategorySerializer
    # Reads stay open (the taxonomy is meant to be globally readable -- every
    # project's risk form needs it), but writes used to have no gate at all: any
    # authenticated user could rename/delete a category shared by every project.
    # Same module_name + pattern as DepartmentViewSet/RoleViewSet, matching where
    # this taxonomy is actually managed (the system_settings-gated Master Data page).
    module_name = 'system_settings'

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated(), HasModuleAccess()]

class SubRiskViewSet(viewsets.ModelViewSet):
    queryset = SubRisk.objects.all().order_by('display_order')
    serializer_class = SubRiskSerializer
    module_name = 'system_settings'

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated(), HasModuleAccess()]

class RiskEntryViewSet(viewsets.ModelViewSet):
    serializer_class = RiskEntrySerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'risks'
    filterset_fields = ['project', 'sub_risk__category']

    def get_permissions(self):
        # Any signed-in user may escalate a risk they can see (get_queryset still
        # scopes which risks that is), even with a view-only risks role.
        if getattr(self, 'action', None) in ('escalate', 'escalate_preview'):
            return [permissions.IsAuthenticated()]
        return super().get_permissions()

    # Category, sub-risk and description are taxonomy: the risk sheet renders them
    # read-only when editing and tells the user they can only be changed from
    # Master Data. Enforce that here instead of trusting the form to honour it --
    # the sheet used to post the whole form back, so an untouched description rode
    # along with every score edit and turned it into a full-row change request.
    LOCKED_ON_UPDATE = ('description', 'category_id', 'sub_risk_name', 'sub_risk')

    def update(self, request, *args, **kwargs):
        if not wants_all_projects(request):
            data = request.data
            locked = [f for f in self.LOCKED_ON_UPDATE if f in data]
            if locked:
                data = data.copy()
                for field in locked:
                    data.pop(field, None)
                # Stripping everything would otherwise sail on and file a change
                # request with an empty payload -- a blank row in the approval
                # queue that an approver can't act on meaningfully.
                if not any(k for k in data if k != 'mitigation_timeline_reason'):
                    raise drf_serializers.ValidationError({
                        'description': 'Category, sub-risk and description can only be changed from Master Data.'
                    })
                request._full_data = data
        return super().update(request, *args, **kwargs)

    def get_serializer_class(self):
        """Use restricted serializer for department-level users on write operations."""
        access = get_effective_risk_access_level(self.request.user)
        if access in ('department', 'all_edit_own') and self.request.method in ('PATCH', 'PUT'):
            return DepartmentRiskEntrySerializer
        return RiskEntrySerializer

    @action(detail=True, methods=['post'])
    def acknowledge_justification(self, request, pk=None):
        risk = self.get_object()
        risk.is_justification_acknowledged = True
        risk.save()
        return Response({'status': 'justification acknowledged'})

    @action(detail=True, methods=['post'])
    def acknowledge(self, request, pk=None):
        """Owner confirms the current assessment still holds without editing it,
        resetting the aging clock -- same stamp an owner's own edit would leave."""
        risk = self.get_object()
        if not _maybe_ack_owner(risk, request.user):
            return Response(
                {'detail': "Only members of the risk's owning department or role can acknowledge it."},
                status=status.HTTP_403_FORBIDDEN
            )
        create_audit_log(
            request.user, "ACKNOWLEDGE", "Risk",
            f"Acknowledged current assessment for project {risk.project.code}: {risk.sub_risk.name}",
            request, risk_entry=risk,
        )
        return Response(self.get_serializer(self.get_object()).data)

    @action(detail=True, methods=['get'])
    def escalate_preview(self, request, pk=None):
        """Who a manual escalation would email by default, so the UI can show
        (and let an admin edit) the recipient list before actually sending."""
        risk = self.get_object()
        dept_head = risk.owner.head if risk.owner else None
        extra_recipients, cc_recipients = resolve_escalation_extra_recipients(risk.project)
        to_users = ([dept_head] if dept_head else []) + list(extra_recipients)
        to_users = list({u.id: u for u in to_users}.values())

        return Response({
            'to': UserSerializer(to_users, many=True).data,
            'cc': UserSerializer(cc_recipients, many=True).data,
        })

    @action(detail=True, methods=['post'])
    def escalate(self, request, pk=None):
        risk = self.get_object()
        user = request.user

        # An admin previewing/editing the recipient list sends explicit id lists;
        # otherwise fall back to the department head + configured escalation rules.
        override_to = request.data.get('recipients')
        override_cc = request.data.get('cc_recipients')
        if override_to is not None or override_cc is not None:
            dept_head = None
            extra_recipients = list(User.objects.filter(id__in=override_to or []))
            cc_recipients = list(User.objects.filter(id__in=override_cc or []))
        else:
            dept_head = risk.owner.head if risk.owner else None
            extra_recipients, cc_recipients = resolve_escalation_extra_recipients(risk.project)

        if not dept_head and not extra_recipients:
            return Response(
                {'detail': 'No escalation recipients configured. Set a department head or an escalation rule first.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        sent = notify_risk_escalation([risk], risk.project, dept_head, extra_recipients, cc_recipients, manual=True)
        if not sent:
            return Response({'detail': 'Failed to send escalation email.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        RiskEscalation.objects.create(
            risk_entry=risk,
            escalated_by=user,
            risk_score_at_escalation=risk.risk_score
        )
        create_audit_log(
            user, "ESCALATE", "Risk",
            f"Manually escalated risk for project {risk.project.code}: {risk.sub_risk.name}",
            request
        )
        return Response({'status': 'escalation email sent'})

    def _visible_pending(self):
        qs = RiskChangeRequest.objects.filter(status='PENDING')
        user = self.request.user
        hidden = Q() if user.is_superuser else not_yet_at_my_stage(user)
        return qs.exclude(hidden) if hidden else qs

    def get_queryset(self):
        # Subquery: latest snapshot justification & mitigation per (project, sub_risk)
        latest_snapshot_qs = RiskSnapshot.objects.filter(
            project=OuterRef('project'),
            sub_risk=OuterRef('sub_risk')
        ).order_by('-snapshot_date')

        qs = RiskEntry.objects.select_related(
            'owner', 'sub_risk__category'
        ).prefetch_related(
            'cross_function_departments',
            Prefetch(
                'change_requests',
                queryset=self._visible_pending(),
                to_attr='_pending_changes'
            )
        ).annotate(
            _prev_justification=Subquery(latest_snapshot_qs.values('justification')[:1]),
            _prev_mitigation=Subquery(latest_snapshot_qs.values('mitigation_action')[:1]),
        ).all()

        # Base queryset filters by user's department access
        # Ensure 'department' access users only see entries owned by their department
        access_level = get_effective_risk_access_level(self.request.user)
        if access_level in ('department', 'department_view'):
            # departments is the user profile departments
            depts = self.request.user.profile.departments.all()
            # Risk Analysts see every PSP risk regardless of department.
            analyst = is_risk_analyst(self.request.user)
            psp_all = Q(project__is_psp=True) if analyst else Q()
            if depts.exists() or analyst:
                # Unowned risks stay visible to every department until assigned.
                qs = qs.filter(
                    Q(owner__in=depts) | Q(cross_function_departments__in=depts)
                    | Q(owner__isnull=True, owner_role__isnull=True) | psp_all
                ).distinct()
            else:
                return qs.none()

        # Leadership defaults to portfolio-wide, but caps down to their assigned
        # projects once a department is attached (see ProjectViewSet.get_queryset
        # for why departmental association, not the project list, is the signal).
        if is_leadership(self.request.user) and leadership_assigned_department_ids(self.request.user) is not None:
            leadership_project_ids = leadership_assigned_project_ids(self.request.user)
            if leadership_project_ids is not None:
                qs = qs.filter(project_id__in=leadership_project_ids)

        qs = scope_projects(qs, self.request, 'project__')

        # Optional filtering by project
        project_id = self.request.query_params.get('project', None)
        if project_id is not None:
            qs = qs.filter(project_id=project_id)
        return qs

    @action(detail=False, methods=['get'])
    def master_list(self, request):
        qs = self.get_queryset().order_by('sub_risk__category__display_order', 'sub_risk__display_order', 'id')
        seen = set()
        master_risks = []
        for risk in qs:
            if risk.sub_risk_id not in seen:
                seen.add(risk.sub_risk_id)
                master_risks.append(risk)

        serializer = self.get_serializer(master_risks, many=True)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):        # Handle dynamic SubRisk creation if provided
        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)
        category_id = data.get('category_id')
        sub_risk_name = data.get('sub_risk_name')
        
        if category_id and sub_risk_name and not data.get('sub_risk'):
            sub_risk, _ = SubRisk.objects.get_or_create(
                category_id=category_id,
                name=sub_risk_name,
                defaults={'default_description': data.get('description', '')}
            )
            data['sub_risk'] = sub_risk.id

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_create(self, serializer):
        access_level = get_effective_risk_access_level(self.request.user)
        if access_level in ('department', 'all_edit_own') or is_project_approver_only(self.request.user):
            if access_level == 'all_edit_own':
                owner = serializer.validated_data.get('owner')
                owner_id = owner.id if owner else None
                analyst_psp = is_risk_analyst(self.request.user) and serializer.validated_data['project'].is_psp
                if not (analyst_psp or (owner_id and self.request.user.profile.departments.filter(id=owner_id).exists())):
                    raise PermissionDenied("You can only propose new risks for your own department.")
            payload = dict(serializer.validated_data)
            payload['project'] = payload['project'].id
            payload['sub_risk'] = payload['sub_risk'].id
            payload['owner'] = payload['owner'].id if payload.get('owner') else None
            payload['cross_function_departments'] = [dept.id for dept in payload.pop('cross_function_departments', [])]
            for key, value in list(payload.items()):
                if hasattr(value, 'isoformat'):
                    payload[key] = value.isoformat()
                elif hasattr(value, '__float__') and value.__class__.__name__ == 'Decimal':
                    payload[key] = str(value)
            project = Project.objects.get(pk=payload['project'])
            change = RiskChangeRequest.objects.create(
                project=project,
                request_type='CREATE',
                payload=payload,
                requested_by=self.request.user,
            )
            try:
                from risk.models import SubRisk
                sub_risk_name = ""
                if 'sub_risk' in payload:
                    try:
                        sub_risk_name = SubRisk.objects.get(pk=payload['sub_risk']).name
                    except:
                        pass
                create_audit_log(
                    self.request.user,
                    "REQUEST_CREATE",
                    "Risk",
                    f"Proposed new risk for project {project.code}: {sub_risk_name or payload.get('description', '')}",
                    self.request,
                    change_request=change,
                )
            except Exception as e:
                logger.error(f"Failed to log create risk request audit log: {e}")
            try:
                notify_new_risk_request(change)
            except Exception as e:
                logger.error(f"Failed to send new risk notification: {e}")
            return change
        with transaction.atomic():
            risk = serializer.save(updated_by=self.request.user)
            _maybe_ack_owner(risk, self.request.user)
            # A new risk is portfolio-wide by definition: it lands on every project
            # regardless of which sheet it was added from or who added it. Only
            # later *changes* to it stay scoped to the project they were made on.
            sync_result = sync_risk_across_projects(risk)
            create_audit_log(
                self.request.user,
                "CREATE",
                "Risk",
                f"Created risk in all projects from {risk.project.code}: {risk.sub_risk.name} (updated {sync_result['updated']} and created {sync_result['created']} mirror entries)",
                self.request,
                risk_entry=risk,
            )
            try:
                notify_risk_creation(risk)
            except Exception as e:
                logger.error(f"Failed to send risk creation notification: {e}")


    def perform_update(self, serializer):
        # A mitigation timeline is a commitment -- re-dating it (whether it goes
        # through the approval queue below or saves directly for an admin) needs
        # a reason on record, same as any other re-update to a promised date.
        if 'mitigation_timeline' in self.request.data:
            current = self.get_object()
            incoming = self.request.data.get('mitigation_timeline') or None
            current_val = current.mitigation_timeline.isoformat() if current.mitigation_timeline else None
            if incoming != current_val and not str(self.request.data.get('mitigation_timeline_reason') or '').strip():
                raise drf_serializers.ValidationError({
                    'mitigation_timeline_reason': 'A reason is required when changing the mitigation timeline.'
                })

        if is_project_approver_only(self.request.user):
            # Project approvers already have authority to approve change requests for
            # this project, so Likelihood/Impact/Weightage save immediately instead of
            # going through the pending change-request queue. Any other edited fields
            # in the same request still go through the queue like a regular proposal.
            risk = self.get_object()
            raw_data = dict(self.request.data)
            direct_fields = {k: raw_data.pop(k) for k in ('likelihood', 'impact', 'weightage') if k in raw_data}

            with transaction.atomic():
                if direct_fields:
                    direct_serializer = RiskEntrySerializer(risk, data=direct_fields, partial=True)
                    direct_serializer.is_valid(raise_exception=True)
                    risk = direct_serializer.save(updated_by=self.request.user)
                    _maybe_ack_owner(risk, self.request.user)
                    create_audit_log(
                        self.request.user,
                        "UPDATE",
                        "Risk",
                        f"Directly updated {', '.join(direct_fields.keys())} for project {risk.project.code}: {risk.sub_risk.name}",
                        self.request,
                        risk_entry=risk,
                    )

                if not raw_data:
                    return None

                change = RiskChangeRequest.objects.filter(
                    risk_entry=risk,
                    status='PENDING',
                    request_type='UPDATE'
                ).first()

                if change:
                    updated_payload = dict(change.payload or {})
                    for key, val in raw_data.items():
                        updated_payload[key] = val
                    change.payload = updated_payload
                    change.requested_by = self.request.user
                    change.created_at = timezone.now()
                    change.save()
                    create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Updated request payload for project {risk.project.code}: {risk.sub_risk.name}", self.request, risk_entry=risk, change_request=change)
                else:
                    old_data = {
                        'description': risk.description,
                        'likelihood': risk.likelihood,
                        'impact': risk.impact,
                        'weightage': str(risk.weightage),
                        'justification': risk.justification,
                        'existing_control': risk.existing_control,
                        'mitigation_action': risk.mitigation_action,
                        'financial_impact': str(risk.financial_impact) if risk.financial_impact is not None else None,
                        'other_impact': risk.other_impact,
                        'owner': risk.owner.name if risk.owner else 'None',
                        'owner_id': risk.owner_id,
                    }
                    change = RiskChangeRequest.objects.create(
                        project=risk.project,
                        risk_entry=risk,
                        request_type='UPDATE',
                        payload=raw_data,
                        old_payload=old_data,
                        requested_by=self.request.user,
                    )
                    create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Requested update for project {risk.project.code}: {risk.sub_risk.name}", self.request, risk_entry=risk, change_request=change)
                    try:
                        notify_field_change_request(change)
                    except Exception as e:
                        logger.error(f"Failed to send field change notification: {e}")
                return change

        if get_effective_risk_access_level(self.request.user) in ('department', 'all_edit_own'):
            risk = self.get_object()

            # Unowned risks are open to any department's proposals (still via change request).
            unowned = not risk.owner_id and not risk.owner_role_id
            analyst_psp = is_risk_analyst(self.request.user) and risk.project.is_psp  # analysts edit any PSP risk
            if not (unowned or analyst_psp or (risk.owner_id and self.request.user.profile.departments.filter(id=risk.owner_id).exists())):
                raise PermissionDenied("You can only edit risks owned by your own department. Cross-functional risks are view-only.")

            # Find an existing PENDING UPDATE request for this risk entry
            change = RiskChangeRequest.objects.filter(
                risk_entry=risk,
                status='PENDING',
                request_type='UPDATE'
            ).first()

            if change:
                # Merge the new request data into the existing payload
                updated_payload = dict(change.payload or {})
                for key, val in self.request.data.items():
                    updated_payload[key] = val
                change.payload = updated_payload
                change.requested_by = self.request.user
                change.created_at = timezone.now()
                change.save()
                create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Updated request payload for project {risk.project.code}: {risk.sub_risk.name}", self.request)
            else:
                old_data = {
                    'description': risk.description,
                    'likelihood': risk.likelihood,
                    'impact': risk.impact,
                    'weightage': str(risk.weightage),
                    'justification': risk.justification,
                    'existing_control': risk.existing_control,
                    'mitigation_action': risk.mitigation_action,
                    'financial_impact': str(risk.financial_impact) if risk.financial_impact is not None else None,
                    'other_impact': risk.other_impact,
                    'owner': risk.owner.name if risk.owner else 'None',
                    'owner_id': risk.owner_id,
                }
                change = RiskChangeRequest.objects.create(
                    project=risk.project,
                    risk_entry=risk,
                    request_type='UPDATE',
                    payload=self.request.data,
                    old_payload=old_data,
                    requested_by=self.request.user,
                )
                create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Requested update for project {risk.project.code}: {risk.sub_risk.name}", self.request, risk_entry=risk, change_request=change)
                try:
                    notify_field_change_request(change)
                except Exception as e:
                    logger.error(f"Failed to send field change notification: {e}")
            return change
        
        old_instance = self.get_object()
        old_data = {
            'description': old_instance.description,
            'likelihood': old_instance.likelihood,
            'impact': old_instance.impact,
            'weightage': old_instance.weightage,
            'justification': old_instance.justification,
            'existing_control': old_instance.existing_control,
            'mitigation_action': old_instance.mitigation_action,
            'financial_impact': old_instance.financial_impact,
            'other_impact': old_instance.other_impact,
            'owner': old_instance.owner.name if old_instance.owner else 'None',
        }

        timeline_reason = str(self.request.data.get('mitigation_timeline_reason') or '').strip()

        previous_sub_risk_id = serializer.instance.sub_risk_id if serializer.instance else None
        with transaction.atomic():
            risk = serializer.save(updated_by=self.request.user)
            _maybe_ack_owner(risk, self.request.user)
            if self.request.user.is_superuser and wants_all_projects(self.request):
                sync_result = sync_risk_across_projects(
                    risk,
                    previous_sub_risk_id=previous_sub_risk_id
                )
                create_audit_log(
                    self.request.user,
                    "UPDATE",
                    "Risk",
                    f"Updated risk across all projects from {risk.project.code}: {risk.sub_risk.name} (updated {sync_result['updated']} and created {sync_result['created']} mirror entries)",
                    self.request,
                    risk_entry=risk,
                    comment=timeline_reason,
                )
            else:
                create_audit_log(self.request.user, "UPDATE", "Risk", f"Updated risk for project {risk.project.code}: {risk.sub_risk.name}", self.request, risk_entry=risk, comment=timeline_reason)
            try:
                notify_risk_creation(risk)  # Send notification on update as well
            except Exception as e:
                logger.error(f"Failed to send risk update notification: {e}")
            
            new_data = {
                'description': risk.description,
                'likelihood': risk.likelihood,
                'impact': risk.impact,
                'weightage': risk.weightage,
                'justification': risk.justification,
                'existing_control': risk.existing_control,
                'mitigation_action': risk.mitigation_action,
                'financial_impact': risk.financial_impact,
                'other_impact': risk.other_impact,
                'owner': risk.owner.name if risk.owner else 'None',
            }

            changes = _diff_fields(old_data, new_data)

            try:
                from risk.email_utils import notify_risk_edit
                notify_risk_edit(risk, self.request.user, changes)
            except Exception as e:
                logger.error(f"Failed to send risk edit notification: {e}")

            # Auto-resolve pending change requests since the admin has directly updated the risk
            pending_crs = RiskChangeRequest.objects.filter(
                risk_entry=risk,
                status='PENDING',
                request_type='UPDATE'
            )
            if pending_crs.exists():
                pending_crs.update(
                    status='APPROVED',
                    reviewed_by=self.request.user,
                    reviewed_at=timezone.now(),
                    review_comment='Auto-approved: admin directly updated the risk entry.'
                )
        

    
    def perform_destroy(self, instance):
        details = f"Deleted risk for project {instance.project.code}: {instance.sub_risk.name}"
        if self.request.user.is_superuser and wants_all_projects(self.request):
            with transaction.atomic():
                sync_result = sync_risk_across_projects(instance, previous_sub_risk_id=instance.sub_risk_id, delete=True)
                create_audit_log(
                    self.request.user,
                    "DELETE",
                    "Risk",
                    f"Deleted risk across all projects from {instance.project.code}: {instance.sub_risk.name} (removed {sync_result['deleted']} entries)",
                    self.request
                )
        else:
            instance.delete()
            create_audit_log(self.request.user, "DELETE", "Risk", details, self.request)

class EscalationSettingViewSet(viewsets.ModelViewSet):
    queryset = EscalationSetting.objects.all()
    serializer_class = EscalationSettingSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'escalation_settings'

    def perform_create(self, serializer):
        instance = serializer.save()
        create_audit_log(self.request.user, "CREATE", "Escalation", f"Created escalation rule: {instance}", self.request)

    def perform_update(self, serializer):
        instance = serializer.save()
        create_audit_log(self.request.user, "UPDATE", "Escalation", f"Updated escalation rule: {instance}", self.request)

    def perform_destroy(self, instance):
        name = str(instance)
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Escalation", f"Deleted escalation rule: {name}", self.request)

class InAppNotificationViewSet(viewsets.ModelViewSet):
    serializer_class = InAppNotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Only run the expensive overdue scan once per day per user
        today = timezone.now().date()
        already_checked = InAppNotification.objects.filter(
            user=self.request.user,
            title='Assessment overdue',
            created_at__date=today,
        ).exists()
        if not already_checked:
            notify_overdue_assessments(self.request.user)

        breach_already_checked = InAppNotification.objects.filter(
            user=self.request.user,
            title='Mitigation timeline breached',
            created_at__date=today,
        ).exists()
        if not breach_already_checked:
            notify_mitigation_breaches(self.request.user)

        mine = InAppNotification.objects.select_related('project').filter(user=self.request.user)
        # Notifications tied to a project follow the portfolio switcher; general ones always show.
        in_scope = scope_projects(mine, self.request, 'project__').values('pk')
        return mine.filter(Q(project__isnull=True) | Q(pk__in=in_scope))

    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        notif.is_read = True
        notif.save()
        return Response({'status': 'read'})

    @action(detail=False, methods=['post'])
    def mark_group_read(self, request):
        group_key = request.data.get('group_key')
        if not group_key:
            return Response({'group_key': 'This field is required.'}, status=status.HTTP_400_BAD_REQUEST)
        count = self.get_queryset().filter(group_key=group_key).update(is_read=True)
        return Response({'status': 'read', 'count': count})

    @action(detail=False, methods=['post'])
    def mark_all_read(self, request):
        count = self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({'status': 'read', 'count': count})

    @action(detail=False, methods=['post'])
    def email_me_summary(self, request):
        """On-demand version of the scheduled daily/weekly digest: sends the
        requesting user their own summary of undone work right now."""
        from datetime import timedelta
        from .email_utils import send_daily_digest_for_user
        from .permissions import get_digest_role_type

        user = request.user
        if not user.email:
            return Response({'detail': 'Your account has no email address on file.'}, status=status.HTTP_400_BAD_REQUEST)

        role_type = get_digest_role_type(user)
        # Same week-long lookback as the weekly digest, so "email me my summary"
        # covers everything since the last weekly snapshot, not just today.
        since = timezone.now() - timedelta(days=7)
        sent = send_daily_digest_for_user(user, role_type, since=since, digest_kind='on_demand')
        if not sent:
            return Response({'sent': False, 'detail': "You're all caught up -- nothing pending to summarize."})
        return Response({'sent': True, 'detail': f'Summary emailed to {user.email}.'})

class RiskChangeRequestViewSet(viewsets.ModelViewSet):
    serializer_class = RiskChangeRequestSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'risk_approvals'
    # No legitimate direct-delete flow exists (approve/reject are how a request
    # gets resolved, both with a full audit trail); a bare DELETE previously
    # bypassed that entirely with no trace. PUT is dropped too -- only the
    # review UI's partial payload-edit (PATCH) is a real use case.
    http_method_names = ['get', 'head', 'options', 'post', 'patch']

    def perform_update(self, serializer):
        if serializer.instance.status != 'PENDING':
            raise drf_serializers.ValidationError('Only a pending request can be edited. Already-reviewed requests are final.')
        serializer.save()

    def get_queryset(self):
        qs = RiskChangeRequest.objects.select_related('project', 'risk_entry', 'requested_by', 'reviewed_by').all()
        project_id = self.request.query_params.get('project')
        status_param = self.request.query_params.get('status')
        if project_id:
            qs = qs.filter(project_id=project_id)
        if status_param:
            qs = qs.filter(status=status_param.upper())
        has_system_approvals = False
        try:
            has_system_approvals = bool(self.request.user.profile.role and self.request.user.profile.role.module_permissions.get('system_approvals'))
        except Exception:
            has_system_approvals = False

        user = self.request.user
        if not user.is_superuser:
            # PSP flow members see the requests of their flow's projects even when not
            # assigned to them directly; system approvers keep their portfolio-wide view.
            if not has_system_approvals:
                qs = qs.filter(Q(project__assigned_users__user=user) | Q(project__psp_flow__stages__approvers=user)).distinct()
            # A later-stage approver doesn't see a request until it has reached their stage.
            hidden = not_yet_at_my_stage(user)
            if hidden:
                qs = qs.exclude(hidden)
        return scope_projects(qs, self.request, 'project__')

    @staticmethod
    def _claim(change, **fields):
        # Compare-and-swap on (status, stage): when two approvers act on the same request at
        # once, exactly one UPDATE matches and the other gets a 409 instead of double-applying.
        return RiskChangeRequest.objects.filter(
            pk=change.pk, status='PENDING', current_level=change.current_level).update(**fields) == 1

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        change = self.get_object()
        if change.status != 'PENDING':
            return Response({'status': 'Already reviewed.'}, status=status.HTTP_400_BAD_REQUEST)

        route = psp_route(change)
        if route and not can_act_on(request.user, change, route):
            return Response({'error': f'This request is awaiting approval at "{stage_label(route, effective_level(route, change))}".'}, status=status.HTTP_403_FORBIDDEN)

        if change.request_type == 'CREATE' and not route and not is_admin_or_approver(request.user):
            return Response(
                {'error': 'New risk proposals require project or system approval.'},
                status=status.HTTP_403_FORBIDDEN
            )

        payload = dict(change.payload)
        # Allow overriding/editing payload fields (like likelihood, impact, weightage) in approval request
        if 'payload' in request.data:
            payload.update(request.data.get('payload'))
            change.payload = payload
            change.save()

        # PSP multi-stage flow: approving a non-final stage only passes the request on.
        nxt = next_level(route, change) if route else None
        if nxt:
            done = stage_label(route, effective_level(route, change))
            if not self._claim(change, current_level=nxt):
                return Response({'error': 'This request was just handled by another approver. Refresh to see its current state.'}, status=status.HTTP_409_CONFLICT)
            change.current_level = nxt
            change.last_stage_approved_by = request.user
            change.last_stage_approved_at = timezone.now()
            change.save()
            try:
                notify_psp_level(change, nxt)
            except Exception as e:
                logger.error(f"Failed to notify next-stage approvers: {e}")
            create_audit_log(request.user, "APPROVE", "Risk", f"Approved stage '{done}' of {change.request_type.lower()} request for {change.project.code}; awaiting '{stage_label(route, nxt)}'", request, change_request=change, comment=request.data.get('review_comment', ''))
            return Response(self.get_serializer(change).data)

        cross_departments = payload.pop('cross_function_departments', None)
        previous_sub_risk_id = None

        # Pre-validate any FK ids carried in the payload actually exist. `payload`
        # is a raw JSONField, not a real FK, so nothing enforces this at write
        # time -- and relying on the DB to raise at INSERT isn't reliable either
        # (SQLite can defer the constraint check past the point where our
        # try/except below would catch it, silently creating a corrupted
        # RiskEntry with a dangling reference). Check explicitly instead.
        for field_name, model in (('sub_risk', SubRisk), ('owner', Department), ('project', Project)):
            fk_val = payload.get(field_name)
            if fk_val not in ('', None) and not model.objects.filter(id=fk_val).exists():
                return Response(
                    {'error': f"The proposed {field_name.replace('_', ' ')} no longer exists. Consider rejecting this request instead."},
                    status=status.HTTP_400_BAD_REQUEST
                )

        try:
          with transaction.atomic():
            if not self._claim(change, status='APPROVED'):
                return Response({'error': 'This request was just handled by another approver. Refresh to see its current state.'}, status=status.HTTP_409_CONFLICT)
            if change.request_type == 'CREATE':
                # Normalize nullable numeric/FK values that may come through as empty strings.
                if payload.get('financial_impact', None) == '':
                    payload['financial_impact'] = None
                for fk_field in ('project', 'sub_risk', 'owner'):
                    if fk_field in payload:
                        fk_val = payload.pop(fk_field)
                        payload[f'{fk_field}_id'] = fk_val if fk_val not in ('', None) else None
                risk = RiskEntry.objects.create(updated_by=request.user, **payload)
            else:
                risk = change.risk_entry
                if risk is None:
                    # Defensive: risk_entry is CASCADE-deleted along with this request
                    # today, so this shouldn't be reachable in practice -- but guard
                    # it anyway rather than crash on risk.sub_risk_id below.
                    RiskChangeRequest.objects.filter(pk=change.pk).update(status='PENDING')  # undo the claim
                    return Response(
                        {'error': 'The risk this change request refers to no longer exists. Reject this request instead.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                previous_sub_risk_id = risk.sub_risk_id
                
                old_data = {
                    'description': risk.description,
                    'likelihood': risk.likelihood,
                    'impact': risk.impact,
                    'weightage': risk.weightage,
                    'justification': risk.justification,
                    'existing_control': risk.existing_control,
                    'mitigation_action': risk.mitigation_action,
                    'financial_impact': risk.financial_impact,
                    'other_impact': risk.other_impact,
                    'owner': risk.owner.name if risk.owner else 'None',
                }
                
                for field, value in payload.items():
                    if field == 'cross_function_departments':
                        continue
                    if field == 'financial_impact' and value == '':
                        value = None
                    if field in ('project', 'sub_risk', 'owner'):
                        setattr(risk, f'{field}_id', value if value not in ('', None) else None)
                        continue
                    setattr(risk, field, value)
                risk.updated_by = request.user
                risk.save()

                new_data = {
                    'description': risk.description,
                    'likelihood': risk.likelihood,
                    'impact': risk.impact,
                    'weightage': risk.weightage,
                    'justification': risk.justification,
                    'existing_control': risk.existing_control,
                    'mitigation_action': risk.mitigation_action,
                    'financial_impact': risk.financial_impact,
                    'other_impact': risk.other_impact,
                    'owner': risk.owner.name if risk.owner else 'None',
                }

                changes = _diff_fields(old_data, new_data)

            if change.requested_by:
                _maybe_ack_owner(risk, change.requested_by)

            if cross_departments is not None:
                normalized_depts = [d for d in cross_departments if d not in ('', None)]
                risk.cross_function_departments.set(normalized_depts)

            sync_result = None

            # Approving a new-risk proposal creates it everywhere, same as adding one
            # directly. Approving an update only touches its own project.
            if change.request_type == 'CREATE':
                sync_result = sync_risk_across_projects(
                    risk,
                    previous_sub_risk_id=previous_sub_risk_id
                )

            change.status = 'APPROVED'
            change.reviewed_by = request.user
            change.reviewed_at = timezone.now()
            change.review_comment = request.data.get('review_comment', '')
            if change.request_type == 'CREATE':
                change.risk_entry = risk
            change.save()

            # Notify requester (User) of approval
            try:
                notify_approval_to_requester(change)
            except Exception as e:
                logger.error(f"Failed to notify requester of approval: {e}")

            # If Super Admin approved a CREATE, also notify project Admins
            if change.request_type == 'CREATE':
                try:
                    notify_approval_to_admin(change)
                except Exception as e:
                    logger.error(f"Failed to notify admins of approval: {e}")
            elif change.request_type == 'UPDATE':
                try:
                    from risk.email_utils import notify_risk_edit
                    notify_risk_edit(risk, request.user, changes)
                except Exception as e:
                    logger.error(f"Failed to send risk edit notification: {e}")

            if sync_result:
                create_audit_log(
                    request.user,
                    "APPROVE",
                    "Risk",
                    f"Approved {change.request_type.lower()} request for {change.project.code} across all projects"
                    + (f" (updated {sync_result['updated']} and created {sync_result['created']} mirror entries)" if sync_result else ""),
                    request,
                    risk_entry=risk,
                    change_request=change,
                    comment=change.review_comment,
                )
            else:
                create_audit_log(request.user, "APPROVE", "Risk", f"Approved {change.request_type.lower()} request for {change.project.code}", request, risk_entry=risk, change_request=change, comment=change.review_comment)
        except (IntegrityError, TypeError, ValueError, ObjectDoesNotExist) as e:
            # e.g. the payload's project/sub_risk/owner id was deleted after this
            # request was filed, before it got approved. SQLite doesn't always
            # enforce the FK at INSERT time inside a savepoint (Postgres does), so
            # this can surface later as a *.DoesNotExist from a related lookup
            # (e.g. inside sync_risk_across_projects) rather than an IntegrityError
            # right at RiskEntry.objects.create() -- catch both shapes.
            logger.error(f"Failed to apply change request {change.id}: {e}")
            return Response(
                {'error': 'Could not apply this change -- one of the referenced records (project, sub-risk, or department) may have been deleted or is invalid. Consider rejecting this request instead.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        return Response(self.get_serializer(change).data)

    @action(detail=False, methods=['post'])
    def bulk_approve(self, request):
        # ponytail: reuses the single-item `approve` action per id rather than
        # duplicating its payload-validation/sync/notification/audit logic.
        ids = request.data.get('ids') or []
        if not isinstance(ids, list) or not ids:
            return Response({'error': 'Provide a non-empty list of ids to approve.'}, status=status.HTTP_400_BAD_REQUEST)

        results = []
        for cid in ids:
            self.kwargs['pk'] = str(cid)
            try:
                resp = self.approve(request, pk=cid)
                results.append({'id': cid, 'ok': resp.status_code == 200, 'detail': resp.data})
            except Exception as e:
                logger.error(f"Bulk approve failed for change request {cid}: {e}")
                results.append({'id': cid, 'ok': False, 'detail': {'error': str(e)}})

        approved = sum(1 for r in results if r['ok'])
        return Response({'approved': approved, 'failed': len(results) - approved, 'results': results})

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        change = self.get_object()
        if change.status != 'PENDING':
            return Response({'status': 'Already reviewed.'}, status=status.HTTP_400_BAD_REQUEST)
        route = psp_route(change)
        if route and not can_act_on(request.user, change, route):
            return Response({'error': f'This request is awaiting approval at "{stage_label(route, effective_level(route, change))}".'}, status=status.HTTP_403_FORBIDDEN)

        reason = request.data.get('review_comment', '').strip()
        if not reason:
            return Response({'error': 'A rejection reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if not self._claim(change, status='REJECTED'):
            return Response({'error': 'This request was just handled by another approver. Refresh to see its current state.'}, status=status.HTTP_409_CONFLICT)
        change.status = 'REJECTED'
        change.reviewed_by = request.user
        change.reviewed_at = timezone.now()
        change.review_comment = reason
        change.save()

        # Notify requester of rejection
        try:
            notify_rejection(change)
        except Exception as e:
            logger.error(f"Failed to notify requester of rejection: {e}")

        create_audit_log(request.user, "REJECT", "Risk", f"Rejected {change.request_type.lower()} request for {change.project.code}", request, change_request=change, comment=reason)
        return Response(self.get_serializer(change).data)

class UserViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

class UserProfileViewSet(viewsets.ModelViewSet):
    queryset = UserProfile.objects.all()
    serializer_class = UserProfileSerializer
    module_name = 'system_settings'

    def get_permissions(self):
        if self.action in ['me', 'change_password']:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAuthenticated(), HasModuleAccess()]

    def perform_destroy(self, instance):
        if instance.user == self.request.user:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("You cannot delete your own account.")
        user = instance.user
        user.delete()

    def perform_update(self, serializer):
        old_instance = self.get_object()
        old_data = {
            'email': old_instance.user.email,
            'first_name': old_instance.user.first_name,
            'last_name': old_instance.user.last_name,
            'departments': ", ".join(sorted([d.name for d in old_instance.departments.all()])) or 'None',
            'role': old_instance.role.name if old_instance.role else 'None',
            'assigned_projects': sorted([p.code for p in old_instance.assigned_projects.all()]),
            'designation': old_instance.designation,
            'phone': old_instance.phone,
            'is_active': old_instance.is_active,
        }

        instance = serializer.save()

        new_data = {
            'email': instance.user.email,
            'first_name': instance.user.first_name,
            'last_name': instance.user.last_name,
            'departments': ", ".join(sorted([d.name for d in instance.departments.all()])) or 'None',
            'role': instance.role.name if instance.role else 'None',
            'assigned_projects': sorted([p.code for p in instance.assigned_projects.all()]),
            'designation': instance.designation,
            'phone': instance.phone,
            'is_active': instance.is_active,
        }

        changes = _diff_fields(old_data, new_data)

        try:
            from risk.email_utils import notify_user_edit
            notify_user_edit(instance, self.request.user, changes)
        except Exception as e:
            logger.error(f"Failed to send user edit notification: {e}")

    @action(detail=False, methods=['get', 'patch'])
    def me(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if request.method == 'PATCH':
            serializer = self.get_serializer(profile, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            data = serializer.data
            data['risk_access'] = get_effective_risk_access_level(request.user)
            return Response(data)
        serializer = self.get_serializer(profile)
        data = serializer.data
        data['risk_access'] = get_effective_risk_access_level(request.user)
        return Response(data)

    @action(detail=False, methods=['post'], url_path='change-password')
    def change_password(self, request):
        user = request.user
        old_password = request.data.get('old_password')
        new_password = request.data.get('new_password')

        # old_password used to be optional, so an authenticated-but-unattended
        # session (or a stolen access-token cookie) could silently take over the
        # account by changing the password without ever proving it knew the
        # current one. Require it for every self-service change now.
        if not old_password:
            return Response({'error': 'Current password is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not user.check_password(old_password):
            return Response({'error': 'Incorrect old password'}, status=status.HTTP_400_BAD_REQUEST)
        if not new_password or len(new_password) < 8:
            return Response({'error': 'New password must be at least 8 characters.'}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save()
        return Response({'message': 'Password updated successfully'}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='send-welcome-email')
    def send_welcome_email(self, request, pk=None):
        profile = self.get_object()
        user = profile.user

        # Resending just issues a fresh signed setup/reset link -- same
        # mechanism as "forgot password" -- rather than resetting the account
        # to a new temp password.
        try:
            from risk.email_utils import notify_new_user
            sent = notify_new_user(user)
        except Exception as mail_err:
            sent = False
            logger.error(f"Failed to send welcome email to {user.username}: {mail_err}")

        if not sent:
            return Response(
                {'error': f"The welcome email could not be sent to {user.email or 'this user'}. Try again, or share portal access with them directly."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        create_audit_log(request.user, "SEND_WELCOME_EMAIL", "User", f"Manually triggered welcome email for user {user.username}", request)
        return Response({'message': f'Welcome email sent to {user.email or user.username}.'}, status=status.HTTP_200_OK)


class AzureLoginView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        # Handle the mock login bypass first
        if config('AZURE_CLIENT_ID', default='') in ('mock-client-id', 'your-azure-client-id') or config('MOCK_AZURE', default=False, cast=bool):
            # MOCK LOGIN: Bypass Microsoft and use a local user
            user = User.objects.filter(is_superuser=True).first()
            if not user:
                user = User.objects.create_superuser('admin', 'admin@example.com', 'Admin@123')
            
            refresh = RefreshToken.for_user(user)
            frontend_url = config('FRONTEND_URL', default='http://localhost:3000')
            redirect_url = f"{frontend_url}/login?access={str(refresh.access_token)}&refresh={str(refresh)}"
            from django.shortcuts import redirect
            response = redirect(redirect_url)
            _set_auth_cookies(response, request, str(refresh.access_token), str(refresh))
            return response

        code = request.query_params.get('code')
        if not code:
            # Redirect to Microsoft login
            auth_url = get_auth_url()
            return Response({"auth_url": auth_url})

        result = acquire_token_by_auth_code(code)
        if "error" in result:
            return Response({"error": result.get("error_description")}, status=status.HTTP_400_BAD_REQUEST)

        # Get user info from Microsoft Graph
        access_token = result.get("access_token")
        graph_response = requests.get(
            "https://graph.microsoft.com/v1.0/me",
            headers={"Authorization": f"Bearer {access_token}"}
        )
        
        if graph_response.status_code != 200:
            return Response({"error": "Failed to fetch user info from Microsoft"}, status=status.HTTP_400_BAD_REQUEST)

        user_data = graph_response.json()
        email = user_data.get("mail") or user_data.get("userPrincipalName")
        username = email.split('@')[0] if email else user_data.get("id")

        # Verify user exists in the system
        user = User.objects.filter(email__iexact=email).first()
        if not user and username:
            user = User.objects.filter(username__iexact=username).first()

        if not user:
            frontend_url = config('FRONTEND_URL', default='http://localhost:5173')
            from django.shortcuts import redirect
            import urllib.parse
            error_msg = urllib.parse.quote("User is not registered in this system. Please contact the administrator.")
            return redirect(f"{frontend_url}/login?error={error_msg}")

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        
        # In a real app, you'd redirect back to the frontend with the tokens
        # For now, let's assume the frontend is at / and we pass tokens in fragment or query
        frontend_url = config('FRONTEND_URL', default='http://localhost:5173')
        redirect_url = f"{frontend_url}/login?access={str(refresh.access_token)}&refresh={str(refresh)}"
        
        from django.shortcuts import redirect
        response = redirect(redirect_url)
        _set_auth_cookies(response, request, str(refresh.access_token), str(refresh))
        return response


    def post(self, request):
        code = request.data.get('code')
        if not code:
            return Response({"error": "No code provided"}, status=status.HTTP_400_BAD_REQUEST)

        if config('AZURE_CLIENT_ID', default='') == 'your-azure-client-id' or config('MOCK_AZURE', default=False, cast=bool):
            # MOCK LOGIN: Return a mock token response
            user = User.objects.filter(is_superuser=True).first()
            refresh = RefreshToken.for_user(user)
            response = Response({
                'refresh': str(refresh),
                'access': str(refresh.access_token),
                'user': {
                    'id': user.id,
                    'username': user.username,
                    'email': user.email,
                    'first_name': 'Mock',
                    'last_name': 'Admin',
                }
            })
            _set_auth_cookies(response, request, str(refresh.access_token), str(refresh))
            return response

        result = acquire_token_by_auth_code(code)
        
        if "error" in result:
            return Response({"error": result.get("error_description")}, status=status.HTTP_400_BAD_REQUEST)

        # Get user info from Microsoft Graph
        access_token = result.get("access_token")
        graph_response = requests.get(
            "https://graph.microsoft.com/v1.0/me",
            headers={"Authorization": f"Bearer {access_token}"}
        )
        
        if graph_response.status_code != 200:
            return Response({"error": "Failed to fetch user info from Microsoft"}, status=status.HTTP_400_BAD_REQUEST)

        user_data = graph_response.json()
        email = user_data.get("mail") or user_data.get("userPrincipalName")
        username = email.split('@')[0] if email else user_data.get("id")

        # Verify user exists in the system
        user = User.objects.filter(email__iexact=email).first()
        if not user and username:
            user = User.objects.filter(username__iexact=username).first()

        if not user:
            return Response({"error": "User is not registered in this system. Please contact the administrator."}, status=status.HTTP_401_UNAUTHORIZED)

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        
        response = Response({
            'refresh': str(refresh),
            'access': str(refresh.access_token),
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'first_name': user.first_name,
                'last_name': user.last_name,
            }
        })
        _set_auth_cookies(response, request, str(refresh.access_token), str(refresh))
        return response


from rest_framework.throttling import ScopedRateThrottle

class CheckUserView(views.APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'check_user'

    def post(self, request):
        identifier = request.data.get('identifier', '').strip()
        if not identifier:
            return Response({"error": "Identifier is required"}, status=status.HTTP_400_BAD_REQUEST)

        from django.db.models import Q
        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()

        if not user:
            # Deliberately uniform with the "user exists" response below (see
            # test_check_email_uniformity in test_vapt.py) -- an anti-enumeration
            # control, not the bug it looks like: this endpoint must never let a
            # caller distinguish a registered account from an unregistered one.
            return Response({"exists": True, "has_password": True}, status=status.HTTP_200_OK)

        return Response({
            "exists": True,
            "has_password": user.has_usable_password()
        }, status=status.HTTP_200_OK)

class LogoutView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        # Blacklist the refresh token so it can't be used to mint new access
        # tokens after logout -- requires rest_framework_simplejwt.token_blacklist
        # to be installed (added this session; previously BLACKLIST_AFTER_ROTATION
        # was a silent no-op). Note this doesn't revoke the *current* access token
        # itself (JWTs are stateless and still-valid until their own 1-day expiry
        # -- that's standard JWT behavior, not something this fixes), but it does
        # close the "refresh keeps the session alive after logout" gap.
        refresh_cookie = request.COOKIES.get('refresh_token')
        if refresh_cookie:
            try:
                RefreshToken(refresh_cookie).blacklist()
            except Exception as e:
                logger.warning(f"Logout: failed to blacklist refresh token: {e}")

        response = Response({"message": "Logged out successfully"}, status=status.HTTP_200_OK)
        response.delete_cookie('access_token')
        response.delete_cookie('refresh_token')
        return response



class DigiVerseCheckUserView(views.APIView):
    """Lightweight endpoint for the Digiverse hub to verify if a user exists in this app."""
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        username = (request.data.get('username') or '').strip().lower()

        if not email and not username:
            return Response({'exists': False})

        from django.db.models import Q
        user = None
        if email:
            user = User.objects.filter(email__iexact=email).first()
        if not user and username:
            user = User.objects.filter(
                Q(username__iexact=username) | Q(email__iexact=username)
            ).first()
            if not user:
                user = User.objects.filter(email__istartswith=username + '@').first()

        return Response({'exists': user is not None})

class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'dashboard'

    def list(self, request):
        user = request.user
        import re
        from collections import defaultdict

        def extract_capacity(text):
            if not text:
                return 0
            match = re.search(r'\d+', text)
            return int(match.group()) if match else 0

        min_score = request.query_params.get('min_score')
        min_score_val = None
        if min_score:
            try:
                min_score_val = float(min_score)
            except ValueError:
                pass

        # Pre-fetch all projects
        projects_qs = scope_projects(Project.objects.all(), request)
        if not user.is_superuser:
            projects_qs = projects_qs.filter(assigned_users__user=user)
        projects = list(projects_qs)

        # Pre-fetch all relevant risk entries in a single query (likelihood > 2)
        all_risks_qs = RiskEntry.objects.filter(likelihood__gt=2).select_related('project', 'sub_risk', 'sub_risk__category', 'owner')
        all_risks_qs = scope_projects(all_risks_qs, request, 'project__')
        if not user.is_superuser:
            all_risks_qs = all_risks_qs.filter(project__assigned_users__user=user)
        all_entries = list(all_risks_qs)

        # Group entries by project initially to calculate averages
        project_risks = defaultdict(list)
        for entry in all_entries:
            project_risks[entry.project_id].append(entry)

        # Portfolio Summary & Filter Projects by average score
        portfolio_summary = []
        filtered_project_ids = set()

        for p in projects:
            risks = project_risks[p.id]
            scores = [float(r.risk_score) for r in risks]
            avg_score = sum(scores) / len(scores) if scores else 0
            avg_score = min(5.0, avg_score)
            
            if min_score_val is not None and avg_score < min_score_val:
                continue

            filtered_project_ids.add(p.id)
            
            critical_count = sum(1 for r in risks if r.risk_score >= 3.5)
            high_count = sum(1 for r in risks if 2.8 <= r.risk_score < 3.5)
            med_count = sum(1 for r in risks if 2.0 <= r.risk_score < 2.8)
            low_count = sum(1 for r in risks if r.risk_score < 2.0)
            
            rating = 'Low'
            if avg_score >= 3.5: rating = 'Critical'
            elif avg_score >= 2.8: rating = 'High'
            elif avg_score >= 2.0: rating = 'Medium'

            # Project trend: aggregated from the same real-time per-risk `trend`
            # field shown on each risk's own card (majority vote), instead of an
            # independent month-over-month snapshot comparison -- that older
            # calculation could show "stable" here while individual risks on the
            # project's own page already say "Increasing", since it only moved
            # relative to last calendar month's snapshot, not each risk's own
            # last edit. This keeps the dashboard consistent with the risk sheet.
            up_count = sum(1 for r in risks if r.trend == 'up')
            down_count = sum(1 for r in risks if r.trend == 'down')
            if up_count > down_count:
                project_trend = 'up'
            elif down_count > up_count:
                project_trend = 'down'
            else:
                project_trend = 'stable'

            portfolio_summary.append({
                'id': p.id,
                'name': p.name,
                'code': p.code,
                'stage': p.stage,
                'technology': p.technology,
                'avg_score': round(float(avg_score), 1),
                'rating': rating,
                'trend': project_trend,
                'critical_count': critical_count,
                'high_count': high_count,
                'med_count': med_count,
                'low_count': low_count
            })

        # Group entries by project, category, department in-memory, filtered by project avg score
        category_risks = defaultdict(list)
        dept_risks = defaultdict(list)
        entry_map = {}
        filtered_entries = []

        for entry in all_entries:
            if entry.project_id not in filtered_project_ids:
                continue
            filtered_entries.append(entry)
            if entry.sub_risk and entry.sub_risk.category_id:
                category_risks[entry.sub_risk.category_id].append(entry)
            if entry.owner_id:
                dept_risks[entry.owner_id].append(entry)
            entry_map[(entry.project_id, entry.sub_risk_id)] = entry

        # Category Intensity
        categories = RiskCategory.objects.all()
        category_intensity = []
        highest_category = None
        for cat in categories:
            entries = category_risks[cat.id]
            if not entries:
                continue
            scores = [float(e.risk_score) for e in entries]
            avg_score = sum(scores) / len(scores) if scores else 0
            avg_score = min(5.0, avg_score)
            exposed_projects = len(set(e.project_id for e in entries if float(e.risk_score) > 3.2))

            if highest_category is None or avg_score > highest_category['avg_score']:
                highest_category = {'name': cat.name, 'avg_score': round(float(avg_score), 1)}

            intensity = 'Low'
            if avg_score >= 3.5: intensity = 'Critical'
            elif avg_score >= 2.8: intensity = 'High'
            elif avg_score >= 2.0: intensity = 'Medium'

            if intensity == 'Low':
                continue

            category_intensity.append({
                'name': cat.name,
                'avg_score': round(float(avg_score), 1),
                'exposed_projects': exposed_projects,
                'intensity': intensity
            })

        # Category x Stage exposure, e.g. "3 of 10 Under Construction projects have
        # a High+ risk in this category". Denominator is every visible project in
        # that stage (not the avg-score-filtered subset above); numerator counts
        # distinct projects with any risk_score >= 2.8 in that category, regardless
        # of the likelihood > 2 filter applied to the rest of this dashboard.
        stage_totals = defaultdict(int)
        for p in projects:
            stage_totals[p.stage] += 1

        exposed_by_cat_stage = defaultdict(set)  # (category_name, stage) -> {project_id}
        exposure_entries = RiskEntry.objects.filter(project__in=projects_qs).select_related('project', 'sub_risk__category')
        for r in exposure_entries:
            if not r.sub_risk or not r.sub_risk.category_id or float(r.risk_score) < 2.8:
                continue
            exposed_by_cat_stage[(r.sub_risk.category.name, r.project.stage)].add(r.project_id)

        category_stage_exposure = []
        for cat in categories:
            for stage, total in stage_totals.items():
                high_count = len(exposed_by_cat_stage.get((cat.name, stage), set()))
                if high_count == 0:
                    continue
                category_stage_exposure.append({
                    'category': cat.name,
                    'stage': stage,
                    'high_risk_projects': high_count,
                    'total_projects': total,
                    'pct': round((high_count / total) * 100, 1),
                })
        category_stage_exposure.sort(key=lambda x: x['pct'], reverse=True)

        # Department Stats
        depts = Department.objects.all()
        dept_stats = []
        for d in depts:
            entries = dept_risks[d.id]
            total = len(entries)
            if total == 0: continue
            
            missing_just = sum(1 for e in entries if not e.justification)
            missing_mit = sum(1 for e in entries if not e.mitigation_action)
            unack_just = sum(1 for e in entries if not e.is_justification_acknowledged)
            scores = [float(e.risk_score) for e in entries]
            avg_score = sum(scores) / len(scores) if scores else 0
            avg_score = min(5.0, avg_score)
            exposed_projects = len(set(e.project_id for e in entries if float(e.risk_score) > 3.2))
            
            dept_stats.append({
                'department': d.name,
                'total': total,
                'missing_justification': missing_just,
                'missing_mitigation': missing_mit,
                'unacknowledged_justification': unack_just,
                'avg_score': round(float(avg_score), 1),
                'exposed_projects': exposed_projects
            })

        # Department Historical Data
        snapshots = scope_projects(RiskSnapshot.objects.all(), request, 'project__')
        if not user.is_superuser:
            snapshots = snapshots.filter(project__assigned_users__user=user)

        historical_raw = {}
        for s in snapshots:
            entry = entry_map.get((s.project_id, s.sub_risk_id))
            if not entry:
                continue
            dept_name = entry.owner.name if entry.owner else "Unassigned"
            month = s.snapshot_date.strftime('%b %Y')

            if month not in historical_raw:
                historical_raw[month] = {}
            if dept_name not in historical_raw[month]:
                historical_raw[month][dept_name] = []
            historical_raw[month][dept_name].append(float(s.risk_score))

        department_historical = []
        months_sorted = sorted(historical_raw.keys(), key=lambda x: datetime.strptime(x, '%b %Y'))
        for m in months_sorted:
            point = {'month': m}
            for dept, scores in historical_raw[m].items():
                point[dept] = min(5.0, round(sum(scores) / len(scores), 2))
            department_historical.append(point)

        # Category Historical Data
        category_historical_raw = {}
        for s in snapshots:
            entry = entry_map.get((s.project_id, s.sub_risk_id))
            if not entry or not entry.sub_risk or not entry.sub_risk.category:
                continue
            cat_name = entry.sub_risk.category.name.replace(' Risk', '')
            month = s.snapshot_date.strftime('%b %Y')

            if month not in category_historical_raw:
                category_historical_raw[month] = {}
            if cat_name not in category_historical_raw[month]:
                category_historical_raw[month][cat_name] = []
            category_historical_raw[month][cat_name].append(float(s.risk_score))
            
        category_historical = []
        months_sorted_cats = sorted(category_historical_raw.keys(), key=lambda x: datetime.strptime(x, '%b %Y'))
        for m in months_sorted_cats:
            point = {'month': m}
            if m in category_historical_raw:
                for cat, scores in category_historical_raw[m].items():
                    point[cat] = min(5.0, round(sum(scores) / len(scores), 2))
            category_historical.append(point)

        # Risk Distribution
        critical_total = sum(p['critical_count'] for p in portfolio_summary)
        high_total = sum(p['high_count'] for p in portfolio_summary)
        med_total = sum(p['med_count'] for p in portfolio_summary)

        risk_distribution = [
            {'name': 'Critical', 'value': critical_total, 'color': '#ef4444'},
            {'name': 'High', 'value': high_total, 'color': '#f97316'},
            {'name': 'Medium', 'value': med_total, 'color': '#eab308'},
        ]

        # Project Stage Distribution
        from django.db.models import Count
        stage_counts = projects_qs.filter(id__in=filtered_project_ids).values('stage').annotate(count=Count('id'))
        project_stages = []
        stage_colors = {
            'Pipeline': '#3b82f6',
            'Under Construction': '#f97316',
            'Operational': '#10b981'
        }
        for item in stage_counts:
            name = item['stage'] or 'Unknown'
            project_stages.append({
                'name': name,
                'value': item['count'],
                'color': stage_colors.get(name, '#6366f1')
            })

        # Project Capacities
        project_capacities = []
        for p in projects:
            if p.id not in filtered_project_ids:
                continue
            cap = float(p.capacity_mw) if p.capacity_mw is not None else (extract_capacity(p.name) or extract_capacity(p.code))
            project_capacities.append({
                'name': p.code,
                'capacity': cap
            })
        project_capacities.sort(key=lambda x: x['capacity'], reverse=True)

        # All Risks for details modal
        all_risks = []
        for entry in filtered_entries:
            rating = 'Low'
            score = float(entry.risk_score)
            if score >= 3.5: rating = 'Critical'
            elif score >= 2.8: rating = 'High'
            elif score >= 2.0: rating = 'Medium'
            
            if rating == 'Low':
                continue

            all_risks.append({
                'id': entry.id,
                'project_id': entry.project.id,
                'project_name': entry.project.name,
                'project_code': entry.project.code,
                'category_name': entry.sub_risk.category.name if entry.sub_risk and entry.sub_risk.category else 'Uncategorized',
                'category_id': entry.sub_risk.category_id if entry.sub_risk else None,
                'risk_name': entry.sub_risk.name,
                'rating': rating,
                'score': round(score, 1),
                'department_name': entry.owner.name if entry.owner else 'Unassigned',
                'justification': entry.justification,
                'existing_control': entry.existing_control,
                'mitigation_action': entry.mitigation_action
            })

        # Top aging risks: unresolved for AGING_THRESHOLD_DAYS+ since the owner last acknowledged them
        AGING_THRESHOLD_DAYS = 30
        now_dt = timezone.now()
        aging_candidates = []
        for entry in filtered_entries:
            reference = entry.owner_last_acknowledged_at or entry.updated_at
            if not reference:
                continue
            aging_days = (now_dt - reference).days
            if aging_days >= AGING_THRESHOLD_DAYS:
                aging_candidates.append({
                    'risk_id': entry.id,
                    'project_id': entry.project_id,
                    'project_name': entry.project.name,
                    'project_code': entry.project.code,
                    'risk_name': entry.sub_risk.name,
                    'score': round(float(entry.risk_score), 1),
                    'aging_days': aging_days,
                })
        aging_candidates.sort(key=lambda r: r['aging_days'], reverse=True)
        top_aging_risks = aging_candidates[:10]

        # Top score-delta and highest-ever-score risks, both based on prior RiskSnapshot history
        history_snapshots = list(
            RiskSnapshot.objects.filter(project_id__in=filtered_project_ids)
            .order_by('project_id', 'sub_risk_id', '-snapshot_date')
        )
        latest_snapshot_by_risk = {}
        historical_max_by_risk = {}
        for snap in history_snapshots:
            key = (snap.project_id, snap.sub_risk_id)
            if key not in latest_snapshot_by_risk:
                latest_snapshot_by_risk[key] = snap
            historical_max_by_risk[key] = max(historical_max_by_risk.get(key, 0), float(snap.risk_score))

        delta_candidates = []
        highest_ever_candidates = []
        for entry in filtered_entries:
            key = (entry.project_id, entry.sub_risk_id)
            score = float(entry.risk_score)

            prior = latest_snapshot_by_risk.get(key)
            prior_score = round(float(prior.risk_score), 1) if prior else None
            prior_max = historical_max_by_risk.get(key)

            if prior:
                delta = round(score - float(prior.risk_score), 1)
                if delta != 0:
                    delta_candidates.append({
                        'risk_id': entry.id,
                        'project_id': entry.project_id,
                        'project_name': entry.project.name,
                        'project_code': entry.project.code,
                        'risk_name': entry.sub_risk.name,
                        'score': round(score, 1),
                        'previous_score': prior_score,
                        'delta': delta,
                    })

            # Only risks whose live score has just crossed above every prior snapshot's
            # score (a new all-time high), not every risk in the portfolio.
            if prior_max is None or score <= prior_max:
                continue
            highest_ever_candidates.append({
                'risk_id': entry.id,
                'project_id': entry.project_id,
                'project_name': entry.project.name,
                'project_code': entry.project.code,
                'risk_name': entry.sub_risk.name,
                'score': round(score, 1),
                'last_snapshot_score': prior_score,
                'last_snapshot_date': prior.snapshot_date.isoformat() if prior else None,
                'previous_high': round(prior_max, 1) if prior_max is not None else None,
                'delta_vs_last_snapshot': round(score - prior_score, 1) if prior_score is not None else None,
            })

        delta_candidates.sort(key=lambda r: abs(r['delta']), reverse=True)
        top_score_deltas = delta_candidates[:10]
        highest_ever_candidates.sort(key=lambda r: r['score'], reverse=True)
        top_highest_ever_risks = highest_ever_candidates[:10]

        # Portfolio Trend Data
        trend_snapshots = RiskSnapshot.objects.filter(project_id__in=filtered_project_ids)
        if not user.is_superuser:
            trend_snapshots = trend_snapshots.filter(project__assigned_users__user=user)

        monthly_counts = defaultdict(lambda: {'Critical': 0, 'High': 0, 'Medium': 0})
        for s in trend_snapshots:
            month_str = s.snapshot_date.strftime('%b %Y')
            score = float(s.risk_score)
            if score >= 3.5:
                monthly_counts[month_str]['Critical'] += 1
            elif score >= 2.8:
                monthly_counts[month_str]['High'] += 1
            elif score >= 2.0:
                monthly_counts[month_str]['Medium'] += 1

        portfolio_trend = []
        months_list = sorted(list(monthly_counts.keys()), key=lambda x: datetime.strptime(x, '%b %Y'))

        if len(months_list) < 2:
            # Fewer than 2 months of real snapshot history -- fabricate a synthetic
            # "last month" baseline so the chart isn't empty, but label it relative
            # to today rather than a hardcoded calendar date.
            c_curr = critical_total
            h_curr = high_total
            m_curr = med_total

            c_prev = max(0, c_curr - 2)
            h_prev = max(0, h_curr + 3)
            m_prev = max(0, m_curr - 1)

            today = timezone.now().date()
            prev_month_end = today.replace(day=1) - timedelta(days=1)

            portfolio_trend = [
                {
                    'month': prev_month_end.strftime('%b %Y'),
                    'Critical': c_prev,
                    'High': h_prev,
                    'Medium': m_prev,
                    'Critical_diff': 0,
                    'High_diff': 0,
                    'Medium_diff': 0,
                    'total_diff': 0
                },
                {
                    'month': today.strftime('%b %Y'),
                    'Critical': c_curr,
                    'High': h_curr,
                    'Medium': m_curr,
                    'Critical_diff': c_curr - c_prev,
                    'High_diff': h_curr - h_prev,
                    'Medium_diff': m_curr - m_prev,
                    'total_diff': (c_curr + h_curr + m_curr) - (c_prev + h_prev + m_prev)
                }
            ]
        else:
            prev = None
            for m in months_list:
                c = monthly_counts[m]['Critical']
                h = monthly_counts[m]['High']
                med = monthly_counts[m]['Medium']
                
                if prev is None:
                    c_diff = 0
                    h_diff = 0
                    m_diff = 0
                    tot_diff = 0
                else:
                    c_diff = c - prev['Critical']
                    h_diff = h - prev['High']
                    m_diff = med - prev['Medium']
                    tot_diff = (c + h + med) - (prev['Critical'] + prev['High'] + prev['Medium'])
                    
                point = {
                    'month': m,
                    'Critical': c,
                    'High': h,
                    'Medium': med,
                    'Critical_diff': c_diff,
                    'High_diff': h_diff,
                    'Medium_diff': m_diff,
                    'total_diff': tot_diff
                }
                portfolio_trend.append(point)
                prev = point

        from django.contrib.auth.models import User
        active_users_count = User.objects.filter(is_active=True).count()

        total_risks_qs = scope_projects(RiskEntry.objects.all(), request, 'project__')
        if not user.is_superuser:
            total_risks_qs = total_risks_qs.filter(project__assigned_users__user=user)
        total_risks_count = total_risks_qs.count()

        # Heatmap calculation
        all_db_risks = scope_projects(RiskEntry.objects.select_related('project', 'sub_risk'), request, 'project__')
        if not user.is_superuser:
            all_db_risks = all_db_risks.filter(project__assigned_users__user=user)
            
        heatmap = defaultdict(list)
        for r in all_db_risks:
            l = r.likelihood
            i = r.impact
            if l and i:
                heatmap[(l, i)].append(r)
                
        heatmap_data = []
        for l in range(1, 6):
            for i in range(1, 6):
                cell_risks = heatmap[(l, i)]
                count = len(cell_risks)
                avg_score = sum(float(r.risk_score) for r in cell_risks) / count if count > 0 else (l * i * 1.0) / 5
                avg_weight = sum(float(r.weightage) for r in cell_risks) / count if count > 0 else 1.0
                heatmap_data.append({
                    'likelihood': l,
                    'impact': i,
                    'count': count,
                    'avg_score': round(avg_score, 2),
                    'avg_weight': round(avg_weight, 2),
                    'risks': sorted([
                        {
                            'id': r.id,
                            'project_id': r.project_id,
                            'project_name': r.project.name,
                            'project_code': r.project.code,
                            'risk_name': r.sub_risk.name if r.sub_risk else 'Unnamed risk',
                            'score': round(float(r.risk_score), 1),
                        } for r in cell_risks
                    ], key=lambda x: x['score'], reverse=True),
                })

        highest_department = max(dept_stats, key=lambda d: d['avg_score']) if dept_stats else None
        total_financial_exposure = round(
            sum(float(e.financial_impact) for e in filtered_entries if e.financial_impact is not None), 2
        )

        return Response({
            'reporting_summary': {
                'highest_category': highest_category,
                'highest_department': {'name': highest_department['department'], 'avg_score': highest_department['avg_score']} if highest_department else None,
                'total_financial_exposure_cr': total_financial_exposure,
            },
            'portfolio_summary': portfolio_summary,
            'portfolio_trend': portfolio_trend,
            'category_intensity': category_intensity,
            'category_stage_exposure': category_stage_exposure,
            'category_historical': category_historical,
            'department_stats': dept_stats,
            'department_historical': department_historical,
            'risk_distribution': risk_distribution,
            'project_stages': project_stages,
            'project_capacities': project_capacities,
            'all_risks': all_risks,
            'active_users_count': active_users_count,
            'total_risks_count': total_risks_count,
            'heatmap_data': heatmap_data,
            'top_aging_risks': top_aging_risks,
            'top_score_deltas': top_score_deltas,
            'top_highest_ever_risks': top_highest_ever_risks,
        })

class EnterpriseRiskViewSet(viewsets.ModelViewSet):
    queryset = EnterpriseRisk.objects.all()
    serializer_class = EnterpriseRiskSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'enterprise_risk'

    # Score inputs (likelihood/impact/risk_score) are deliberately not bulk-editable:
    # the register stores risk_score separately, so changing them in bulk would desync it.
    BULK_EDIT_FIELDS = (
        'risk_owner', 'risk_category', 'is_sufficient',
    )

    @action(detail=False, methods=['post'])
    def bulk_update(self, request):
        ids = request.data.get('ids')
        changes = request.data.get('changes')
        if not isinstance(ids, list) or not ids or not isinstance(changes, dict):
            return Response({'detail': 'ids (list) and changes (object) are required.'}, status=status.HTTP_400_BAD_REQUEST)
        changes = {k: v for k, v in changes.items() if k in self.BULK_EDIT_FIELDS}
        if not changes:
            return Response({'detail': 'No editable fields supplied.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            risks = list(EnterpriseRisk.objects.filter(pk__in=ids))
            for risk in risks:
                serializer = self.get_serializer(risk, data=changes, partial=True)
                serializer.is_valid(raise_exception=True)
                serializer.save()  # per-row save so signals/realtime fire like a normal edit
        return Response({'updated': len(risks)})

    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser])
    def import_excel(self, request):
        excel_file = request.FILES.get('file')
        if not excel_file:
            return Response({'detail': 'Excel file is required.'}, status=status.HTTP_400_BAD_REQUEST)

        import openpyxl
        import tempfile
        import os
        from datetime import datetime

        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx') as tmp:
                for chunk in excel_file.chunks():
                    tmp.write(chunk)
                tmp_path = tmp.name
        except Exception as e:
            return Response({'detail': f'Failed to write uploaded file: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        try:
            wb = openpyxl.load_workbook(tmp_path, data_only=True)
            sheet = wb.active
            if "Enterprise Risk Register" in wb.sheetnames:
                sheet = wb["Enterprise Risk Register"]

            # Scan first 6 rows for header row containing key risk columns
            header_row = 3
            for r in range(1, 7):
                row_vals = [str(sheet.cell(row=r, column=c).value or '').lower() for c in range(1, sheet.max_column + 1)]
                if any('category' in v or 'description' in v or 'mitigation' in v or 'sub risks' in v or 'cause' in v for v in row_vals):
                    header_row = r
                    break
            
            # Dynamically map column indices to model fields
            col_map = {}
            for col_idx in range(1, sheet.max_column + 1):
                val = str(sheet.cell(row=header_row, column=col_idx).value or '').strip().lower()
                if not val:
                    continue
                if 's. no' in val or 's.no' in val or 'sno' in val:
                    col_map['s_no'] = col_idx
                elif 'code' in val:
                    col_map['risk_code'] = col_idx
                elif 'likelihood' in val:
                    col_map['likelihood'] = col_idx
                elif val == 'impact':
                    col_map['impact'] = col_idx
                elif 'sufficient' in val:
                    col_map['is_sufficient'] = col_idx
                elif 'title' in val or 'cause' in val:
                    col_map['risk_title'] = col_idx
                elif 'description' in val or 'desc' in val:
                    col_map['risk_description'] = col_idx
                elif 'sub-category' in val or 'sub category' in val or 'sub risks' in val or 'sub risk' in val:
                    col_map['risk_sub_category'] = col_idx
                elif 'category' in val:
                    col_map['risk_category'] = col_idx
                elif 'score' in val and 'target' not in val and 'justification' not in val:
                    col_map['risk_score'] = col_idx
                elif 'criticality' in val or 'rating' in val or 'score' in val:
                    if 'justification' in val:
                        col_map['remarks'] = col_idx
                    elif 'target' in val:
                        col_map['target_risk_rating'] = col_idx
                    else:
                        col_map['criticality'] = col_idx
                elif 'owner' in val:
                    col_map['risk_owner'] = col_idx
                elif 'impact area' in val:
                    col_map['impact_area'] = col_idx
                elif 'existing' in val or 'mitigation' in val:
                    if 'additional' in val or 'plan' in val or 'measure' in val:
                        col_map['mitigation_measures'] = col_idx
                    else:
                        col_map['existing_controls'] = col_idx
                elif 'timeline' in val:
                    col_map['timeline'] = col_idx
                elif 'status' in val:
                    col_map['action_plan_status'] = col_idx
                elif 'remarks' in val or 'comment' in val:
                    col_map['remarks'] = col_idx
                elif 'review date' in val:
                    if 'next' in val:
                        col_map['next_review_date'] = col_idx
                    else:
                        col_map['review_date'] = col_idx
                elif 'quarterly' in val:
                    col_map['quarterly_risk_rating'] = col_idx

            imported_count = 0
            rows_to_create = []
            
            # Start parsing from row after header row
            for row_idx in range(header_row + 1, sheet.max_row + 1):
                # Verify row has content
                has_content = False
                for col_idx in col_map.values():
                    if sheet.cell(row=row_idx, column=col_idx).value is not None:
                        has_content = True
                        break
                if not has_content:
                    continue

                def get_cell_val(field):
                    col_idx = col_map.get(field)
                    if col_idx is None:
                        return None
                    return sheet.cell(row=row_idx, column=col_idx).value

                def parse_date(val):
                    if not val:
                        return None
                    if isinstance(val, datetime):
                        return val.date()
                    try:
                        return datetime.strptime(str(val).strip(), '%Y-%m-%d %H:%M:%S').date()
                    except:
                        try:
                            return datetime.strptime(str(val).strip(), '%Y-%m-%d').date()
                        except:
                            try:
                                return datetime.strptime(str(val).strip(), '%d-%m-%Y').date()
                            except:
                                return None

                def parse_scale(val):
                    try:
                        return int(round(float(val))) if val is not None and str(val).strip() != '' else None
                    except (TypeError, ValueError):
                        return None

                s_no_val = get_cell_val('s_no')
                try:
                    s_no_float = float(s_no_val) if s_no_val is not None else None
                except:
                    s_no_float = None

                # Generate code or title if missing
                title_val = get_cell_val('risk_title')
                desc_val = get_cell_val('risk_description')
                
                # 'risk_score' is never actually populated in col_map -- no header
                # text pattern above maps to it, so a "calculate criticality from
                # score" branch here was dead code that always saw score=0 and
                # landed on the same outcome. Made that explicit instead.
                criticality_val = get_cell_val('criticality')
                if criticality_val is None:
                    criticality_val = 'Low'
                row_data = {
                    's_no': s_no_float or (row_idx - header_row),
                    'risk_code': str(get_cell_val('risk_code') or f"ER-{str(row_idx - header_row).zfill(2)}" if 'risk_code' in col_map else f"ER-{str(row_idx - header_row).zfill(2)}").strip(),
                    'risk_title': str(title_val or desc_val or 'Untitled Risk')[:255],
                    'risk_description': desc_val or title_val or '',
                    'risk_category': get_cell_val('risk_category'),
                    'risk_sub_category': get_cell_val('risk_sub_category'),
                    'likelihood': parse_scale(get_cell_val('likelihood')),
                    'impact': parse_scale(get_cell_val('impact')),
                    'is_sufficient': get_cell_val('is_sufficient'),
                    'criticality': criticality_val or 'Medium',
                    'risk_owner': get_cell_val('risk_owner'),
                    'impact_area': get_cell_val('impact_area'),
                    'existing_controls': get_cell_val('existing_controls'),
                    'mitigation_measures': get_cell_val('mitigation_measures'),
                    'timeline': get_cell_val('timeline'),
                    'target_risk_rating': get_cell_val('target_risk_rating'),
                    'action_plan_status': get_cell_val('action_plan_status'),
                    'remarks': get_cell_val('remarks'),
                    'review_date': parse_date(get_cell_val('review_date')),
                    'next_review_date': parse_date(get_cell_val('next_review_date')),
                    'quarterly_risk_rating': get_cell_val('quarterly_risk_rating'),
                }
                
                # Postgres enforces varchar limits (SQLite doesn't): clamp every
                # CharField to its max_length and stringify non-text cells so a
                # long cell or numeric value can't abort the whole import.
                for fname, fval in row_data.items():
                    mf = EnterpriseRisk._meta.get_field(fname)
                    max_len = getattr(mf, 'max_length', None)
                    if max_len and fval is not None:
                        row_data[fname] = str(fval).strip()[:max_len]

                risk = EnterpriseRisk(**row_data)
                risk.risk_score = EnterpriseRisk.compute_score(risk.likelihood, risk.impact)  # bulk_create skips save()
                rows_to_create.append(risk)

            if rows_to_create:
                with transaction.atomic():
                    EnterpriseRisk.objects.all().delete()
                    EnterpriseRisk.objects.bulk_create(rows_to_create)
                    broadcast('enterprise-risks')  # bulk_create skips model signals
                    imported_count = len(rows_to_create)

            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

            return Response({
                'status': 'success',
                'message': f'Successfully imported {imported_count} enterprise risks.',
            })

        except Exception as e:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            return Response({'detail': f'Error importing excel data: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)


class ForgotPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip()
        if not email:
            return Response({'detail': 'Email address is required.'}, status=status.HTTP_400_BAD_REQUEST)
            
        user = User.objects.filter(Q(email__iexact=email) | Q(username__iexact=email)).first()
        if user and user.email:
            token = default_token_generator.make_token(user)
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            frontend_url = settings.FRONTEND_URL.rstrip('/')
            reset_url = f"{frontend_url}/reset-password?uid={uid}&token={token}"
            
            subject = "Password Reset Request"
            message = (
                f"Hello {user.first_name or user.username},\n\n"
                f"You requested to reset your password.\n"
                f"Please click the link below to set a new password. Note that this link is valid for 30 minutes only:\n\n"
                f"{reset_url}\n\n"
                f"If you did not request this, please ignore this email.\n"
            )
            
            try:
                send_mail(
                    subject,
                    message,
                    settings.DEFAULT_FROM_EMAIL or 'noreply@hindujarenewables.com',
                    [user.email],
                    fail_silently=False,
                )
            except Exception as e:
                logger.error(f"Failed to send reset email to {email}: {e}")
                return Response({'detail': f'Failed to send reset email: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({'detail': 'If the email matches an active account, a reset link has been sent.'}, status=status.HTTP_200_OK)


def _resolve_reset_token(uidb64, token):
    """Shared by ValidateResetTokenView and ResetPasswordView. Returns
    (user, setup_token_or_None, ok). Checks the DB-backed PasswordSetupToken
    first (issued for brand-new users -- see notify_new_user), then falls
    back to Django's stateless default_token_generator (the "forgot
    password" flow)."""
    from .models import PasswordSetupToken

    try:
        uid = force_str(urlsafe_base64_decode(uidb64))
        user = User.objects.get(pk=uid)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None, None, False

    setup_token = PasswordSetupToken.objects.filter(user=user, token=token).first()
    if setup_token:
        return user, setup_token, setup_token.is_valid()

    return user, None, default_token_generator.check_token(user, token)


class ValidateResetTokenView(views.APIView):
    """Side-effect-free pre-check so an expired/used link can tell the user
    immediately instead of only failing after they fill in the form."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        uidb64 = request.query_params.get('uid')
        token = request.query_params.get('token')
        if not uidb64 or not token:
            return Response({'valid': False})
        _, _, ok = _resolve_reset_token(uidb64, token)
        return Response({'valid': ok})


class ResetPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        uidb64 = request.data.get('uid')
        token = request.data.get('token')
        new_password = request.data.get('new_password')

        if not uidb64 or not token or not new_password:
            return Response({'detail': 'uid, token, and new_password are required.'}, status=status.HTTP_400_BAD_REQUEST)

        if len(new_password) < 8:
            return Response({'detail': 'Password must be at least 8 characters.'}, status=status.HTTP_400_BAD_REQUEST)

        user, setup_token, ok = _resolve_reset_token(uidb64, token)
        if not user or not ok:
            return Response({'detail': 'Invalid or expired password reset link.'}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save()

        if setup_token:
            setup_token.used_at = timezone.now()
            setup_token.save(update_fields=['used_at'])

        return Response({'detail': 'Password has been reset successfully.'}, status=status.HTTP_200_OK)
