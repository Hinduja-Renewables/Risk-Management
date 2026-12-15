"""
PRR Email Notification System.

Provides all email notification functions for the Portfolio Risk Register:
- Instant notifications (new risk, field change, approval, rejection)
- Digest emails (daily 6PM IST summary)
- Reminder emails (assessment date, pending actions, review confirmations)

Uses Django's built-in SMTP backend configured for Office365.
"""

from django.core.mail import send_mail
from django.conf import settings
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.html import strip_tags, escape
import logging

from .models import InAppNotification, RiskChangeRequest, Department

logger = logging.getLogger(__name__)


def content_unchanged_since_last_send(user, key, *fingerprint_parts):
    """Compare `fingerprint_parts` (e.g. sorted ids of whatever the email would
    list) against what was last actually sent for this (user, key). Returns True
    -- caller should skip sending -- if nothing has changed, even across many
    days, or if this (user, key) was already decided today; otherwise records
    today's fingerprint and returns False so the caller proceeds to send. Used
    to stop recurring emails (digest, reminders, overdue notices) from
    repeating an unchanged list every single day."""
    import hashlib
    from .models import EmailLog

    fingerprint = hashlib.sha256(repr(fingerprint_parts).encode()).hexdigest()
    today = timezone.now().date()

    # get_or_create on the (user, key, sent_date) unique constraint keeps this
    # race-safe across concurrent calls the same day, same as the old daily throttle.
    log, created = EmailLog.objects.get_or_create(
        user=user, key=key, sent_date=today,
        defaults={'content_hash': fingerprint},
    )
    if not created:
        return True

    last = EmailLog.objects.filter(user=user, key=key, sent_date__lt=today).order_by('-sent_date').first()
    return last is not None and last.content_hash == fingerprint


# ---------------------------------------------------------------------------
# Core send function
# ---------------------------------------------------------------------------

def send_auto_email(subject, message, recipient_list, html_message=None, cc_list=None):
    """
    Send an email using the configured SMTP backend (Office365).
    Attaches the company logo inline under Content-ID '<company_logo>' if HTML message is provided.
    """
    from django.core.mail import EmailMultiAlternatives
    from email.mime.image import MIMEImage
    from django.conf import settings
    import os

    try:
        if html_message:
            email_msg = EmailMultiAlternatives(
                subject=subject,
                body=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=recipient_list,
                cc=cc_list or None
            )
            email_msg.attach_alternative(html_message, "text/html")

            # Resolve company logo path:
            # 1. Look inside the backend/static/images directory (for production/packaged environment)
            # 2. Fall back to frontend directory (for local dev)
            logo_path = os.path.abspath(os.path.join(
                settings.BASE_DIR, 'static', 'images', 'company_logo_dark.png'
            ))
            if not os.path.exists(logo_path):
                logo_path = os.path.abspath(os.path.join(
                    settings.BASE_DIR, '..', 'frontend', 'src', 'utils', 'images', 'company_logo_dark.png'
                ))
            if os.path.exists(logo_path):
                with open(logo_path, 'rb') as f:
                    logo_data = f.read()
                mime_image = MIMEImage(logo_data)
                mime_image.add_header('Content-ID', '<company_logo>')
                mime_image.add_header('Content-Disposition', 'inline', filename='company_logo_dark.png')
                email_msg.attach(mime_image)

            email_msg.send(fail_silently=False)
        else:
            email_msg = EmailMultiAlternatives(
                subject=subject,
                body=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=recipient_list,
                cc=cc_list or None
            )
            email_msg.send(fail_silently=False)
        logger.info(f"Email sent successfully to {recipient_list}" + (f" (cc: {cc_list})" if cc_list else ""))
        return True
    except Exception as e:
        logger.error(f"Failed to send email to {recipient_list}: {str(e)}")
        return False


def _get_frontend_url():
    """Return the configured frontend URL for building email links."""
    return getattr(settings, 'FRONTEND_URL', 'http://localhost:3000').rstrip('/')


def _get_user_display_name(user):
    """Return a human-readable display name for a user."""
    if user.first_name or user.last_name:
        return f"{user.first_name} {user.last_name}".strip()
    return user.username


def _get_risk_name(change_request):
    """Extract risk name from a RiskChangeRequest."""
    if change_request.risk_entry and change_request.risk_entry.sub_risk:
        return change_request.risk_entry.sub_risk.name
    payload = change_request.payload or {}
    return payload.get('sub_risk_name') or 'New Risk'


def _create_in_app_and_email(user, title, message, project=None, link=None,
                              template_name=None, context=None, email=True):
    """
    Create an in-app notification AND send an HTML email to a single user.
    If template_name is provided, renders the HTML email from that template.
    Pass email=False for routine notifications that should stay in-app only
    (the user still sees them in the bell icon / daily digest, no inbox noise).
    """
    # In-app notification
    InAppNotification.objects.create(
        user=user,
        project=project,
        title=title,
        message=message,
        link=link or '',
    )

    # Email. Returns whether the email actually went out -- callers that need to
    # know (e.g. send-welcome-email, which must not report success when the
    # recipient never got their new credentials) can check this instead of
    # assuming it worked.
    if email and user.email:
        html_message = None
        if template_name and context:
            context.setdefault('year', timezone.now().year)
            try:
                html_message = render_to_string(template_name, context)
            except Exception as e:
                logger.error(f"Failed to render email template {template_name}: {e}")

        return send_auto_email(
            subject=title,
            message=message,
            recipient_list=[user.email],
            html_message=html_message,
        )
    return True  # nothing to send (email=False or no address on file) -- not a failure


