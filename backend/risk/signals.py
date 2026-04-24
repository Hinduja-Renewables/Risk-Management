from django.db.models.signals import post_save
from django.dispatch import receiver
from django.core.mail import send_mail
from django.conf import settings
from .models import RiskEntry

@receiver(post_save, sender=RiskEntry)
def notify_control_group(sender, instance, created, **kwargs):
    """
    Send an email notification to the Control Group whenever a RiskEntry is created or updated.
    """
    subject = f"Risk Entry {'Created' if created else 'Updated'}: {instance.risk_title}"
    message = f"""
    A risk entry has been {'created' if created else 'updated'}.
    
    Project: {instance.project.name}
    HOD/SPOC: {instance.hod_spoc.username}
    Risk Title: {instance.risk_title}
    Impact Score: {instance.impact_score}
    Probability Score: {instance.probability_score}
    Risk Score: {instance.risk_score}
    
    Description:
    {instance.description}
    """
    
    recipient_list = [settings.CONTROL_GROUP_EMAIL]
    
    try:
        send_mail(
            subject,
            message,
            settings.DEFAULT_FROM_EMAIL,
            recipient_list,
            fail_silently=False,
        )
    except Exception as e:
        print(f"Error sending email: {e}")
