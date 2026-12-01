from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator, MaxValueValidator, FileExtensionValidator
from django.utils import timezone

# pdf, images, docs, sheets, ppts only -- keeps arbitrary file uploads to a project off the server.
ALLOWED_ATTACHMENT_EXTENSIONS = [
    'pdf',
    'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp',
    'doc', 'docx',
    'xls', 'xlsx', 'csv',
    'ppt', 'pptx',
]

class Department(models.Model):
    name = models.CharField(max_length=255, unique=True)
    description = models.TextField(blank=True)
    head = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name='headed_departments')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

class Role(models.Model):
    name = models.CharField(max_length=255)
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='roles')
    description = models.TextField(blank=True)
    # Granular permissions: column level (view/edit/hidden) and module level (view/edit/none)
    column_permissions = models.JSONField(default=dict)
    module_permissions = models.JSONField(default=dict)

    def __str__(self):
        return f"{self.name} ({self.department.name})"

class Project(models.Model):
    STAGE_CHOICES = [
        ('Pipeline', 'Pipeline'),
        ('Under Construction', 'Under Construction'),
        ('Operational', 'Operational'),
    ]
    TAKEN_TYPE_CHOICES = [
        ('Utility', 'Utility'),
        ('C&I', 'C&I'),
    ]
    INSTALLATION_TYPE_CHOICES = [
        ('Ground Mount', 'Ground Mount'),
        ('Roof Top', 'Roof Top'),
    ]
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=50, unique=True)
    stage = models.CharField(max_length=50, choices=STAGE_CHOICES)
    operational_status = models.CharField(max_length=100, default='Active')
    location = models.CharField(max_length=255, blank=True)
    technology = models.CharField(max_length=255, blank=True)
    taken_type = models.CharField(max_length=100, blank=True, choices=TAKEN_TYPE_CHOICES)
    installation_type = models.CharField(max_length=100, blank=True, choices=INSTALLATION_TYPE_CHOICES)
    capacity_mw = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    # PSP projects are scoped separately from Utility (solar/wind/hybrid) ones.
    is_psp = models.BooleanField(default=False)
    # Approval flow (L1/L2) that PSP risk changes on this project route through.
    psp_flow = models.ForeignKey('PspApprovalFlow', on_delete=models.SET_NULL, null=True, blank=True, related_name='projects')
    assessment_date = models.DateField(null=True, blank=True)
    next_review_date = models.DateField(null=True, blank=True)
    # Snapshot of assessment_date at the time an approver acknowledged it; only valid
    # (i.e. suppresses the overdue notification) while it still matches assessment_date.
    # Once assessment_date moves to the next cycle, the acknowledgement no longer applies.
    assessment_ack_for_date = models.DateField(null=True, blank=True)
    assessment_acknowledged_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='acknowledged_assessments')
    assessment_acknowledged_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        from datetime import date, timedelta

        # Auto-populate next_review_date if not set:
        # Default = 13th of the current (or next) month, shifted to the
        # next working day when the 13th falls on a weekend.
        if not self.next_review_date:
            today = date.today()
            # If today is already past the 13th, use next month's 13th
            if today.day > 13:
                month = today.month + 1
                year = today.year
                if month > 12:
                    month = 1
                    year += 1
                target = date(year, month, 13)
            else:
                target = date(today.year, today.month, 13)

            # Shift to next working day if weekend
            while target.weekday() >= 5:  # 5=Sat, 6=Sun
                target += timedelta(days=1)

            self.next_review_date = target

        if self.next_review_date:
            # Calculate assessment_date = 5 weekdays prior, skipping weekends
            curr = self.next_review_date
            count = 0
            while count < 5:
                curr -= timedelta(days=1)
                if curr.weekday() < 5:  # Monday-Friday
                    count += 1
            self.assessment_date = curr
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.code})"