# ---------------------------------------------------------------------------
# 1. New Risk Request → Super Admin
# ---------------------------------------------------------------------------

def notify_new_risk_request(change_request):
    """
    Triggered when a User or Admin creates a new risk (CREATE type change request).
    Notifies all Super Admins.
    """
    from .permissions import get_super_admins
    from .portfolio import psp_route

    if psp_route(change_request):
        return notify_psp_level(change_request, 1)

    project = change_request.project
    requester = change_request.requested_by
    payload = change_request.payload or {}
    risk_name = _get_risk_name(change_request)
    frontend_url = _get_frontend_url()
    action_url = f"{frontend_url}/projects/{project.id}/risks"

    title = f"New Risk Request: {project.code} — {risk_name}"
    message = (
        f"{_get_user_display_name(requester)} has submitted a new risk "
        f"'{risk_name}' for project '{project.name}' ({project.code}). "
        f"This request requires your approval."
    )

    # Resolve category name from payload
    category_name = payload.get('category_name', '')
    if not category_name:
        sub_risk_id = payload.get('sub_risk')
        if sub_risk_id:
            try:
                from .models import SubRisk
                sr = SubRisk.objects.select_related('category').get(pk=sub_risk_id)
                category_name = sr.category.name
            except Exception:
                pass

    context = {
        'requested_by': _get_user_display_name(requester),
        'project_name': project.name,
        'project_code': project.code,
        'category_name': category_name,
        'sub_risk_name': risk_name,
        'description': payload.get('description', ''),
        'likelihood': payload.get('likelihood'),
        'impact': payload.get('impact'),
        'action_url': action_url,
    }

    for admin in get_super_admins():
        if requester and admin.id == requester.id:
            continue  # don't notify approvers of their own submission
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            project=project,
            link=f"/projects/{project.id}/risks",
            template_name='email/risk_created_notification.html',
            context=context.copy(),
            email=False,  # routine notification: in-app + daily digest only, no per-change email
        )


def notify_psp_level(change_request, level):
    """Email + in-app notify the approvers of one stage of a PSP approval flow."""
    from .portfolio import psp_route, flow_users, stage_label

    route = psp_route(change_request)
    if not route:
        return
    project = change_request.project
    requester = change_request.requested_by
    payload = change_request.payload or {}
    risk_name = _get_risk_name(change_request)
    verb = 'a new risk' if change_request.request_type == 'CREATE' else 'changes to a risk'
    stage = f"approval at '{stage_label(route, level)}'"
    title = f"PSP approval needed ({stage_label(route, level)}): {project.code} — {risk_name}"
    message = (
        f"{_get_user_display_name(requester) if requester else 'A user'} has submitted {verb} "
        f"'{risk_name}' for project '{project.name}' ({project.code}). "
        f"It is awaiting your {stage}."
    )
    context = {
        'requested_by': _get_user_display_name(requester) if requester else '—',
        'project_name': project.name,
        'project_code': project.code,
        'category_name': payload.get('category_name', ''),
        'sub_risk_name': risk_name,
        'description': payload.get('description', ''),
        'likelihood': payload.get('likelihood'),
        'impact': payload.get('impact'),
        'action_url': f"{_get_frontend_url()}/projects/{project.id}/risks",
    }
    for approver in flow_users(route['flow'], level):
        if requester and approver.id == requester.id:
            continue
        context['recipient_name'] = _get_user_display_name(approver)
        _create_in_app_and_email(
            user=approver,
            title=title,
            message=message,
            project=project,
            link=f"/projects/{project.id}/risks",
            template_name='email/risk_created_notification.html',
            context=context.copy(),
            email=True,
        )


# ---------------------------------------------------------------------------
# 2. Field Change Request → Admin (project-level)
# ---------------------------------------------------------------------------

def notify_field_change_request(change_request):
    """
    Triggered when a User changes any field on a risk entry (UPDATE type).
    Notifies project-level Admins.
    """
    from .permissions import get_project_admins
    from .portfolio import psp_route

    if psp_route(change_request):
        return notify_psp_level(change_request, 1)

    project = change_request.project
    requester = change_request.requested_by
    risk_name = _get_risk_name(change_request)
    frontend_url = _get_frontend_url()
    action_url = f"{frontend_url}/projects/{project.id}/risks"
    payload = change_request.payload or {}

    title = f"Risk Change Request: {project.code} — {risk_name}"
    message = (
        f"{_get_user_display_name(requester)} has requested changes to "
        f"'{risk_name}' in project '{project.name}' ({project.code}). "
        f"Please review and approve or reject."
    )

    # Build field changes list for the template
    field_changes = []
    changed_field_names = []
    risk_entry = change_request.risk_entry
    for field_name, proposed_value in payload.items():
        if field_name in ('cross_function_departments',):
            continue
        current_value = ''
        if risk_entry:
            current_value = getattr(risk_entry, field_name, '')
        display_name = field_name.replace('_', ' ').title()
        # 'owner' is a Department FK: proposed_value is the raw id (as submitted),
        # current_value is already the Department instance (str()'s to its name)
        # -- resolve the id too so this doesn't show e.g. current "Operations",
        # proposed "2".
        if field_name == 'owner' and proposed_value not in ('', None):
            try:
                proposed_value = Department.objects.get(pk=proposed_value).name
            except (Department.DoesNotExist, ValueError, TypeError):
                pass
        field_changes.append({
            'field': display_name,
            'current': str(current_value) if current_value else '—',
            'proposed': str(proposed_value) if proposed_value else '—',
        })
        changed_field_names.append(display_name)

    context = {
        'requested_by': _get_user_display_name(requester),
        'project_name': project.name,
        'project_code': project.code,
        'sub_risk_name': risk_name,
        'changed_fields': ', '.join(changed_field_names),
        'field_changes': field_changes,
        'action_url': action_url,
    }

    admins = get_project_admins(project=project)
    if not admins.exists():
        # Fallback: notify all admins if no project-specific ones
        admins = get_project_admins()

    for admin in admins:
        if requester and admin.id == requester.id:
            continue  # don't notify approvers of their own submission
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            project=project,
            link=f"/projects/{project.id}/risks",
            template_name='email/change_requested_notification.html',
            context=context.copy(),
            email=False,  # routine notification: in-app + daily digest only, no per-change email
        )


