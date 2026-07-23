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
from django.utils.html import strip_tags
import logging

from .models import InAppNotification, RiskChangeRequest

logger = logging.getLogger(__name__)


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

    # Email
    if email and user.email:
        html_message = None
        if template_name and context:
            context.setdefault('year', timezone.now().year)
            try:
                html_message = render_to_string(template_name, context)
            except Exception as e:
                logger.error(f"Failed to render email template {template_name}: {e}")

        send_auto_email(
            subject=title,
            message=message,
            recipient_list=[user.email],
            html_message=html_message,
        )


# ---------------------------------------------------------------------------
# 1. New Risk Request → Super Admin
# ---------------------------------------------------------------------------

def notify_new_risk_request(change_request):
    """
    Triggered when a User or Admin creates a new risk (CREATE type change request).
    Notifies all Super Admins.
    """
    from .permissions import get_super_admins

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


# ---------------------------------------------------------------------------
# 2. Field Change Request → Admin (project-level)
# ---------------------------------------------------------------------------

def notify_field_change_request(change_request):
    """
    Triggered when a User changes any field on a risk entry (UPDATE type).
    Notifies project-level Admins.
    """
    from .permissions import get_project_admins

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
    )


def notify_approval_to_admin(change_request):
    """
    When Super Admin approves a new risk (CREATE), notify project-level Admins.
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
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            project=project,
            link=f"/projects/{project.id}/risks",
            template_name='email/approval_notification.html',
            context=context.copy(),
        )


# ---------------------------------------------------------------------------
# 4. Rejection Notification → Requester
# ---------------------------------------------------------------------------

def notify_rejection(change_request):
    """
    Notify the original requester that their request was rejected.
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
    )


# ---------------------------------------------------------------------------
# 5. Daily Digest (called by management command)
# ---------------------------------------------------------------------------

def send_daily_digest_for_user(user, role_type):
    """
    Build and send the daily digest email for a specific user.

    role_type: 'super_admin', 'admin', or 'user'

    Content varies by role:
    - User: approved/rejected requests they submitted
    - Admin: pending items for them + approved by them + pending at Super Admin level
    - Super Admin: all pending from Admin/User + all approved + pending actions
    """
    from datetime import timedelta

    now = timezone.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    frontend_url = _get_frontend_url()

    # Base querysets
    all_pending = RiskChangeRequest.objects.filter(status='PENDING').select_related(
        'project', 'risk_entry__sub_risk', 'requested_by', 'reviewed_by'
    )
    recently_approved = RiskChangeRequest.objects.filter(
        status='APPROVED',
        reviewed_at__gte=today_start,
    ).select_related('project', 'risk_entry__sub_risk', 'requested_by', 'reviewed_by')
    recently_rejected = RiskChangeRequest.objects.filter(
        status='REJECTED',
        reviewed_at__gte=today_start,
    ).select_related('project', 'risk_entry__sub_risk', 'requested_by', 'reviewed_by')

    # Filter based on role
    if role_type == 'user':
        # Users see their own requests
        pending = all_pending.filter(requested_by=user)
        approved = recently_approved.filter(requested_by=user)
        rejected = recently_rejected.filter(requested_by=user)
        role_label = 'Your Requests Summary'
    elif role_type == 'admin':
        # Admins see pending items for their assigned projects + their approved items
        assigned_projects = user.profile.assigned_projects.all() if hasattr(user, 'profile') else []
        if assigned_projects:
            pending = all_pending.filter(project__in=assigned_projects)
            approved = recently_approved.filter(project__in=assigned_projects)
            rejected = recently_rejected.filter(project__in=assigned_projects)
        else:
            pending = all_pending
            approved = recently_approved
            rejected = recently_rejected
        role_label = 'Admin Dashboard Summary'
    else:  # super_admin
        pending = all_pending
        approved = recently_approved
        rejected = recently_rejected
        role_label = 'System-wide Summary'

    def _format_request(req):
        risk_name = ''
        if req.risk_entry and req.risk_entry.sub_risk:
            risk_name = req.risk_entry.sub_risk.name
        elif req.payload:
            risk_name = req.payload.get('sub_risk_name', 'New Risk')
        return {
            'project_code': req.project.code,
            'risk_name': risk_name or 'New Risk',
            'request_type': req.request_type,
            'requested_by': _get_user_display_name(req.requested_by) if req.requested_by else '—',
            'reviewed_by': _get_user_display_name(req.reviewed_by) if req.reviewed_by else '—',
            'created_at': req.created_at.strftime('%d %b %Y') if req.created_at else '—',
        }

    pending_list = [_format_request(r) for r in pending]
    approved_list = [_format_request(r) for r in approved]
    rejected_list = [_format_request(r) for r in rejected]

    # Don't send empty digests
    if not pending_list and not approved_list and not rejected_list:
        return False

    context = {
        'recipient_name': _get_user_display_name(user),
        'report_date': now.strftime('%A, %d %B %Y'),
        'role_label': role_label,
        'pending_requests': pending_list,
        'approved_requests': approved_list,
        'rejected_requests': rejected_list,
        'portal_url': frontend_url,
    }

    title = f"Daily Risk Digest — {now.strftime('%d %b %Y')}"
    message = f"Your daily risk management summary for {now.strftime('%d %b %Y')}."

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
    for req in stale_requests:
        risk_name = _get_risk_name(req)
        request_data.append({
            'project_code': req.project.code,
            'risk_name': risk_name,
            'request_type': req.request_type,
            'requested_by': _get_user_display_name(req.requested_by) if req.requested_by else '—',
            'created_at': req.created_at.strftime('%d %b %Y'),
        })
        projects_involved.add(req.project)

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

    sent_count = 0
    for user in users_to_notify:
        if not user.email:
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
        )
        sent_count += 1

    return sent_count