class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    departments = models.ManyToManyField(Department, blank=True, related_name='user_profiles')
    role = models.ForeignKey(Role, on_delete=models.SET_NULL, null=True, blank=True)
    assigned_projects = models.ManyToManyField(Project, blank=True, related_name='assigned_users')
    designation = models.CharField(max_length=255, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    psp_access = models.BooleanField(default=False)
    utility_access = models.BooleanField(default=True)
    profile_picture = models.TextField(blank=True, null=True)

    def __str__(self):
        return self.user.username

class RiskCategory(models.Model):
    name = models.CharField(max_length=255, unique=True)
    display_order = models.IntegerField(default=0)
    color_code = models.CharField(max_length=20, default='#006666')

    def __str__(self):
        return self.name

    class Meta:
        verbose_name_plural = "Risk Categories"

class SubRisk(models.Model):
    category = models.ForeignKey(RiskCategory, on_delete=models.CASCADE, related_name='sub_risks')
    name = models.CharField(max_length=255)
    default_description = models.TextField(blank=True)
    display_order = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.category.name} - {self.name}"

class RiskEntry(models.Model):
    TREND_CHOICES = [
        ('up', 'Increasing'),
        ('down', 'Decreasing'),
        ('stable', 'No Change'),
        ('new', 'New'),
    ]
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='risk_entries')
    sub_risk = models.ForeignKey(SubRisk, on_delete=models.CASCADE, related_name='entries')
    description = models.TextField()
    likelihood = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    impact = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    weightage = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    risk_score = models.DecimalField(max_digits=10, decimal_places=2, editable=False)
    trend = models.CharField(max_length=20, choices=TREND_CHOICES, default='new')
    justification = models.TextField(blank=True)
    existing_control = models.TextField(blank=True)
    mitigation_action = models.TextField(blank=True)
    financial_impact = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    other_impact = models.TextField(blank=True)
    # Mitigation measurability (ERM): a risk may be marked mitigated via any
    # applicable combination of these — none are mandatory.
    mitigation_threshold = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    mitigation_target = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    mitigation_timeline = models.DateField(null=True, blank=True)
    mitigation_delta_measure = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    mitigation_linked_to_bplan = models.BooleanField(default=False)
    owner = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name='risk_entries')
    owner_role = models.ForeignKey(
        Role, on_delete=models.SET_NULL, null=True, blank=True, related_name='owned_risk_entries',
        help_text='Alternative to owner (Department) -- a risk is owned by either a department or a role, not both.'
    )
    owner_position = models.CharField(max_length=255, blank=True, help_text='Responsible position/title (e.g. "Head of Land Acquisition"), independent of the owning department.')
    cross_function_departments = models.ManyToManyField(Department, blank=True, related_name='cross_function_risks')
    owner_legacy = models.CharField(max_length=255, blank=True, help_text='Legacy text owner, kept for migration')
    is_justification_acknowledged = models.BooleanField(default=True)
    updated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    updated_at = models.DateTimeField(auto_now=True)
    owner_last_acknowledged_at = models.DateTimeField(
        null=True, blank=True,
        help_text='Last time a user belonging to the owning department updated/acknowledged this risk (distinct from an admin/approver edit).'
    )
    previous_risk_score = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='risk_score immediately before the most recent change that actually moved it -- powers the % delta view.'
    )
    score_changed_at = models.DateTimeField(
        null=True, blank=True,
        help_text='When risk_score last actually changed (not just any save -- unrelated field edits do not bump this).'
    )

    def save(self, *args, **kwargs):
        # Coerce to correct types to handle any string inputs from JSON payloads or other overrides
        self.likelihood = int(self.likelihood) if self.likelihood is not None else 1
        self.impact = int(self.impact) if self.impact is not None else 1
        self.weightage = float(self.weightage) if self.weightage is not None else 1.0

        # Calculation: (L * I * W) / 5
        new_score = (self.likelihood * self.impact * self.weightage) / 5.0

        old_entry = None
        if self.pk:
            try:
                old_entry = RiskEntry.objects.get(pk=self.pk)
            except RiskEntry.DoesNotExist:
                pass

        if old_entry is None:
            # Brand new risk: no prior score to trend/delta against.
            self.trend = 'new'
        else:
            if old_entry.justification != self.justification:
                self.is_justification_acknowledged = False

            old_score = float(old_entry.risk_score)
            if new_score > old_score:
                self.trend = 'up'
            elif new_score < old_score:
                self.trend = 'down'
            else:
                self.trend = 'stable'

            # Trend/delta are real-time (relative to this risk's own last score), not
            # tied to the weekly/month-end RiskSnapshot cadence -- that snapshot history
            # is kept separately for the Historical Repository's month-over-month view.
            if new_score != old_score:
                self.previous_risk_score = old_entry.risk_score
                self.score_changed_at = timezone.now()
            else:
                self.previous_risk_score = old_entry.previous_risk_score
                self.score_changed_at = old_entry.score_changed_at

        self.risk_score = new_score
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.project.code} - {self.sub_risk.name}"