# ---------------------------------------------------------------------------
# 3. Approval Notifications
# ---------------------------------------------------------------------------

def notify_approval_to_requester(change_request):
    """
    Notify the original requester (User) that their request was approved.
    (In-app notification only; consolidated into 6PM IST daily digest email)
    """
    project = change_request.project
    requester = change_request.requested_by
    reviewer = change_request.reviewed_by
    risk_name = _get_risk_name(change_request)
    frontend_url = _get_frontend_url()
    risk_link = f"/projects/{project.id}/risks" + (f"?highlight={change_request.risk_entry_id}" if change_request.risk_entry_id else "")
    action_url = f"{frontend_url}{risk_link}"

    title = f"Request Approved: {risk_name} — {project.code}"
    message = (
        f"Your {change_request.request_type.lower()} request for '{risk_name}' "
        f"in project '{project.name}' ({project.code}) has been approved"
        f"{' by ' + _get_user_display_name(reviewer) if reviewer else ''}."
    )
    if change_request.review_comment:
        message += f" Comment: {change_request.review_comment}"

    context = {
        'recipient_name': _get_user_display_name(requester),
        'request_type': change_request.request_type,
        'reviewed_by': _get_user_display_name(reviewer) if reviewer else 'System',
        'reviewed_at': change_request.reviewed_at.strftime('%d %b %Y, %I:%M %p') if change_request.reviewed_at else '',
        'project_name': project.name,
        'project_code': project.code,
        'sub_risk_name': risk_name,
        'review_comment': change_request.review_comment,
        'action_url': action_url,
    }

    _create_in_app_and_email(
        user=requester,
        title=title,
        message=message,
        project=project,
        link=risk_link,
        template_name='email/approval_notification.html',
        context=context,
        email=False,  # consolidated into 6:00 PM IST daily digest
    )


def notify_approval_to_admin(change_request):
    """
    When Super Admin approves a new risk (CREATE), notify project-level Admins.
    (In-app notification only; consolidated into 6PM IST daily digest email)
    """
    from .permissions import get_project_admins

    project = change_request.project
    reviewer = change_request.reviewed_by
    risk_name = _get_risk_name(change_request)
    frontend_url = _get_frontend_url()
    action_url = f"{frontend_url}/projects/{project.id}/risks"

    title = f"New Risk Approved: {risk_name} — {project.code}"
    message = (
        f"A new risk '{risk_name}' in project '{project.name}' ({project.code}) "
        f"has been approved by {_get_user_display_name(reviewer) if reviewer else 'Super Admin'}."
    )

    context = {
        'request_type': change_request.request_type,
        'reviewed_by': _get_user_display_name(reviewer) if reviewer else 'Super Admin',
        'reviewed_at': change_request.reviewed_at.strftime('%d %b %Y, %I:%M %p') if change_request.reviewed_at else '',
        'project_name': project.name,
        'project_code': project.code,
        'sub_risk_name': risk_name,
        'review_comment': change_request.review_comment,
        'action_url': action_url,
    }

    admins = get_project_admins(project=project)
    if not admins.exists():
        admins = get_project_admins()

    for admin in admins:
        if reviewer and admin.id == reviewer.id:
            continue  # don't notify approvers of their own approval
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            project=project,
            link=f"/projects/{project.id}/risks",
            template_name='email/approval_notification.html',
            context=context.copy(),
            email=False,  # consolidated into 6:00 PM IST daily digest
        )


# ---------------------------------------------------------------------------
# 4. Rejection Notification → Requester
# ---------------------------------------------------------------------------

def notify_rejection(change_request):
    """
    Notify the original requester that their request was rejected.
    (In-app notification only; consolidated into 6PM IST daily digest email)
    """
    project = change_request.project
    requester = change_request.requested_by
    reviewer = change_request.reviewed_by
    risk_name = _get_risk_name(change_request)
    frontend_url = _get_frontend_url()
    risk_link = f"/projects/{project.id}/risks" + (f"?highlight={change_request.risk_entry_id}" if change_request.risk_entry_id else "")
    action_url = f"{frontend_url}{risk_link}"

    title = f"Request Rejected: {risk_name} — {project.code}"
    message = (
        f"Your {change_request.request_type.lower()} request for '{risk_name}' "
        f"in project '{project.name}' ({project.code}) has been rejected"
        f"{' by ' + _get_user_display_name(reviewer) if reviewer else ''}."
    )
    if change_request.review_comment:
        message += f" Reason: {change_request.review_comment}"

    context = {
        'recipient_name': _get_user_display_name(requester),
        'request_type': change_request.request_type,
        'reviewed_by': _get_user_display_name(reviewer) if reviewer else 'System',
        'reviewed_at': change_request.reviewed_at.strftime('%d %b %Y, %I:%M %p') if change_request.reviewed_at else '',
        'project_name': project.name,
        'project_code': project.code,
        'sub_risk_name': risk_name,
        'review_comment': change_request.review_comment,
        'action_url': action_url,
    }

    _create_in_app_and_email(
        user=requester,
        title=title,
        message=message,
        project=project,
        link=risk_link,
        template_name='email/rejection_notification.html',
        context=context,
        email=False,  # consolidated into 6:00 PM IST daily digest
    )


