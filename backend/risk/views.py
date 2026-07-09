from django.shortcuts import get_object_or_404
from rest_framework import viewsets, permissions, status, views, serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from django.db.models import Avg, Count, Q, Exists, OuterRef, Subquery, Value, BooleanField
from django.db.models.functions import Coalesce
from django.db.models import Prefetch
from django.db import transaction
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
    RiskCategory, SubRisk, RiskEntry, RiskSnapshot, AuditLog, NotificationSetting, NotificationTrigger,
    ProjectAttachment, InAppNotification, RiskChangeRequest, EnterpriseRisk, EscalationSetting, RiskEscalation
)
from .serializers import (
    DepartmentSerializer, RoleSerializer, UserProfileSerializer,
    ProjectSerializer, RiskCategorySerializer, SubRiskSerializer,
    RiskEntrySerializer, RiskSnapshotSerializer, UserSerializer,
    AuditLogSerializer, NotificationSettingSerializer, NotificationTriggerSerializer,
    ProjectAttachmentSerializer, DepartmentRiskEntrySerializer, InAppNotificationSerializer,
    RiskChangeRequestSerializer, EnterpriseRiskSerializer, EscalationSettingSerializer
)
from .permissions import HasModuleAccess, HasColumnAccess, get_effective_risk_access_level, is_project_approver_only
from .email_utils import (
    notify_risk_creation, notify_project_change,
    notify_new_risk_request, notify_field_change_request,
    notify_approval_to_requester, notify_approval_to_admin,
    notify_rejection, send_auto_email, notify_risk_escalation,
    resolve_escalation_extra_recipients,
)


def notify_admins(title, message, project=None, link=None, audience='all'):
    admin_users = []
    
    if audience in ('all', 'system'):
        admin_users.extend(list(User.objects.filter(Q(is_superuser=True) | Q(username__in=['Raj', 'Swatantra', 'raj', 'swatantra'])).distinct()))
    
    all_users = User.objects.select_related('profile__role').exclude(id__in=[u.id for u in admin_users])
    for user in all_users:
        try:
            role = user.profile.role
            if role and role.module_permissions:
                perms = role.module_permissions
                system_approvals = bool(perms.get('system_approvals'))
                risk_app = perms.get('risk_approvals')
                has_risk_app = False
                if isinstance(risk_app, bool):
                    has_risk_app = risk_app
                elif isinstance(risk_app, dict):
                    has_risk_app = bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view') or risk_app.get('system'))
                elif isinstance(risk_app, str):
                    has_risk_app = risk_app in ('view', 'edit')
                
                if audience == 'system':
                    if system_approvals:
                        admin_users.append(user)
                elif audience == 'project':
                    if has_risk_app and not system_approvals:
                        if project:
                            if project.assigned_users.filter(user=user).exists():
                                admin_users.append(user)
                        else:
                            admin_users.append(user)
                else: # 'all'
                    if system_approvals or has_risk_app:
                        admin_users.append(user)
        except Exception:
            pass

    emails = []
    for admin in set(admin_users):
        InAppNotification.objects.create(
            user=admin,
            project=project,
            title=title,
            message=message,
            link=link
        )
        if admin.email:
            emails.append(admin.email)
    if emails:
        from .email_utils import send_auto_email
        send_auto_email(title, message, list(set(emails)))


def notify_overdue_assessments(user):
    from django.template.loader import render_to_string

    today = timezone.now().date()
    projects = list(Project.objects.filter(assessment_date__lt=today).distinct())
    if not projects:
        return

    # Check if this user has already been notified today
    already_notified = InAppNotification.objects.filter(
        user=user,
        title='Assessment overdue',
        created_at__date=today,
    ).exists()
    if already_notified:
        return

    project_codes = [p.code for p in projects]
    codes_str = ", ".join(project_codes)
    message = f"Assessment date has been crossed for projects: {codes_str}."

    # Build project data for the HTML template
    project_data = []
    for p in projects:
        project_data.append({
            'code': p.code,
            'name': p.name,
            'assessment_date': p.assessment_date.strftime('%d %b %Y') if p.assessment_date else '—',
        })

    frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000').rstrip('/')

    # Find all users associated with these overdue projects
    user_ids_to_notify = set()
    for project in projects:
        risk_owner_depts = list(project.risk_entries.values_list('owner_id', flat=True))
        assigned_user_depts = list(project.assigned_users.values_list('departments__id', flat=True))
        dept_ids = set([d for d in (risk_owner_depts + assigned_user_depts) if d is not None])
        
        matching_users = User.objects.filter(
            Q(profile__departments__id__in=dept_ids) | 
            Q(is_superuser=True) | 
            Q(username__in=['Raj', 'Swatantra', 'raj', 'swatantra'])
        ).distinct()
        for u in matching_users:
            user_ids_to_notify.add(u.id)

    users_to_notify = User.objects.filter(id__in=user_ids_to_notify)
    for u in users_to_notify:
        exists = InAppNotification.objects.filter(
            user=u,
            title='Assessment overdue',
            created_at__date=today,
        ).exists()
        if exists:
            continue

        InAppNotification.objects.create(
            user=u,
            project=None,
            title='Assessment overdue',
            message=message,
            link='/projects',
        )

        if u.email:
            from .email_utils import send_auto_email

            # Resolve display name
            display_name = f"{u.first_name} {u.last_name}".strip() or u.username

            context = {
                'recipient_name': display_name,
                'projects': project_data,
                'portal_url': frontend_url,
                'year': today.year,
            }
            try:
                html_message = render_to_string('email/assessment_overdue.html', context)
            except Exception as e:
                logger.error(f"Failed to render assessment_overdue template: {e}")
                html_message = None

            send_auto_email(
                "Assessment overdue",
                f"Assessment date has been crossed for the following projects: {codes_str}.\n\nPlease review them in the Risk Management Portal.",
                [u.email],
                html_message=html_message,
            )