class RiskSnapshot(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE)
    sub_risk = models.ForeignKey(SubRisk, on_delete=models.CASCADE)
    risk_score = models.DecimalField(max_digits=10, decimal_places=2)
    likelihood = models.IntegerField(null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)])
    impact = models.IntegerField(null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)])
    weightage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    justification = models.TextField(blank=True)
    mitigation_action = models.TextField(blank=True)
    financial_impact = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    other_impact = models.TextField(blank=True)
    snapshot_date = models.DateField(default=timezone.now)

    def __str__(self):
        return f"{self.project.code} - {self.sub_risk.name} - {self.snapshot_date}"

class RiskChangeRequest(models.Model):
    REQUEST_TYPE_CHOICES = [
        ('CREATE', 'Create risk'),
        ('UPDATE', 'Update risk'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
    ]

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='risk_change_requests')
    risk_entry = models.ForeignKey(RiskEntry, on_delete=models.CASCADE, null=True, blank=True, related_name='change_requests')
    request_type = models.CharField(max_length=20, choices=REQUEST_TYPE_CHOICES)
    payload = models.JSONField(default=dict)
    old_payload = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    requested_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='risk_change_requests')
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewed_risk_change_requests')
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_comment = models.TextField(blank=True)
    # PSP multi-stage approval: the order of the PspApprovalStage this request is waiting at.
    current_level = models.PositiveSmallIntegerField(default=1)
    last_stage_approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='stage_approved_risk_change_requests')
    last_stage_approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.request_type} {self.project.code} - {self.status}"

class PspApprovalFlow(models.Model):
    """A named, ordered chain of approval stages applied to a set of PSP projects (Project.psp_flow)."""
    name = models.CharField(max_length=255, unique=True)

    def __str__(self):
        return self.name


class PspApprovalStage(models.Model):
    """One step of a flow. Any of its approvers can pass a request on to the next stage."""
    flow = models.ForeignKey(PspApprovalFlow, on_delete=models.CASCADE, related_name='stages')
    order = models.PositiveSmallIntegerField()
    label = models.CharField(max_length=255, blank=True)
    sla_hours = models.PositiveIntegerField(default=24)
    tat_days = models.PositiveIntegerField(default=1)
    approvers = models.ManyToManyField(User, blank=True, related_name='psp_approval_stages')

    class Meta:
        ordering = ['order']
        unique_together = ('flow', 'order')

    def __str__(self):
        return f"{self.flow.name}: {self.order}. {self.label}"


class RiskEscalation(models.Model):
    risk_entry = models.ForeignKey(RiskEntry, on_delete=models.CASCADE, related_name='escalations')
    escalated_at = models.DateTimeField(auto_now_add=True)
    escalated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='risk_escalations')
    risk_score_at_escalation = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        ordering = ['-escalated_at']

    def __str__(self):
        kind = f"manual by {self.escalated_by.username}" if self.escalated_by else "automatic"
        return f"Escalation for {self.risk_entry_id} ({kind}) at {self.escalated_at}"

from django.db.models.signals import post_save
from django.dispatch import receiver

@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.get_or_create(user=instance)

@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    instance.profile.save()