# ---------------------------------------------------------------------------
# 5. Daily Digest (called by management command at 6:00 PM IST Mon-Fri)
# ---------------------------------------------------------------------------

from .portfolio import not_yet_at_my_stage


def send_daily_digest_for_user(user, role_type, since=None, digest_kind='daily'):
    """
    Build and send the detailed tabular digest email for a specific user.
    Scheduled at 6:00 PM IST Monday-Friday (daily) and Thursday 2:00 PM IST
    (weekly, covering the full week since the last digest).

    role_type: 'super_admin', 'admin', or 'user'
    since: lower bound for "recent" activity (approved/rejected/direct log).
        Defaults to the start of today (daily digest behavior). The weekly
        digest passes `since=now - 7 days` so it isn't limited to just today.
    digest_kind: distinguishes the throttle fingerprint ('daily' / 'weekly' /
        'on_demand') so a weekly send doesn't suppress that day's daily send
        (and vice versa) under the same (user, key, date) dedup.
    """
    now = timezone.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    since = since or today_start
    is_today_only = since >= today_start
    period_label = 'Today' if is_today_only else f"Since {since.strftime('%d %b %Y')}"
    frontend_url = _get_frontend_url()

    # Base querysets
    all_pending = RiskChangeRequest.objects.filter(status='PENDING').select_related(
        'project', 'risk_entry__sub_risk__category', 'requested_by', 'reviewed_by'
    ).order_by('-created_at')

    recently_approved = RiskChangeRequest.objects.filter(
        status='APPROVED',
        reviewed_at__gte=since,
    ).select_related('project', 'risk_entry__sub_risk__category', 'requested_by', 'reviewed_by').order_by('-reviewed_at')

    recently_rejected = RiskChangeRequest.objects.filter(
        status='REJECTED',
        reviewed_at__gte=since,
    ).select_related('project', 'risk_entry__sub_risk__category', 'requested_by', 'reviewed_by').order_by('-reviewed_at')

    # Direct changes logged in AuditLog since the digest's lookback window
    from .models import AuditLog
    direct_activity_qs = AuditLog.objects.filter(
        timestamp__gte=since,
        module__in=['Risk', 'Project'],
        action__in=['CREATE', 'UPDATE', 'DELETE'],
    ).select_related('user', 'risk_entry__project', 'risk_entry__sub_risk__category').order_by('-timestamp')

    # Filter based on role
    if role_type == 'user':
        pending = all_pending.filter(requested_by=user)
        approved = recently_approved.filter(requested_by=user)
        rejected = recently_rejected.filter(requested_by=user)
        direct_activity_qs = direct_activity_qs.filter(user=user)
        role_label = 'Your Daily Risk Summary'
    elif role_type == 'admin':
        assigned_projects = user.profile.assigned_projects.all() if hasattr(user, 'profile') else []
        if assigned_projects:
            pending = all_pending.filter(project__in=assigned_projects)
            approved = recently_approved.filter(project__in=assigned_projects)
            rejected = recently_rejected.filter(project__in=assigned_projects)
            direct_activity_qs = direct_activity_qs.filter(risk_entry__project__in=assigned_projects)
        else:
            pending = all_pending
            approved = recently_approved
            rejected = recently_rejected
        # An approver's own submissions/edits aren't news to them.
        pending = pending.exclude(requested_by=user)
        _hidden = not_yet_at_my_stage(user)
        if _hidden:
            pending = pending.exclude(_hidden)
        approved = approved.exclude(requested_by=user)
        rejected = rejected.exclude(requested_by=user)
        direct_activity_qs = direct_activity_qs.exclude(user=user)
        role_label = 'Project Admin Risk Digest'
    else:  # super_admin
        pending = all_pending.exclude(requested_by=user)
        approved = recently_approved.exclude(requested_by=user)
        rejected = recently_rejected.exclude(requested_by=user)
        direct_activity_qs = direct_activity_qs.exclude(user=user)
        role_label = 'Portfolio Executive Risk Summary'

    _dept_names = {}

    def _dept_name(v):
        # 'owner' is a Department FK: payload stores the raw id (needed to apply
        # the change on approval), while old_payload stores the resolved name
        # -- display both as names, or the digest shows e.g. "Business
        # Development -> 2" instead of "-> Operations".
        if v in _dept_names:
            return _dept_names[v]
        try:
            resolved = Department.objects.get(pk=v).name
        except (Department.DoesNotExist, ValueError, TypeError):
            resolved = v
        _dept_names[v] = resolved
        return resolved

    def _format_changes(payload, old_payload=None):
        changes = []
        if not payload:
            return '—'
        skip_keys = {'project', 'sub_risk', 'category_id', 'cross_function_departments'}
        for k, v in payload.items():
            if k in skip_keys or v is None or v == '':
                continue
            name = escape(k.replace('_', ' ').title())
            old_val = (old_payload or {}).get(k)
            display_v = _dept_name(v) if k == 'owner' else v
            if old_val is not None and str(old_val) != str(v):
                changes.append(f"<strong>{name}</strong>: {escape(old_val)} → <b>{escape(display_v)}</b>")
            else:
                changes.append(f"<strong>{name}</strong>: {escape(display_v)}")
        return '<br>'.join(changes) if changes else 'Standard updates'

    def _format_request(req):
        risk_name = ''
        category_name = 'General'
        if req.risk_entry and req.risk_entry.sub_risk:
            risk_name = req.risk_entry.sub_risk.name
            if req.risk_entry.sub_risk.category:
                category_name = req.risk_entry.sub_risk.category.name
        elif req.payload:
            risk_name = req.payload.get('sub_risk_name', 'New Risk')
            category_name = req.payload.get('category_name', 'General')

        changes_summary = _format_changes(req.payload, req.old_payload)

        return {
            'project_code': req.project.code,
            'project_name': req.project.name,
            'risk_name': risk_name or 'New Risk',
            'category_name': category_name,
            'request_type': req.request_type,
            'requested_by': _get_user_display_name(req.requested_by) if req.requested_by else '—',
            'reviewed_by': _get_user_display_name(req.reviewed_by) if req.reviewed_by else '—',
            'review_comment': req.review_comment or '—',
            'changes_summary': changes_summary,
            'created_at': req.created_at.strftime('%d %b %Y, %I:%M %p') if req.created_at else '—',
            'reviewed_at': req.reviewed_at.strftime('%d %b %Y, %I:%M %p') if req.reviewed_at else '—',
            'link': f"{frontend_url}/projects/{req.project.id}/risks" + (f"?highlight={req.risk_entry_id}" if req.risk_entry_id else ""),
        }

    def _format_direct_log(log):
        proj_code = log.risk_entry.project.code if log.risk_entry and log.risk_entry.project else 'Portfolio'
        risk_title = log.risk_entry.sub_risk.name if log.risk_entry and log.risk_entry.sub_risk else log.module
        return {
            'project_code': proj_code,
            'item': risk_title,
            'action': log.action,
            'user': _get_user_display_name(log.user) if log.user else 'System',
            'details': log.details or '—',
            'time': log.timestamp.strftime('%I:%M %p') if log.timestamp else '—',
        }

    pending_list = [_format_request(r) for r in pending]
    approved_list = [_format_request(r) for r in approved]
    rejected_list = [_format_request(r) for r in rejected]
    # Weekly/on-demand digests span a week of activity, not one evening -- give
    # them room to list more than the daily digest's 20-row cap.
    direct_activity_list = list(direct_activity_qs[:20 if is_today_only else 100])
    direct_list = [_format_direct_log(l) for l in direct_activity_list]

    # Risk escalations, overdue/reminder alerts: these are created as in-app
    # notifications by the escalation sweep and reminder commands (email=False,
    # "consolidated into 6:00 PM IST daily digest"), so pick them up here rather
    # than each firing its own separate email.
    from django.db.models import Q
    alert_titles = Q(title__startswith='Risk Escalation:') | Q(title='Assessment overdue') \
        | Q(title='Mitigation timeline breached') \
        | Q(title__startswith='Assessment Reminder:') | Q(title__startswith='Pending Action Reminder:') \
        | Q(title__startswith='Review Date Approaching:')
    alert_qs = InAppNotification.objects.filter(alert_titles, user=user, created_at__gte=since).order_by('-created_at')
    alert_list_objs = list(alert_qs[:20 if is_today_only else 100])
    alerts_list = [{
        'title': n.title,
        'message': n.message,
        'link': f"{frontend_url}{n.link}" if n.link else frontend_url,
        'time': n.created_at.strftime('%d %b %Y, %I:%M %p'),
    } for n in alert_list_objs]

    # Don't send empty digests
    if not pending_list and not approved_list and not rejected_list and not direct_list and not alerts_list:
        return False

    # Nor a digest that would say the exact same thing as the last one actually
    # sent -- e.g. the same stale pending items sitting untouched day after day.
    # Keyed by digest_kind too: a weekly send and a daily send can legitimately
    # both go out to the same user on the same day (e.g. Thursday) and must not
    # suppress each other under the (user, key, date) dedup.
    fingerprint = (
        sorted(r.id for r in pending),
        sorted(r.id for r in approved),
        sorted(r.id for r in rejected),
        sorted(l.id for l in direct_activity_list),
        sorted(n.id for n in alert_list_objs),
        # Pending items are an outstanding to-do: keep reminding every day even if unchanged.
        today_start.date() if pending_list else None,
    )
    if content_unchanged_since_last_send(user, f'digest_{role_type}_{digest_kind}', fingerprint):
        return False

    context = {
        'recipient_name': _get_user_display_name(user),
        'report_date': now.strftime('%A, %d %B %Y'),
        'report_time': '6:00 PM IST',
        'role_label': role_label,
        'period_label': period_label,
        'is_weekly': digest_kind != 'daily',
        'pending_requests': pending_list,
        'approved_requests': approved_list,
        'rejected_requests': rejected_list,
        'direct_activities': direct_list,
        'alerts': alerts_list,
        'total_pending': len(pending_list),
        'total_approved': len(approved_list),
        'total_rejected': len(rejected_list),
        'total_direct': len(direct_list),
        'total_alerts': len(alerts_list),
        'portal_url': frontend_url,
    }

    digest_noun = 'Weekly' if digest_kind == 'weekly' else ('Summary' if digest_kind == 'on_demand' else 'Daily')
    title = f"{digest_noun} Risk Summary: {now.strftime('%d %b %Y')} ({role_label})"
    message = f"Risk summary ({period_label.lower()}) for {now.strftime('%d %b %Y')}."

    try:
        html_message = render_to_string('email/daily_digest.html', context)
    except Exception as e:
        logger.error(f"Failed to render daily digest template: {e}")
        html_message = None

    if user.email:
        return send_auto_email(
            subject=title,
            message=message,
            recipient_list=[user.email],
            html_message=html_message,
        )
    return False


