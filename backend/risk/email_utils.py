from django.core.mail import send_mail
from django.conf import settings
import logging
from .models import NotificationSetting
from django.db.models import Q

logger = logging.getLogger(__name__)

def send_auto_email(subject, message, recipient_list, html_message=None):
    """
    Utility function to send emails using AWS SES (via django-ses).
    """
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=recipient_list,
            html_message=html_message,
            fail_silently=False,
        )
        logger.info(f"Email sent successfully to {recipient_list}")
        return True
    except Exception as e:
        logger.error(f"Failed to send email: {str(e)}")
        return False

def notify_risk_creation(risk_entry):
    """
    Example trigger: Notify when a new risk is created.
    """
    subject = f"New Risk Entry: {risk_entry.project.code} - {risk_entry.sub_risk.name}"
    message = f"A new risk has been registered for project {risk_entry.project.name}.\n\n" \
              f"Category: {risk_entry.sub_risk.category.name}\n" \
              f"Risk: {risk_entry.sub_risk.name}\n" \
              f"Score: {risk_entry.risk_score}\n" \
              f"Likelihood: {risk_entry.likelihood}\n" \
              f"Impact: {risk_entry.impact}\n\n" \
              f"Description: {risk_entry.description}"
    
    # Fetch recipients based on trigger code
    settings_qs = NotificationSetting.objects.filter(
        triggers__code__in=['RISK_CREATED', 'RISK_UPDATED', 'ALL_CHANGES'],
        is_active=True
    )
    
    # Filter for global or specific project
    settings_qs = settings_qs.filter(Q(project__isnull=True) | Q(project=risk_entry.project))
    
    # Fetch all matching settings and their associated users
    recipients = []
    for setting in settings_qs:
        recipients.extend(setting.recipients.values_list('email', flat=True))
    
    # Unique recipients
    recipients = list(set(recipients))
    
    if not recipients:
        recipients = [settings.DEFAULT_FROM_EMAIL]
        
    return send_auto_email(subject, message, recipients)

def notify_project_change(project, action_type="updated"):
    """
    Notify when a project is created or updated.
    """
    subject = f"Project {action_type.capitalize()}: {project.code} - {project.name}"
    message = f"The project '{project.name}' has been {action_type}.\n\n" \
              f"Code: {project.code}\n" \
              f"Stage: {project.stage}\n" \
              f"Technology: {project.technology}\n" \
              f"Capacity: {project.capacity_mw} MW\n\n" \
              f"View details in the Risk Management Portal."

    trigger_code = 'PROJECT_CREATED' if action_type == 'created' else 'PROJECT_UPDATED'
    
    settings_qs = NotificationSetting.objects.filter(
        triggers__code__in=[trigger_code, 'ALL_CHANGES'],
        is_active=True
    )
    settings_qs = settings_qs.filter(Q(project__isnull=True) | Q(project=project))
    
    # Fetch all matching settings and their associated users
    recipients = []
    for setting in settings_qs:
        recipients.extend(setting.recipients.values_list('email', flat=True))
    
    # Unique recipients
    recipients = list(set(recipients))

    if not recipients:
        recipients = [settings.DEFAULT_FROM_EMAIL]
        
    return send_auto_email(subject, message, recipients)