# ---------------------------------------------------------------------------
# Legacy compatibility wrappers
# ---------------------------------------------------------------------------

def notify_risk_creation(risk_entry):
    """
    Legacy wrapper: Notify when a new risk is directly created (by superuser).
    Sends to notification setting subscribers.
    """
    from .models import NotificationSetting
    from django.db.models import Q

    subject = f"New Risk Entry: {risk_entry.project.code} - {risk_entry.sub_risk.name}"
    message = (
        f"A new risk has been registered for project {risk_entry.project.name}.\n\n"
        f"Category: {risk_entry.sub_risk.category.name}\n"
        f"Risk: {risk_entry.sub_risk.name}\n"
        f"Score: {risk_entry.risk_score}\n"
        f"Likelihood: {risk_entry.likelihood}\n"
        f"Impact: {risk_entry.impact}\n\n"
        f"Description: {risk_entry.description}"
    )

    settings_qs = NotificationSetting.objects.filter(
        triggers__code__in=['RISK_CREATED', 'RISK_UPDATED', 'ALL_CHANGES'],
        is_active=True
    )
    settings_qs = settings_qs.filter(Q(project__isnull=True) | Q(project=risk_entry.project))

    recipients = []
    for setting in settings_qs:
        recipients.extend(setting.recipients.values_list('email', flat=True))
    recipients = list(set(r for r in recipients if r))

    if recipients:
        return send_auto_email(subject, message, recipients)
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
        Q(project__isnull=True) | Q(project=project)
    )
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
    Send a single escalation email covering one or more risk entries in the same
    project (grouped by the risks' shared owning department head), listing each
    risk to highlight rather than sending one email per risk.
    """
    to_emails = []
    if dept_head and dept_head.email:
        to_emails.append(dept_head.email)
    for user in (extra_recipients or []):
        if user.email:
            to_emails.append(user.email)
    to_emails = list(set(to_emails))

    cc_emails = list(set(user.email for user in (cc_recipients or []) if user.email))

    if not to_emails:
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

    return send_auto_email(subject, message, to_emails, cc_list=cc_emails or None)


def notify_project_change(project, action_type="updated"):
    """
    Legacy wrapper: Notify when a project is created or updated.
    """
    from .models import NotificationSetting
    from django.db.models import Q

    subject = f"Project {action_type.capitalize()}: {project.code} - {project.name}"
    message = (
        f"The project '{project.name}' has been {action_type}.\n\n"
        f"Code: {project.code}\n"
        f"Stage: {project.stage}\n"
        f"Technology: {project.technology}\n"
        f"Capacity: {project.capacity_mw} MW\n\n"
        f"View details in the Risk Management Portal."
    )

    trigger_code = 'PROJECT_CREATED' if action_type == 'created' else 'PROJECT_UPDATED'

    settings_qs = NotificationSetting.objects.filter(
        triggers__code__in=[trigger_code, 'ALL_CHANGES'],
        is_active=True
    )
    settings_qs = settings_qs.filter(Q(project__isnull=True) | Q(project=project))

    recipients = []
    for setting in settings_qs:
        recipients.extend(setting.recipients.values_list('email', flat=True))
    recipients = list(set(r for r in recipients if r))

    if recipients:
        return send_auto_email(subject, message, recipients)
    return False


def notify_new_user(user, raw_password):
    """
    Triggered when a new user is created in user management.
    Sends welcome email with credentials (username & password) and app link to the new user.
    """
    frontend_url = _get_frontend_url()
    if 'dev-riskregister.hindujarenewables.com' in frontend_url:
        frontend_url = frontend_url.replace('dev-riskregister.hindujarenewables.com', 'riskregister.hindujarenewables.com')
    title = "Welcome to Hinduja Renewables Risk Management Portal"
    message = (
        f"Hello {user.username},\n\n"
        f"You have been added to the Hinduja Renewables Risk Management Portal.\n\n"
        f"Your login credentials are:\n"
        f"Username/Email: {user.email or user.username}\n"
        f"Password: {raw_password}\n\n"
        f"Please log in and access the portal: {frontend_url}\n"
    )
    context = {
        'recipient_name': user.username,
        'username': user.username,
        'email': user.email,
        'password': raw_password,
        'portal_url': frontend_url,
    }
    _create_in_app_and_email(
        user=user,
        title=title,
        message=message,
        link='/',
        template_name='email/user_welcome.html',
        context=context,
    )


def notify_user_edit(edited_profile, updated_by, changes=None):
    """
    Triggered when a user profile/user is edited in user management.
    Notifies all admins with system level edit access.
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
            link='/system-settings',
            template_name='email/user_edited.html',
            context=context.copy(),
        )


def notify_project_edit(project, updated_by, changes=None):
    """
    Triggered when a project is edited.
    Notifies all admins with system level edit access.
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
        )


def notify_risk_edit(risk, updated_by, changes=None):
    """
    Triggered when a risk entry is edited.
    Notifies all admins with system level edit access.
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
        context['recipient_name'] = _get_user_display_name(admin)
        _create_in_app_and_email(
            user=admin,
            title=title,
            message=message,
            link=f"/projects/{risk.project.id}/risks",
            template_name='email/user_edited.html',
            context=context.copy(),
        )