# ---------------------------------------------------------------------------
# 6. Assessment Reminder (2 days before assessment_date)
# ---------------------------------------------------------------------------

def send_assessment_reminders():
    """
    Find projects whose assessment_date is exactly 2 days from today.
    Send reminder to all assigned users, admins, and super admins.
    """
    from datetime import timedelta
    from .models import Project
    from .permissions import get_super_admins

    today = timezone.now().date()
    target_date = today + timedelta(days=2)

    projects = Project.objects.filter(assessment_date=target_date)
    if not projects.exists():
        return 0

    frontend_url = _get_frontend_url()
    sent_count = 0

    # Collect all relevant users for these projects
    users_to_notify = set()
    project_data = []

    for project in projects:
        pending_count = RiskChangeRequest.objects.filter(
            project=project, status='PENDING'
        ).count()
        project_data.append({
            'code': project.code,
            'name': project.name,
            'assessment_date': project.assessment_date.strftime('%d %b %Y'),
            'pending_count': pending_count,
        })
        # All assigned users
        for profile in project.assigned_users.select_related('user').all():
            if profile.user.is_active and profile.user.email:
                users_to_notify.add(profile.user)

    # Also notify super admins
    for admin in get_super_admins():
        if admin.email:
            users_to_notify.add(admin)

    title = f"Assessment Reminder: {', '.join(p['code'] for p in project_data)}"
    message = (
        f"Reminder: Assessment date is in 2 days for the following projects: "
        f"{', '.join(p['code'] for p in project_data)}. "
        f"Please ensure all pending actions are completed."
    )

    for user in users_to_notify:
        context = {
            'recipient_name': _get_user_display_name(user),
            'projects': project_data,
            'portal_url': f"{frontend_url}/projects",
        }
        _create_in_app_and_email(
            user=user,
            title=title,
            message=message,
            link='/projects',
            template_name='email/reminder_assessment.html',
            context=context,
            email=False,  # consolidated into 6:00 PM IST daily digest
        )
        sent_count += 1

    return sent_count