class AuditLog(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    action = models.CharField(max_length=255)
    module = models.CharField(max_length=50)
    details = models.TextField()
    comment = models.TextField(blank=True, help_text='Structured review/rejection comment, kept separate from the details text.')
    timestamp = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    risk_entry = models.ForeignKey('RiskEntry', on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    change_request = models.ForeignKey('RiskChangeRequest', on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.user} - {self.action} - {self.timestamp}"

class EscalationSetting(models.Model):
    # Empty (no projects attached) means Global -- applies to every project.
    projects = models.ManyToManyField(Project, blank=True, related_name='escalation_settings')
    recipients = models.ManyToManyField(User, related_name='escalation_settings', blank=True)
    cc_recipients = models.ManyToManyField(User, related_name='escalation_cc_settings', blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        codes = ", ".join(self.projects.values_list('code', flat=True))
        project_str = f" ({codes})" if codes else " (Global)"
        return f"Escalation setting{project_str}"

class ProjectAttachment(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='attachments')
    file = models.FileField(upload_to='project_attachments/', validators=[FileExtensionValidator(allowed_extensions=ALLOWED_ATTACHMENT_EXTENSIONS)])
    filename = models.CharField(max_length=255)
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.filename} ({self.project.code})"

class PasswordSetupToken(models.Model):
    """One-time link for a brand-new user (no usable password yet) to set
    their first password. Deliberately NOT Django's stateless
    default_token_generator: that generator's validity is a hash of
    user.password/email/last_login at check time, so it silently breaks if
    any of those differ ever so slightly from when the link was issued. A
    plain DB row with its own expiry has no such coupling."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='password_setup_tokens')
    token = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    used_at = models.DateTimeField(null=True, blank=True)

    @classmethod
    def issue(cls, user):
        import secrets
        return cls.objects.create(user=user, token=secrets.token_urlsafe(32))

    def is_valid(self):
        from django.conf import settings
        if self.used_at:
            return False
        return (timezone.now() - self.created_at).total_seconds() <= settings.PASSWORD_RESET_TIMEOUT

class InAppNotification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='in_app_notifications')
    project = models.ForeignKey(Project, on_delete=models.CASCADE, null=True, blank=True, related_name='in_app_notifications')
    title = models.CharField(max_length=255)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    link = models.CharField(max_length=255, blank=True, null=True)
    group_key = models.CharField(max_length=255, blank=True)

    def save(self, *args, **kwargs):
        if not self.group_key:
            if self.project_id:
                self.group_key = f"project:{self.project_id}"
            elif self.link:
                self.group_key = f"link:{self.link}"
            else:
                self.group_key = f"notification:{timezone.now().date().isoformat()}"
        super().save(*args, **kwargs)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username} - {self.title}"


class EmailLog(models.Model):
    """Tracks throttled emails: at most once per user per day (independent of how
    many times the triggering check, e.g. login, runs that day), and skipped
    entirely on a later day if `content_hash` still matches what was last sent --
    so an unchanged pending list doesn't get re-emailed every single day."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='email_logs')
    key = models.CharField(max_length=100)
    sent_date = models.DateField()
    content_hash = models.CharField(max_length=64, blank=True, default='')

    class Meta:
        unique_together = ('user', 'key', 'sent_date')

class EnterpriseRisk(models.Model):
    s_no = models.FloatField(null=True, blank=True)
    risk_code = models.CharField(max_length=50, blank=True, null=True)
    risk_title = models.CharField(max_length=255, blank=True, null=True)
    risk_description = models.TextField(blank=True, null=True)
    risk_category = models.CharField(max_length=255, blank=True, null=True)
    risk_sub_category = models.CharField(max_length=255, blank=True, null=True)
    likelihood = models.PositiveSmallIntegerField(null=True, blank=True)
    impact = models.PositiveSmallIntegerField(null=True, blank=True)
    criticality = models.CharField(max_length=50, blank=True, null=True)
    is_sufficient = models.CharField(max_length=10, blank=True, null=True)
    risk_score = models.FloatField(null=True, blank=True)
    risk_owner = models.CharField(max_length=255, blank=True, null=True)
    impact_area = models.CharField(max_length=255, blank=True, null=True)
    existing_controls = models.TextField(blank=True, null=True)
    mitigation_measures = models.TextField(blank=True, null=True)
    timeline = models.CharField(max_length=255, blank=True, null=True)
    target_risk_rating = models.CharField(max_length=50, blank=True, null=True)
    action_plan_status = models.CharField(max_length=50, blank=True, null=True)
    remarks = models.TextField(blank=True, null=True)
    review_date = models.DateField(null=True, blank=True)
    next_review_date = models.DateField(null=True, blank=True)
    quarterly_risk_rating = models.CharField(max_length=100, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['s_no', 'id']

    @staticmethod
    def compute_score(likelihood, impact):
        """Risk Score exactly as in the register workbook: Likelihood x Impact / 5."""
        if likelihood is None or impact is None:
            return None
        return round(likelihood * impact / 5, 2)

    def save(self, *args, **kwargs):
        self.risk_score = self.compute_score(self.likelihood, self.impact)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.risk_code or 'N/A'} - {self.risk_title or 'N/A'}"