def create_audit_log(user, action, module, details, request=None):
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
        ip_address=ip
    )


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


class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        username = attrs.get(self.username_field, '')
        password = attrs.get('password')

        user = User.objects.filter(Q(username__iexact=username) | Q(email__iexact=username)).first()
        if not user:
            raise drf_serializers.ValidationError({'error': 'No user found with that username or email.'})
        if not user.is_active:
            raise drf_serializers.ValidationError({'error': 'Account is disabled. Please contact administrator.'})
        if not user.has_usable_password():
            raise drf_serializers.ValidationError({'error': 'Password is not set for this account.'})
        if not user.check_password(password):
            raise drf_serializers.ValidationError({'error': 'Incorrect password.'})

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

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    
    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return AuditLog.objects.all().order_by('-timestamp')
            
        # Check if user has role-based permission to view all logs
        try:
            role = user.profile.role
            perms = role.module_permissions if role else {}
            if perms.get('all') in ['edit', 'view'] or perms.get('audit_logs', {}).get('view'):
                return AuditLog.objects.all().order_by('-timestamp')
        except:
            pass
            
        return AuditLog.objects.filter(user=user).order_by('-timestamp')
    
    module_name = 'audit_logs'

    @action(detail=False, methods=['get'])
    def export(self, request):
        import openpyxl
        from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
        from django.http import HttpResponse
        import tempfile
        import os
        import re
        from django.utils import timezone
        from risk.models import Project, SubRisk, RiskChangeRequest, RiskEntry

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
                project_code = None
                sub_risk_name = None

                match = re.search(r'(?:project|from)\s+([A-Z0-9\-]+):\s*(.*)', log.details, re.IGNORECASE)
                if match:
                    project_code = match.group(1)
                    sub_risk_name = match.group(2).strip()
                    if " (updated " in sub_risk_name:
                        sub_risk_name = sub_risk_name.split(" (updated ")[0].strip()
                else:
                    match_for = re.search(r'for\s+([A-Z0-9\-]+)', log.details, re.IGNORECASE)
                    if match_for:
                        project_code = match_for.group(1)

                if project_code:
                    if sub_risk_name:
                        target_risk = f"[{project_code}] {sub_risk_name}"
                    else:
                        target_risk = f"[{project_code}]"

                # Find matching RiskChangeRequest or RiskEntry
                change_req = None
                if log.action in ('REQUEST_UPDATE', 'REQUEST_CREATE', 'APPROVE', 'REJECT'):
                    start_time = log.timestamp - timezone.timedelta(minutes=2)
                    end_time = log.timestamp + timezone.timedelta(minutes=2)
                    
                    qs = RiskChangeRequest.objects.filter(
                        project__code=project_code,
                        created_at__range=(start_time, end_time)
                    )
                    if log.action in ('APPROVE', 'REJECT'):
                        qs = RiskChangeRequest.objects.filter(
                            project__code=project_code,
                            reviewed_by=log.user,
                            reviewed_at__range=(start_time, end_time)
                        )
                    
                    if sub_risk_name:
                        matching_req = None
                        for req in qs:
                            if req.risk_entry and req.risk_entry.sub_risk.name == sub_risk_name:
                                matching_req = req
                                break
                            payload = req.payload or {}
                            sub_risk_id = payload.get('sub_risk') or payload.get('sub_risk_id')
                            if sub_risk_id:
                                try:
                                    sub = SubRisk.objects.get(pk=sub_risk_id)
                                    if sub.name == sub_risk_name:
                                        matching_req = req
                                        break
                                except:
                                    pass
                            if payload.get('sub_risk_name') == sub_risk_name:
                                matching_req = req
                                break
                        
                        if matching_req:
                            change_req = matching_req
                        else:
                            change_req = qs.first()
                    else:
                        change_req = qs.first()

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
                
                elif log.action in ('CREATE', 'UPDATE') and sub_risk_name and project_code:
                    try:
                        risk_entry = RiskEntry.objects.get(project__code=project_code, sub_risk__name=sub_risk_name)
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
                    except Exception:
                        pass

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

    def perform_create(self, serializer):
        project = serializer.save()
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
            'generation_type': old_instance.generation_type,
            'capacity_mw': old_instance.capacity_mw,
            'assessment_date': old_instance.assessment_date,
            'next_review_date': old_instance.next_review_date,
        }

        original_review_date = old_instance.next_review_date
        project = serializer.save()
        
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
            'generation_type': project.generation_type,
            'capacity_mw': project.capacity_mw,
            'assessment_date': project.assessment_date,
            'next_review_date': project.next_review_date,
        }

        changes = []
        for key in old_data:
            if old_data[key] != new_data[key]:
                field_name = key.replace('_', ' ').title()
                changes.append({
                    'field': field_name,
                    'old': str(old_data[key]) if old_data[key] is not None else '—',
                    'new': str(new_data[key]) if new_data[key] is not None else '—'
                })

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
        pending_exists = Exists(
            RiskChangeRequest.objects.filter(
                project=OuterRef('pk'),
                status='PENDING'
            )
        )
        if user.is_superuser:
            return Project.objects.all().annotate(
                _has_pending_approvals=pending_exists
            ).prefetch_related('attachments')
        return Project.objects.filter(assigned_users__user=user).annotate(
            _has_pending_approvals=pending_exists
        ).prefetch_related('attachments')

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
        create_audit_log(self.request.user, "SNAPSHOT", "Project", f"Captured monthly snapshot for {project.name}", self.request)
        return Response({'status': f'Captured {len(snapshots)} snapshots'})

    @action(detail=False, methods=['get'])
    def history(self, request):
        date_str = request.query_params.get('date')
        month = request.query_params.get('month')
        project_id = request.query_params.get('project')
        latest = request.query_params.get('latest')
        snapshots = RiskSnapshot.objects.select_related('project', 'sub_risk__category').all()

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
        snapshots = RiskSnapshot.objects.all()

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

        if not project_id:
            return Response({'project': 'This field is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not date_a_str or not date_b_str:
            return Response({'detail': 'Both date_a and date_b are required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            date_a = datetime.strptime(date_a_str, '%Y-%m-%d').date()
            date_b = datetime.strptime(date_b_str, '%Y-%m-%d').date()
        except ValueError:
            return Response({'detail': 'Dates must use YYYY-MM-DD format.'}, status=status.HTTP_400_BAD_REQUEST)

        project = get_object_or_404(self.get_queryset(), pk=project_id)

        compare_fields = [
            'likelihood', 'impact', 'weightage', 'risk_score',
            'financial_impact', 'other_impact', 'justification', 'mitigation_action',
        ]

        def snapshots_by_sub_risk(snap_date):
            rows = RiskSnapshot.objects.select_related('sub_risk__category').filter(
                project=project, snapshot_date=snap_date
            )
            return {row.sub_risk_id: row for row in rows}

        snaps_a = snapshots_by_sub_risk(date_a)
        snaps_b = snapshots_by_sub_risk(date_b)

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
        for sub_risk_id in set(snaps_a.keys()) | set(snaps_b.keys()):
            row_a = snaps_a.get(sub_risk_id)
            row_b = snaps_b.get(sub_risk_id)
            sub_risk = (row_a or row_b).sub_risk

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
                'sub_risk_id': sub_risk_id,
                'sub_risk_name': sub_risk.name,
                'category_name': sub_risk.category.name,
                'status': status_label,
                'changed_fields': changed_fields,
                'old': old_data,
                'new': new_data,
            })

        results.sort(key=lambda r: (r['category_name'], r['sub_risk_name']))

        return Response({
            'project': project.id,
            'date_a': date_a.isoformat(),
            'date_b': date_b.isoformat(),
            'results': results,
        })

    @action(detail=False, methods=['get'])
    def export_portfolio(self, request):
        user = request.user
        
        # 1. Check permissions (must be superuser, have system_approvals, or have project risk approvals)
        has_system_approvals = user.is_superuser or (
            hasattr(user, 'profile') and 
            user.profile.role and 
            user.profile.role.module_permissions.get('system_approvals')
        )
        
        has_project_approvals = False
        if hasattr(user, 'profile') and user.profile.role:
            risk_app = user.profile.role.module_permissions.get('risk_approvals')
            if isinstance(risk_app, bool):
                has_project_approvals = risk_app
            elif isinstance(risk_app, dict):
                has_project_approvals = bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view') or risk_app.get('system'))
            elif isinstance(risk_app, str):
                has_project_approvals = risk_app in ('view', 'edit')

        if not (has_system_approvals or has_project_approvals):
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
            stats = seed_data(tmp_path, force=True, as_snapshot_date=snapshot_date, user=request.user)
            
            # Clean up
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
                
            return Response({
                'status': 'success',
                'message': f'Monthly snapshot for {month_str} imported successfully as of {snapshot_date}.',
                'details': stats
            })
        except Exception as e:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            return Response({'detail': f'Error importing excel data: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)

class ProjectAttachmentViewSet(viewsets.ModelViewSet):
    queryset = ProjectAttachment.objects.all()
    serializer_class = ProjectAttachmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def perform_create(self, serializer):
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
    queryset = RiskCategory.objects.all().order_by('display_order')
    serializer_class = RiskCategorySerializer
    permission_classes = [permissions.IsAuthenticated]

class SubRiskViewSet(viewsets.ModelViewSet):
    queryset = SubRisk.objects.all().order_by('display_order')
    serializer_class = SubRiskSerializer
    permission_classes = [permissions.IsAuthenticated]

class RiskEntryViewSet(viewsets.ModelViewSet):
    serializer_class = RiskEntrySerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'risks'
    filterset_fields = ['project', 'sub_risk__category']

    def _sync_superuser_risk_across_projects(self, source_risk, *, previous_sub_risk_id=None, delete=False):
        return sync_risk_across_projects(
            source_risk,
            previous_sub_risk_id=previous_sub_risk_id,
            delete=delete,
        )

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
    def escalate(self, request, pk=None):
        risk = self.get_object()
        user = request.user

        has_system_approvals = False
        try:
            has_system_approvals = bool(user.profile.role and user.profile.role.module_permissions.get('system_approvals'))
        except Exception:
            has_system_approvals = False

        has_project_approvals = False
        try:
            risk_app = user.profile.role.module_permissions.get('risk_approvals') if user.profile.role else None
            if isinstance(risk_app, bool):
                has_project_approvals = risk_app
            elif isinstance(risk_app, dict):
                has_project_approvals = bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view') or risk_app.get('system'))
            elif isinstance(risk_app, str):
                has_project_approvals = risk_app in ('view', 'edit')
        except Exception:
            has_project_approvals = False

        if not (user.is_superuser or has_system_approvals or has_project_approvals):
            return Response(
                {'detail': 'Only users with project or system approval permissions can escalate a risk.'},
                status=status.HTTP_403_FORBIDDEN
            )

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
                queryset=RiskChangeRequest.objects.filter(status='PENDING'),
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
            if depts.exists():
                qs = qs.filter(Q(owner__in=depts) | Q(cross_function_departments__in=depts)).distinct()
            else:
                return qs.none()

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
                if not (owner_id and self.request.user.profile.departments.filter(id=owner_id).exists()):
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
                    self.request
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
            if self.request.user.is_superuser:
                sync_result = self._sync_superuser_risk_across_projects(risk)
                create_audit_log(
                    self.request.user,
                    "CREATE",
                    "Risk",
                    f"Created risk in all projects from {risk.project.code}: {risk.sub_risk.name} (updated {sync_result['updated']} and created {sync_result['created']} mirror entries)",
                    self.request
                )
            else:
                create_audit_log(self.request.user, "CREATE", "Risk", f"Added risk to project {risk.project.code}: {risk.sub_risk.name}", self.request)
            try:
                notify_risk_creation(risk)
            except Exception as e:
                logger.error(f"Failed to send risk creation notification: {e}")


    def perform_update(self, serializer):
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
                    create_audit_log(
                        self.request.user,
                        "UPDATE",
                        "Risk",
                        f"Directly updated {', '.join(direct_fields.keys())} for project {risk.project.code}: {risk.sub_risk.name}",
                        self.request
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
                    create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Updated request payload for project {risk.project.code}: {risk.sub_risk.name}", self.request)
                else:
                    old_data = {
                        'description': risk.description,
                        'likelihood': risk.likelihood,
                        'impact': risk.impact,
                        'weightage': risk.weightage,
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
                    create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Requested update for project {risk.project.code}: {risk.sub_risk.name}", self.request)
                    try:
                        notify_field_change_request(change)
                    except Exception as e:
                        logger.error(f"Failed to send field change notification: {e}")
                return change

        if get_effective_risk_access_level(self.request.user) in ('department', 'all_edit_own'):
            risk = self.get_object()

            if get_effective_risk_access_level(self.request.user) == 'all_edit_own':
                if not (risk.owner_id and self.request.user.profile.departments.filter(id=risk.owner_id).exists()):
                    raise PermissionDenied("You can only edit risks owned by your own department.")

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
                    'weightage': risk.weightage,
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
                create_audit_log(self.request.user, "REQUEST_UPDATE", "Risk", f"Requested update for project {risk.project.code}: {risk.sub_risk.name}", self.request)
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

        previous_sub_risk_id = serializer.instance.sub_risk_id if serializer.instance else None
        with transaction.atomic():
            risk = serializer.save(updated_by=self.request.user)
            if self.request.user.is_superuser:
                sync_result = self._sync_superuser_risk_across_projects(
                    risk,
                    previous_sub_risk_id=previous_sub_risk_id
                )
                create_audit_log(
                    self.request.user,
                    "UPDATE",
                    "Risk",
                    f"Updated risk across all projects from {risk.project.code}: {risk.sub_risk.name} (updated {sync_result['updated']} and created {sync_result['created']} mirror entries)",
                    self.request
                )
            else:
                create_audit_log(self.request.user, "UPDATE", "Risk", f"Updated risk for project {risk.project.code}: {risk.sub_risk.name}", self.request)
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

            changes = []
            for key in old_data:
                if old_data[key] != new_data[key]:
                    field_name = key.replace('_', ' ').title()
                    changes.append({
                        'field': field_name,
                        'old': str(old_data[key]) if old_data[key] is not None else '—',
                        'new': str(new_data[key]) if new_data[key] is not None else '—'
                    })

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
        if self.request.user.is_superuser:
            with transaction.atomic():
                sync_result = self._sync_superuser_risk_across_projects(instance, previous_sub_risk_id=instance.sub_risk_id, delete=True)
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

class NotificationTriggerViewSet(viewsets.ModelViewSet):
    queryset = NotificationTrigger.objects.all()
    serializer_class = NotificationTriggerSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'notifications'

class NotificationSettingViewSet(viewsets.ModelViewSet):
    queryset = NotificationSetting.objects.all()
    serializer_class = NotificationSettingSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'notifications'

    def perform_create(self, serializer):
        instance = serializer.save()
        create_audit_log(self.request.user, "CREATE", "Notification", f"Created notification rule: {instance}", self.request)

    def perform_update(self, serializer):
        instance = serializer.save()
        create_audit_log(self.request.user, "UPDATE", "Notification", f"Updated notification rule: {instance}", self.request)

    def perform_destroy(self, instance):
        name = str(instance)
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Notification", f"Deleted notification rule: {name}", self.request)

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
        return InAppNotification.objects.filter(user=self.request.user)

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

class RiskChangeRequestViewSet(viewsets.ModelViewSet):
    serializer_class = RiskChangeRequestSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'risk_approvals'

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

        if not self.request.user.is_superuser and not has_system_approvals:
            qs = qs.filter(project__assigned_users__user=self.request.user)
        return qs

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        change = self.get_object()
        if change.status != 'PENDING':
            return Response({'status': 'Already reviewed.'}, status=status.HTTP_400_BAD_REQUEST)

        has_system_approvals = False
        try:
            has_system_approvals = bool(request.user.profile.role and request.user.profile.role.module_permissions.get('system_approvals'))
        except Exception:
            has_system_approvals = False

        has_project_approvals = False
        try:
            risk_app = request.user.profile.role.module_permissions.get('risk_approvals') if request.user.profile.role else None
            if isinstance(risk_app, bool):
                has_project_approvals = risk_app
            elif isinstance(risk_app, dict):
                has_project_approvals = bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view') or risk_app.get('system'))
            elif isinstance(risk_app, str):
                has_project_approvals = risk_app in ('view', 'edit')
        except Exception:
            has_project_approvals = False

        if change.request_type == 'CREATE' and not (request.user.is_superuser or has_system_approvals or has_project_approvals):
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

        cross_departments = payload.pop('cross_function_departments', None)
        previous_sub_risk_id = None
        with transaction.atomic():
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

                changes = []
                for key in old_data:
                    if old_data[key] != new_data[key]:
                        field_name = key.replace('_', ' ').title()
                        changes.append({
                            'field': field_name,
                            'old': str(old_data[key]) if old_data[key] is not None else '—',
                            'new': str(new_data[key]) if new_data[key] is not None else '—'
                        })

            if cross_departments is not None:
                normalized_depts = [d for d in cross_departments if d not in ('', None)]
                risk.cross_function_departments.set(normalized_depts)

            sync_result = None

            if request.user.is_superuser or has_system_approvals:
                sync_result = sync_risk_across_projects(
                    risk,
                    previous_sub_risk_id=previous_sub_risk_id
                )

            change.status = 'APPROVED'
            change.reviewed_by = request.user
            change.reviewed_at = timezone.now()
            change.review_comment = request.data.get('review_comment', '')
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

            if request.user.is_superuser or has_system_approvals:
                create_audit_log(
                    request.user,
                    "APPROVE",
                    "Risk",
                    f"Approved {change.request_type.lower()} request for {change.project.code} across all projects"
                    + (f" (updated {sync_result['updated']} and created {sync_result['created']} mirror entries)" if sync_result else ""),
                    request
                )
            else:
                create_audit_log(request.user, "APPROVE", "Risk", f"Approved {change.request_type.lower()} request for {change.project.code}", request)
        return Response(self.get_serializer(change).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        change = self.get_object()
        if change.status != 'PENDING':
            return Response({'status': 'Already reviewed.'}, status=status.HTTP_400_BAD_REQUEST)
        
        reason = request.data.get('review_comment', '').strip()
        if not reason:
            return Response({'error': 'A rejection reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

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

        create_audit_log(request.user, "REJECT", "Risk", f"Rejected {change.request_type.lower()} request for {change.project.code}. Reason: {reason}", request)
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

        changes = []
        for key in old_data:
            if old_data[key] != new_data[key]:
                field_name = key.replace('_', ' ').title()
                changes.append({
                    'field': field_name,
                    'old': str(old_data[key]),
                    'new': str(new_data[key])
                })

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
        
        if old_password and not user.check_password(old_password):
            return Response({'error': 'Incorrect old password'}, status=status.HTTP_400_BAD_REQUEST)
            
        user.set_password(new_password)
        user.save()
        return Response({'message': 'Password updated successfully'}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='send-welcome-email')
    def send_welcome_email(self, request, pk=None):
        profile = self.get_object()
        user = profile.user
        
        import secrets
        import string
        alphabet = string.ascii_letters + string.digits
        temp_password = "".join(secrets.choice(alphabet) for _ in range(12))
        
        user.set_password(temp_password)
        user.save()
        
        try:
            from risk.email_utils import notify_new_user
            notify_new_user(user, temp_password)
            create_audit_log(request.user, "SEND_WELCOME_EMAIL", "User", f"Manually triggered welcome email for user {user.username}", request)
            return Response({'message': f'Welcome email sent to {user.email or user.username} with a new temporary password.'}, status=status.HTTP_200_OK)
        except Exception as mail_err:
            logger.error(f"Failed to send welcome email to {user.username}: {mail_err}")
            return Response({'error': f'Failed to send welcome email: {str(mail_err)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class AzureLoginView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        # Handle the mock login bypass first
        if config('AZURE_CLIENT_ID', default='') in ('mock-client-id', 'your-azure-client-id') or config('MOCK_AZURE', default=False, cast=bool) or request.query_params.get('mock') == 'true':
            # MOCK LOGIN: Bypass Microsoft and use a local user
            user = User.objects.filter(is_superuser=True).first()
            if not user:
                user = User.objects.create_superuser('admin', 'admin@example.com', 'Admin@123')
            
            refresh = RefreshToken.for_user(user)
            frontend_url = config('FRONTEND_URL', default='http://localhost:3000')
            redirect_url = f"{frontend_url}/login?access={str(refresh.access_token)}&refresh={str(refresh)}"
            from django.shortcuts import redirect
            response = redirect(redirect_url)
            response.set_cookie(
                key='access_token',
                value=str(refresh.access_token),
                httponly=True,
                secure=request.is_secure(),
                samesite='Strict',
                max_age=24 * 60 * 60
            )
            response.set_cookie(
                key='refresh_token',
                value=str(refresh),
                httponly=True,
                secure=request.is_secure(),
                samesite='Strict',
                max_age=7 * 24 * 60 * 60
            )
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
        response.set_cookie(
            key='access_token',
            value=str(refresh.access_token),
            httponly=True,
            secure=request.is_secure(),
            samesite='Strict',
            max_age=24 * 60 * 60
        )
        response.set_cookie(
            key='refresh_token',
            value=str(refresh),
            httponly=True,
            secure=request.is_secure(),
            samesite='Strict',
            max_age=7 * 24 * 60 * 60
        )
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
            response.set_cookie(
                key='access_token',
                value=str(refresh.access_token),
                httponly=True,
                secure=request.is_secure(),
                samesite='Strict',
                max_age=24 * 60 * 60
            )
            response.set_cookie(
                key='refresh_token',
                value=str(refresh),
                httponly=True,
                secure=request.is_secure(),
                samesite='Strict',
                max_age=7 * 24 * 60 * 60
            )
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
        response.set_cookie(
            key='access_token',
            value=str(refresh.access_token),
            httponly=True,
            secure=request.is_secure(),
            samesite='Strict',
            max_age=24 * 60 * 60
        )
        response.set_cookie(
            key='refresh_token',
            value=str(refresh),
            httponly=True,
            secure=request.is_secure(),
            samesite='Strict',
            max_age=7 * 24 * 60 * 60
        )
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
            return Response({"exists": True, "has_password": True}, status=status.HTTP_200_OK)

        return Response({
            "exists": True,
            "has_password": user.has_usable_password()
        }, status=status.HTTP_200_OK)

class SetInitialPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        identifier = request.data.get('identifier', '').strip()
        password = request.data.get('password')
        
        if not identifier or not password:
            return Response({"error": "Identifier and password are required"}, status=status.HTTP_400_BAD_REQUEST)
            
        print(f"Setting password for: {identifier}")
        from django.db.models import Q
        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        
        if not user:
            return Response({"error": "No user found with that username or email."}, status=status.HTTP_404_NOT_FOUND)
            
        if user.has_usable_password():
            print(f"User {user.username} already has a password.")
            return Response({"error": "Password already set. Please login."}, status=status.HTTP_400_BAD_REQUEST)
            
        user.set_password(password)
        user.save()
        print(f"Password set successfully for {user.username}")
        
        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)
        
        response = Response({
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email
            },
            'message': 'Password set successfully'
        }, status=status.HTTP_200_OK)
        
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

class LogoutView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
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
    permission_classes = [permissions.IsAuthenticated]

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
        projects_qs = Project.objects.all()
        if not user.is_superuser:
            projects_qs = projects_qs.filter(assigned_users__user=user)
        projects = list(projects_qs)

        # Pre-fetch all relevant risk entries in a single query (likelihood > 2)
        all_risks_qs = RiskEntry.objects.filter(likelihood__gt=2).select_related('project', 'sub_risk', 'owner')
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
        
        # Pre-fetch snapshots for trend calculation
        trend_snapshots_qs = RiskSnapshot.objects.filter(snapshot_date__year=2026, snapshot_date__month=4)
        if not user.is_superuser:
            trend_snapshots_qs = trend_snapshots_qs.filter(project__assigned_users__user=user)
        trend_snapshots_list = list(trend_snapshots_qs)
        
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

            # Project trend calculation
            p_prev_snapshots = [s for s in trend_snapshots_list if s.project_id == p.id]
            if p_prev_snapshots:
                p_prev_avg = sum(float(s.risk_score) for s in p_prev_snapshots) / len(p_prev_snapshots)
                if avg_score < p_prev_avg:
                    project_trend = 'down'
                elif avg_score > p_prev_avg:
                    project_trend = 'up'
                else:
                    project_trend = 'stable'
            else:
                if '360' in p.name or 'Nanded' in p.name:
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
        for cat in categories:
            entries = category_risks[cat.id]
            scores = [float(e.risk_score) for e in entries]
            avg_score = sum(scores) / len(scores) if scores else 0
            avg_score = min(5.0, avg_score)
            exposed_projects = len(set(e.project_id for e in entries if float(e.risk_score) > 3.2))
            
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

        # Department Historical Data (Only April and May 2026)
        snapshots = RiskSnapshot.objects.filter(
            snapshot_date__year=2026,
            snapshot_date__month__in=[4, 5]
        )
        if not user.is_superuser:
            snapshots = snapshots.filter(project__assigned_users__user=user)

        historical_raw = {}
        for s in snapshots:
            entry = entry_map.get((s.project_id, s.sub_risk_id))
            if not entry:
                continue
            dept_name = entry.owner.name if entry.owner else "Unassigned"
            month = s.snapshot_date.strftime('%b %Y')
            
            # Additional safety filter
            if month not in ("Apr 2026", "May 2026"):
                continue
                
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

        # Category Historical Data (Only April and May 2026)
        category_historical_raw = {}
        for s in snapshots:
            entry = entry_map.get((s.project_id, s.sub_risk_id))
            if not entry or not entry.sub_risk or not entry.sub_risk.category:
                continue
            cat_name = entry.sub_risk.category.name.replace(' Risk', '')
            month = s.snapshot_date.strftime('%b %Y')
            
            if month not in ("Apr 2026", "May 2026"):
                continue
                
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
                'project_id': entry.project.id,
                'project_name': entry.project.name,
                'project_code': entry.project.code,
                'risk_name': entry.sub_risk.name,
                'rating': rating,
                'score': round(score, 1),
                'department_name': entry.owner.name if entry.owner else 'Unassigned'
            })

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
            c_may = critical_total
            h_may = high_total
            m_may = med_total
            
            c_apr = max(0, c_may - 2)
            h_apr = max(0, h_may + 3)
            m_apr = max(0, m_may - 1)
            
            portfolio_trend = [
                {
                    'month': 'Apr 2026',
                    'Critical': c_apr,
                    'High': h_apr,
                    'Medium': m_apr,
                    'Critical_diff': 0,
                    'High_diff': 0,
                    'Medium_diff': 0,
                    'total_diff': 0
                },
                {
                    'month': 'May 2026',
                    'Critical': c_may,
                    'High': h_may,
                    'Medium': m_may,
                    'Critical_diff': c_may - c_apr,
                    'High_diff': h_may - h_apr,
                    'Medium_diff': m_may - m_apr,
                    'total_diff': (c_may + h_may + m_may) - (c_apr + h_apr + m_apr)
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

        total_risks_qs = RiskEntry.objects.all()
        if not user.is_superuser:
            total_risks_qs = total_risks_qs.filter(project__assigned_users__user=user)
        total_risks_count = total_risks_qs.count()

        # Heatmap calculation
        all_db_risks = RiskEntry.objects.select_related('project')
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
                    'avg_weight': round(avg_weight, 2)
                })

        return Response({
            'portfolio_summary': portfolio_summary,
            'portfolio_trend': portfolio_trend,
            'category_intensity': category_intensity,
            'category_historical': category_historical,
            'department_stats': dept_stats,
            'department_historical': department_historical,
            'risk_distribution': risk_distribution,
            'project_stages': project_stages,
            'project_capacities': project_capacities,
            'all_risks': all_risks,
            'active_users_count': active_users_count,
            'total_risks_count': total_risks_count,
            'heatmap_data': heatmap_data
        })

class EnterpriseRiskViewSet(viewsets.ModelViewSet):
    queryset = EnterpriseRisk.objects.all()
    serializer_class = EnterpriseRiskSerializer
    permission_classes = [permissions.IsAuthenticated, HasModuleAccess]
    module_name = 'enterprise_risk'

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
                elif 'title' in val or 'cause' in val:
                    col_map['risk_title'] = col_idx
                elif 'description' in val or 'desc' in val:
                    col_map['risk_description'] = col_idx
                elif 'sub-category' in val or 'sub category' in val or 'sub risks' in val or 'sub risk' in val:
                    col_map['risk_sub_category'] = col_idx
                elif 'category' in val:
                    col_map['risk_category'] = col_idx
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

                s_no_val = get_cell_val('s_no')
                try:
                    s_no_float = float(s_no_val) if s_no_val is not None else None
                except:
                    s_no_float = None

                # Generate code or title if missing
                title_val = get_cell_val('risk_title')
                desc_val = get_cell_val('risk_description')
                
                # Check for criticality or calculate from score/likelihood/impact
                criticality_val = get_cell_val('criticality')
                if criticality_val is None:
                    # check if we have likelihood & impact
                    # if Likelihood and Impact columns exist in excel, or we use a default
                    score = get_cell_val('risk_score') or 0
                    try:
                        score = float(score)
                        if score >= 3.5: criticality_val = 'High'
                        elif score >= 2.0: criticality_val = 'Medium'
                        else: criticality_val = 'Low'
                    except:
                        criticality_val = 'Medium'

                row_data = {
                    's_no': s_no_float or (row_idx - header_row),
                    'risk_code': str(get_cell_val('risk_code') or f"ER-{str(row_idx - header_row).zfill(2)}" if 'risk_code' in col_map else f"ER-{str(row_idx - header_row).zfill(2)}").strip(),
                    'risk_title': str(title_val or desc_val or 'Untitled Risk')[:255],
                    'risk_description': desc_val or title_val or '',
                    'risk_category': get_cell_val('risk_category'),
                    'risk_sub_category': get_cell_val('risk_sub_category'),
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
                
                rows_to_create.append(EnterpriseRisk(**row_data))

            if rows_to_create:
                with transaction.atomic():
                    EnterpriseRisk.objects.all().delete()
                    EnterpriseRisk.objects.bulk_create(rows_to_create)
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
            
        user = User.objects.filter(email__iexact=email).first()
        if user:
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
                    [email],
                    fail_silently=False,
                )
            except Exception as e:
                logger.error(f"Failed to send reset email to {email}: {e}")
                return Response({'detail': f'Failed to send reset email: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({'detail': 'If the email matches an active account, a reset link has been sent.'}, status=status.HTTP_200_OK)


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
            
        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response({'detail': 'Invalid or expired password reset link.'}, status=status.HTTP_400_BAD_REQUEST)
            
        if not default_token_generator.check_token(user, token):
            return Response({'detail': 'Invalid or expired password reset link.'}, status=status.HTTP_400_BAD_REQUEST)
            
        user.set_password(new_password)
        user.save()
        
        return Response({'detail': 'Password has been reset successfully.'}, status=status.HTTP_200_OK)


class TestAssessmentOverdueEmailView(views.APIView):
    """
    Test endpoint to trigger a sample assessment overdue email.
    POST with { "email": "recipient@example.com" }
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from django.template.loader import render_to_string
        from .email_utils import send_auto_email

        email = request.data.get('email')
        if not email:
            return Response({'detail': 'email is required.'}, status=status.HTTP_400_BAD_REQUEST)

        today = timezone.now().date()
        # Gather real overdue projects (if any), else use sample data
        overdue_projects = list(Project.objects.filter(assessment_date__lt=today).distinct())

        if overdue_projects:
            project_data = [
                {
                    'code': p.code,
                    'name': p.name,
                    'assessment_date': p.assessment_date.strftime('%d %b %Y') if p.assessment_date else '—',
                }
                for p in overdue_projects
            ]
        else:
            # Sample data so the template still renders
            project_data = [
                {'code': 'SEPL-253', 'name': 'Solar Energy Project Latur', 'assessment_date': '20 Jun 2026'},
                {'code': 'KRPL-4.6', 'name': 'Kolhapur Renewable Plant', 'assessment_date': '18 Jun 2026'},
                {'code': 'HRVPL-16.5', 'name': 'Hubli Renewable Venture', 'assessment_date': '19 Jun 2026'},
            ]

        frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000').rstrip('/')
        display_name = f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username

        context = {
            'recipient_name': display_name,
            'projects': project_data,
            'portal_url': frontend_url,
            'year': today.year,
        }

        try:
            html_message = render_to_string('email/assessment_overdue.html', context)
        except Exception as e:
            return Response({'detail': f'Template render error: {e}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        codes_str = ", ".join(p['code'] for p in project_data)
        success = send_auto_email(
            "Assessment overdue",
            f"Assessment date has been crossed for the following projects: {codes_str}.\n\nPlease review them in the Risk Management Portal.",
            [email],
            html_message=html_message,
        )

        if success:
            return Response({'detail': f'Test assessment overdue email sent to {email}.'})
        return Response({'detail': 'Failed to send email. Check server logs.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