# ---------------------------------------------------------------------------
# 7. Pending Action Reminder (no action within 2 days)
# ---------------------------------------------------------------------------

def send_pending_action_reminders():
    """
    Find PENDING RiskChangeRequests that are older than 2 days.
    Send reminders to Admin and Super Admin.
    """
    from datetime import timedelta
    from .permissions import get_super_admins, get_project_admins

    threshold = timezone.now() - timedelta(days=2)
    stale_requests = RiskChangeRequest.objects.filter(
        status='PENDING',
        created_at__lte=threshold,
    ).select_related('project', 'risk_entry__sub_risk', 'requested_by')

    if not stale_requests.exists():
        return 0

    frontend_url = _get_frontend_url()

    # Build request list
    request_data = []
    projects_involved = set()
    from .portfolio import psp_route, flow_users, effective_level, stage_label
    for req in stale_requests:
        route = psp_route(req)
        if route:
            # PSP flow: only the approvers of the level it is waiting at get reminded.
            level = effective_level(route, req)
            for approver in flow_users(route['flow'], level):
                if content_unchanged_since_last_send(approver, 'pending_action_reminder', [req.id]):
                    continue
                _create_in_app_and_email(
                    user=approver,
                    title=f"Pending PSP approval ({stage_label(route, level)}): {req.project.code}",
                    message=f"'{_get_risk_name(req)}' has been awaiting your approval at '{stage_label(route, level)}' for more than 2 days.",
                    project=req.project,
                    link=f"/projects/{req.project_id}/risks",
                    email=False,
                )
            continue
        risk_name = _get_risk_name(req)
        request_data.append({
            'project_code': req.project.code,
            'risk_name': risk_name,
            'request_type': req.request_type,
            'requested_by': _get_user_display_name(req.requested_by) if req.requested_by else '—',
            'created_at': req.created_at.strftime('%d %b %Y'),
        })
        projects_involved.add(req.project)

    if not request_data:
        return 0

    # Notify super admins + project admins
    users_to_notify = set()
    for admin in get_super_admins():
        users_to_notify.add(admin)
    for project in projects_involved:
        for admin in get_project_admins(project=project):
            users_to_notify.add(admin)

    title = f"Pending Action Reminder: {len(request_data)} request(s) overdue"
    message = (
        f"There are {len(request_data)} change request(s) pending for more than 2 days. "
        f"Please review them at your earliest convenience."
    )

    request_fingerprint = sorted(req.id for req in stale_requests)

    sent_count = 0
    for user in users_to_notify:
        if not user.email:
            continue
        # Skip if this is the exact same set of stale requests already reminded
        # about -- otherwise an unresolved backlog re-notifies every single day.
        if content_unchanged_since_last_send(user, 'pending_action_reminder', request_fingerprint):
            continue
        context = {
            'recipient_name': _get_user_display_name(user),
            'requests': request_data,
            'portal_url': frontend_url,
        }
        _create_in_app_and_email(
            user=user,
            title=title,
            message=message,
            link='/projects',
            template_name='email/reminder_pending_action.html',
            context=context,
            email=False,  # consolidated into 6:00 PM IST daily digest
        )
        sent_count += 1

    return sent_count


# ---------------------------------------------------------------------------
# 8. Confirmatory Email Before Review Date
# ---------------------------------------------------------------------------

def send_confirmatory_review_emails():
    """
    Find projects whose next_review_date is 3 days away.
    Send confirmatory email to all users/admins asking to finalize changes.
    """
    from datetime import timedelta
    from .models import Project
    from .permissions import get_super_admins

    today = timezone.now().date()
    target_date = today + timedelta(days=3)

    projects = Project.objects.filter(next_review_date=target_date)
    if not projects.exists():
        return 0

    frontend_url = _get_frontend_url()
    sent_count = 0

    users_to_notify = set()
    project_data = []

    for project in projects:
        pending_count = RiskChangeRequest.objects.filter(
            project=project, status='PENDING'
        ).count()
        risk_count = project.risk_entries.count()
        project_data.append({
            'code': project.code,
            'name': project.name,
            'next_review_date': project.next_review_date.strftime('%d %b %Y'),
            'pending_count': pending_count,
            'risk_count': risk_count,
        })
        for profile in project.assigned_users.select_related('user').all():
            if profile.user.is_active and profile.user.email:
                users_to_notify.add(profile.user)

    for admin in get_super_admins():
        if admin.email:
            users_to_notify.add(admin)

    title = f"Review Date Approaching: {', '.join(p['code'] for p in project_data)}"
    message = (
        f"The review date is approaching for projects: "
        f"{', '.join(p['code'] for p in project_data)}. "
        f"Please finalize all changes before the review."
    )

    for user in users_to_notify:
        context = {
            'recipient_name': _get_user_display_name(user),
            'projects': project_data,
            'portal_url': f"{frontend_url}/projects",
        }
        _create_in_app_and_email(
            user=user,
            title=title,
            message=message,
            link='/projects',
            template_name='email/confirmatory_review.html',
            context=context,
            email=False,  # consolidated into 6:00 PM IST daily digest
        )
        sent_count += 1

    return sent_count


# ---------------------------------------------------------------------------
# Legacy compatibility wrappers
# ---------------------------------------------------------------------------

def notify_risk_creation(risk_entry):
    """
    Legacy wrapper: Log and track risk creation.
    (Individual email blasts disabled; consolidated into 6PM IST daily digest email)
    """
    return False


def resolve_escalation_extra_recipients(project):
    """
    Return (extra_recipients, cc_recipients) — lists of User objects configured via
    EscalationSetting (global or project-specific, active only) as additional To/CC
    recipients for escalation emails, on top of the risk's department head.
    """
    from .models import EscalationSetting
    from django.db.models import Q

    settings_qs = EscalationSetting.objects.filter(is_active=True).filter(
        Q(projects__isnull=True) | Q(projects=project)
    ).distinct()
    extra_recipients = []
    cc_recipients = []
    for setting in settings_qs:
        extra_recipients.extend(setting.recipients.all())
        cc_recipients.extend(setting.cc_recipients.all())

    extra_recipients = list({u.id: u for u in extra_recipients}.values())
    cc_recipients = list({u.id: u for u in cc_recipients}.values())
    return extra_recipients, cc_recipients


def notify_risk_escalation(risk_entries, project, dept_head, extra_recipients=None, cc_recipients=None, manual=False):
    """
    Record a risk escalation covering one or more risk entries in the same
    project (grouped by the risks' shared owning department head), listing each
    risk to highlight rather than sending one email per risk.

    manual=True (an admin explicitly escalating one risk via the UI) sends an
    immediate email -- it's a deliberate, infrequent action. manual=False (the
    daily automated stale-risk sweep) is in-app only, consolidated into the
    6:00 PM IST daily digest, so a project with several stale risk groups
    doesn't produce a burst of separate escalation emails.
    """
    recipients = []
    if dept_head:
        recipients.append(dept_head)
    recipients.extend(extra_recipients or [])
    recipients = list({u.id: u for u in recipients}.values())

    if not recipients:
        logger.error(f"No escalation recipients resolved for project {project.code}; skipping escalation email.")
        return False

    count = len(risk_entries)
    plural = count != 1
    subject = f"Risk Escalation: {project.code} - {count} risk{'s' if plural else ''} requiring attention"

    if manual:
        intro = f"The following risk in project {project.name} ({project.code}) has been manually escalated for your attention."
    else:
        intro = (
            f"The following risk{'s' if plural else ''} in project {project.name} ({project.code}) "
            f"{'have' if plural else 'has'} a Risk Score above 2 and {'have' if plural else 'has'} "
            f"not been updated in over 45 days."
        )

    lines = [intro, ""]
    for risk in risk_entries:
        lines.append(
            f"- {risk.sub_risk.category.name} / {risk.sub_risk.name}: Score {risk.risk_score} "
            f"(Likelihood {risk.likelihood}, Impact {risk.impact})\n"
            f"  Justification: {risk.justification or '-'}\n"
            f"  Mitigation: {risk.mitigation_action or '-'}"
        )
    message = "\n".join(lines)
    link = f"/projects/{project.id}/risks"

    for user in recipients:
        InAppNotification.objects.create(
            user=user, project=project, title=subject, message=message, link=link,
        )

    if not manual:
        return True

    to_emails = list({u.email for u in recipients if u.email})
    cc_emails = list({u.email for u in (cc_recipients or []) if u.email})
    if not to_emails:
        return False
    return send_auto_email(subject, message, to_emails, cc_list=cc_emails or None)


def notify_project_change(project, action_type="updated"):
    """
    Legacy wrapper: Log and track project change.
    (Individual email blasts disabled; consolidated into 6PM IST daily digest email)
    """
    return False


def notify_new_user(user):
    """
    Triggered when a new user is created in user management.
    Sends a welcome email with a one-time setup link (PasswordSetupToken) the
    user must click to set their own first password -- the account has no
    usable password until they do, so this replaces the old approach of
    emailing a plaintext temp password.
    """
    from django.utils.http import urlsafe_base64_encode
    from django.utils.encoding import force_bytes
    from .models import PasswordSetupToken

    frontend_url = _get_frontend_url()

    setup_token = PasswordSetupToken.issue(user)
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    setup_url = f"{frontend_url}/reset-password?uid={uid}&token={setup_token.token}"

    title = "Welcome to Hinduja Renewables Risk Management Portal"
    message = (
        f"Hello {user.username},\n\n"
        f"You have been added to the Hinduja Renewables Risk Management Portal.\n\n"
        f"Login: {user.email or user.username}\n"
        f"Set your password here to get started: {setup_url}\n"
    )
    context = {
        'recipient_name': user.username,
        'username': user.username,
        'email': user.email,
        'setup_url': setup_url,
        'portal_url': frontend_url,
    }
    return _create_in_app_and_email(
        user=user,
        title=title,
        message=message,
        link='/',
        template_name='email/user_welcome.html',
        context=context,
        email=True,
    )


def notify_user_edit(edited_profile, updated_by, changes=None):
    """
    Triggered when a user profile/user is edited in user management.
    Notifies all admins with system level edit access.
    (In-app notification only; consolidated into 6PM IST daily digest email)
    """
    from .permissions import get_system_edit_admins
    
    edited_user = edited_profile.user
    frontend_url = _get_frontend_url()
    
    title = f"User Profile Updated: {edited_user.username}"
    message = (
        f"The user profile for {edited_user.username} ({edited_user.email}) has been updated by "
        f"{_get_user_display_name(updated_by)}.\n\n"
        f"Please check the user management portal for details."
    )
    
    context = {
        'edit_type': 'user',
        'edited_user_name': _get_user_display_name(edited_user),
        'edited_username': edited_user.username,
        'edited_email': edited_user.email,
        'updated_by': _get_user_display_name(updated_by),
        'portal_url': frontend_url,
        'changes': changes,
    }
    
    admins = get_system_edit_admins()
    for admin in admins:
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            link='/admin/settings',
            template_name='email/user_edited.html',
            context=context.copy(),
            email=False,  # consolidated into 6:00 PM IST daily digest
        )


def notify_project_edit(project, updated_by, changes=None):
    """
    Triggered when a project is edited.
    Notifies all admins with system level edit access.
    (In-app notification only; consolidated into 6PM IST daily digest email)
    """
    from .permissions import get_system_edit_admins
    
    frontend_url = _get_frontend_url()
    title = f"Project Updated: {project.code}"
    message = (
        f"The project '{project.name}' ({project.code}) has been updated by "
        f"{_get_user_display_name(updated_by)}."
    )
    
    context = {
        'edit_type': 'project',
        'project_name': project.name,
        'project_code': project.code,
        'project_stage': project.stage,
        'updated_by': _get_user_display_name(updated_by),
        'portal_url': frontend_url,
        'changes': changes,
    }
    
    admins = get_system_edit_admins()
    for admin in admins:
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            link='/projects',
            template_name='email/user_edited.html',
            context=context.copy(),
            email=False,  # consolidated into 6:00 PM IST daily digest
        )


def notify_risk_edit(risk, updated_by, changes=None):
    """
    Triggered when a risk entry is edited.
    Notifies all admins with system level edit access.
    (In-app notification only; consolidated into 6PM IST daily digest email)
    """
    from .permissions import get_system_edit_admins
    
    frontend_url = _get_frontend_url()
    risk_name = risk.sub_risk.name
    project_code = risk.project.code
    
    title = f"Risk Updated: {project_code} — {risk_name}"
    message = (
        f"The risk '{risk_name}' in project '{project_code}' has been updated by "
        f"{_get_user_display_name(updated_by)}."
    )
    
    context = {
        'edit_type': 'risk',
        'risk_name': risk_name,
        'project_code': project_code,
        'project_id': risk.project.id,
        'risk_category': risk.sub_risk.category.name,
        'risk_score': float(risk.risk_score),
        'updated_by': _get_user_display_name(updated_by),
        'portal_url': frontend_url,
        'changes': changes,
    }
    
    admins = get_system_edit_admins()
    for admin in admins:
        if updated_by and admin.id == updated_by.id:
            continue  # don't notify approvers of their own edit
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            link=f"/projects/{risk.project.id}/risks",
            template_name='email/user_edited.html',
            context=context.copy(),
            email=False,  # consolidated into 6:00 PM IST daily digest
        )


