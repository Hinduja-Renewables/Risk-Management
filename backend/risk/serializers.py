from rest_framework import serializers
from django.contrib.auth.models import User
from .models import (
    Department, Role, UserProfile, Project,
    RiskCategory, SubRisk, RiskEntry, RiskSnapshot, AuditLog, NotificationSetting, NotificationTrigger,
    ProjectAttachment, InAppNotification, RiskChangeRequest, EnterpriseRisk, EscalationSetting, RiskEscalation
)

class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    
    def get_user_name(self, obj):
        if obj.user:
            return obj.user.username
        return "System / Automated"
    
    class Meta:
        model = AuditLog
        fields = '__all__'

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'is_superuser']

class DepartmentSerializer(serializers.ModelSerializer):
    head_name = serializers.SerializerMethodField()

    def get_head_name(self, obj):
        if not obj.head:
            return None
        return f"{obj.head.first_name} {obj.head.last_name}".strip() or obj.head.username

    class Meta:
        model = Department
        fields = '__all__'

class RoleSerializer(serializers.ModelSerializer):
    permissions = serializers.JSONField(source='module_permissions', required=False)
    
    class Meta:
        model = Role
        fields = ['id', 'name', 'department', 'description', 'permissions', 'module_permissions', 'column_permissions']
        extra_kwargs = {
            'department': {'required': False, 'allow_null': True}
        }

    def create(self, validated_data):
        if 'department' not in validated_data or validated_data['department'] is None:
            from risk.models import Department
            dept = Department.objects.first()
            if not dept:
                dept = Department.objects.create(name="Management")
            validated_data['department'] = dept
        return super().create(validated_data)

class ProjectAttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.ReadOnlyField(source='uploaded_by.username')
    
    class Meta:
        model = ProjectAttachment
        fields = '__all__'

class ProjectSerializer(serializers.ModelSerializer):
    attachments = ProjectAttachmentSerializer(many=True, read_only=True)
    is_overdue = serializers.SerializerMethodField()
    has_pending_approvals = serializers.SerializerMethodField()

    def get_is_overdue(self, obj):
        from django.utils import timezone
        if obj.assessment_date:
            return obj.assessment_date < timezone.now().date()
        return False

    def get_has_pending_approvals(self, obj):
        # Read from annotation set by ProjectViewSet.get_queryset()
        if hasattr(obj, '_has_pending_approvals'):
            return obj._has_pending_approvals
        # Fallback for contexts without annotation (e.g. nested serializer)
        return obj.risk_change_requests.filter(status='PENDING').exists()
    
    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        for field in ['capacity_mw', 'next_review_date', 'assessment_date']:
            if field in data and data[field] == '':
                data[field] = None
        return super().to_internal_value(data)
    
    class Meta:
        model = Project
        fields = '__all__'

class UserProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    departments_details = DepartmentSerializer(source='departments', many=True, read_only=True)
    role_details = RoleSerializer(source='role', read_only=True)
    
    class Meta:
        model = UserProfile
        fields = '__all__'

    def create(self, validated_data):
        request = self.context.get('request')
        import logging
        logger = logging.getLogger(__name__)
        
        def get_field(field_name, default=''):
            if not request: return default
            # Check JSON data first
            val = request.data.get(field_name) if isinstance(request.data, dict) else None
            if val is not None: return val
            # Check POST data
            return request.POST.get(field_name, default)
            
        username = get_field('username', None)
        email = get_field('email', '')
        first_name = get_field('first_name', '')
        last_name = get_field('last_name', '')
        
        if not username:
            raise serializers.ValidationError({'username': 'This field is required.'})
            
        try:
            from django.contrib.auth.models import User
            # First check if user exists by email if username is new
            user = User.objects.filter(email=email).first() if email else None
            if not user:
                user, created = User.objects.get_or_create(
                    username=username,
                    defaults={
                        'email': email,
                        'first_name': first_name,
                        'last_name': last_name
                    }
                )
                if created:
                    import secrets
                    import string
                    alphabet = string.ascii_letters + string.digits
                    temp_password = "".join(secrets.choice(alphabet) for _ in range(12))
                    user.set_password(temp_password)
                    user.save()
                    try:
                        from risk.email_utils import notify_new_user
                        notify_new_user(user, temp_password)
                    except Exception as mail_err:
                        logger.error(f"Failed to send welcome email: {mail_err}")
            
            from risk.models import UserProfile
            profile, _ = UserProfile.objects.get_or_create(user=user)
            
            # Extract ManyToMany fields to handle them separately
            assigned_projects = validated_data.pop('assigned_projects', [])
            departments = validated_data.pop('departments', [])
            
            # Update other fields
            for attr, value in validated_data.items():
                setattr(profile, attr, value)
            profile.save()
            
            # Set ManyToMany relationship
            if assigned_projects:
                profile.assigned_projects.set(assigned_projects)
            if departments:
                profile.departments.set(departments)
                
            return profile
        except Exception as e:
            logger.error(f"CRITICAL ERROR in UserProfile creation: {str(e)}")
            raise serializers.ValidationError({'error': f"Internal server error during creation: {str(e)}"})

    def update(self, instance, validated_data):
        request = self.context.get('request')
        
        def get_field(field_name, default=None):
            if not request:
                return default
            try:
                if hasattr(request, 'data') and isinstance(request.data, dict):
                    return request.data.get(field_name, default)
            except:
                pass
            if hasattr(request, 'POST'):
                return request.POST.get(field_name, default)
            return default
            
        user = instance.user
        email = get_field('email')
        first_name = get_field('first_name')
        last_name = get_field('last_name')
        
        if email is not None: user.email = email
        if first_name is not None: user.first_name = first_name
        if last_name is not None: user.last_name = last_name
        user.save()
            
        return super().update(instance, validated_data)

class SubRiskSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubRisk
        fields = '__all__'

class RiskCategorySerializer(serializers.ModelSerializer):
    sub_risks = SubRiskSerializer(many=True, read_only=True)
    
    class Meta:
        model = RiskCategory
        fields = '__all__'


def _get_pending_changes(obj):
    """Return the prefetched pending changes list, or fall back to a query."""
    if hasattr(obj, '_pending_changes'):
        return obj._pending_changes
    if hasattr(obj, 'change_requests'):
        return list(obj.change_requests.filter(status='PENDING'))
    return []


def _build_proposed_metrics(obj):
    """Shared logic for building proposed_metrics from pending change requests."""
    pending_changes = _get_pending_changes(obj)
    pending_cr = next((cr for cr in pending_changes if cr.request_type == 'UPDATE'), None)
    if not pending_cr:
        return None

    payload = pending_cr.payload
    l = payload.get('likelihood')
    i = payload.get('impact')
    w = payload.get('weightage')
    fin = payload.get('financial_impact')
    oth = payload.get('other_impact')
    just = payload.get('justification')
    ext_ctrl = payload.get('existing_control')
    mit_act = payload.get('mitigation_action')

    res = {}
    if l is not None:
        res['likelihood'] = int(l)
    if i is not None:
        res['impact'] = int(i)
    if w is not None:
        res['weightage'] = float(w)
    if fin is not None:
        res['financial_impact'] = float(fin) if fin != '' else None
    if oth is not None:
        res['other_impact'] = oth
    if just is not None:
        res['justification'] = just
    if ext_ctrl is not None:
        res['existing_control'] = ext_ctrl
    if mit_act is not None:
        res['mitigation_action'] = mit_act

    if l is not None or i is not None or w is not None:
        final_l = int(l) if l is not None else int(obj.likelihood)
        final_i = int(i) if i is not None else int(obj.impact)
        final_w = float(w) if w is not None else float(obj.weightage)
        res['risk_score'] = (final_l * final_i * final_w) / 5.0

    return res if res else None


class RiskEntrySerializer(serializers.ModelSerializer):
    sub_risk_details = SubRiskSerializer(source='sub_risk', read_only=True)
    category_name = serializers.ReadOnlyField(source='sub_risk.category.name')
    category_color = serializers.ReadOnlyField(source='sub_risk.category.color_code')
    owner_name = serializers.ReadOnlyField(source='owner.name', default='')
    cross_function_department_names = serializers.SerializerMethodField()
    previous_justification = serializers.SerializerMethodField()
    previous_mitigation = serializers.SerializerMethodField()
    pending_change_count = serializers.SerializerMethodField()
    proposed_metrics = serializers.SerializerMethodField()
    
    def get_previous_justification(self, obj):
        # Read from annotation set by RiskEntryViewSet.get_queryset()
        if hasattr(obj, '_prev_justification'):
            return obj._prev_justification or ""
        # Fallback for contexts without annotation
        project = getattr(obj, 'project', obj.get('project') if isinstance(obj, dict) else None)
        sub_risk = getattr(obj, 'sub_risk', obj.get('sub_risk') if isinstance(obj, dict) else None)
        if not project or not sub_risk:
            return ""
        last_snapshot = RiskSnapshot.objects.filter(
            project=project, 
            sub_risk=sub_risk
        ).order_by('-snapshot_date').first()
        return last_snapshot.justification if last_snapshot else ""

    def get_previous_mitigation(self, obj):
        # Read from annotation set by RiskEntryViewSet.get_queryset()
        if hasattr(obj, '_prev_mitigation'):
            return obj._prev_mitigation or ""
        # Fallback for contexts without annotation
        project = getattr(obj, 'project', obj.get('project') if isinstance(obj, dict) else None)
        sub_risk = getattr(obj, 'sub_risk', obj.get('sub_risk') if isinstance(obj, dict) else None)
        if not project or not sub_risk:
            return ""
        last_snapshot = RiskSnapshot.objects.filter(
            project=project, 
            sub_risk=sub_risk
        ).order_by('-snapshot_date').first()
        return last_snapshot.mitigation_action if last_snapshot else ""

    def get_cross_function_department_names(self, obj):
        if hasattr(obj, 'cross_function_departments'):
            return [dept.name for dept in obj.cross_function_departments.all()]
        if isinstance(obj, dict):
            depts = obj.get('cross_function_departments', [])
            return [dept.name if hasattr(dept, 'name') else str(dept) for dept in depts]
        return []

    def get_pending_change_count(self, obj):
        return len(_get_pending_changes(obj))

    def get_proposed_metrics(self, obj):
        return _build_proposed_metrics(obj)

    class Meta:
        model = RiskEntry
        fields = '__all__'
        read_only_fields = ['risk_score', 'updated_at', 'updated_by', 'owner_legacy']


class DepartmentRiskEntrySerializer(serializers.ModelSerializer):
    """Restricted serializer for department-scoped risk access ('department' and
    'all_edit_own' levels): core taxonomy/score fields are read-only here, all writes
    for these levels go through the RiskChangeRequest approval queue instead."""
    sub_risk_details = SubRiskSerializer(source='sub_risk', read_only=True)
    category_name = serializers.ReadOnlyField(source='sub_risk.category.name')
    category_color = serializers.ReadOnlyField(source='sub_risk.category.color_code')
    owner_name = serializers.ReadOnlyField(source='owner.name', default='')
    cross_function_department_names = serializers.SerializerMethodField()
    previous_justification = serializers.SerializerMethodField()
    previous_mitigation = serializers.SerializerMethodField()
    pending_change_count = serializers.SerializerMethodField()
    proposed_metrics = serializers.SerializerMethodField()

    def get_previous_justification(self, obj):
        if hasattr(obj, '_prev_justification'):
            return obj._prev_justification or ""
        project = getattr(obj, 'project', obj.get('project') if isinstance(obj, dict) else None)
        sub_risk = getattr(obj, 'sub_risk', obj.get('sub_risk') if isinstance(obj, dict) else None)
        if not project or not sub_risk:
            return ""
        last_snapshot = RiskSnapshot.objects.filter(
            project=project, 
            sub_risk=sub_risk
        ).order_by('-snapshot_date').first()
        return last_snapshot.justification if last_snapshot else ""

    def get_previous_mitigation(self, obj):
        if hasattr(obj, '_prev_mitigation'):
            return obj._prev_mitigation or ""
        project = getattr(obj, 'project', obj.get('project') if isinstance(obj, dict) else None)
        sub_risk = getattr(obj, 'sub_risk', obj.get('sub_risk') if isinstance(obj, dict) else None)
        if not project or not sub_risk:
            return ""
        last_snapshot = RiskSnapshot.objects.filter(
            project=project, 
            sub_risk=sub_risk
        ).order_by('-snapshot_date').first()
        return last_snapshot.mitigation_action if last_snapshot else ""

    def get_cross_function_department_names(self, obj):
        if hasattr(obj, 'cross_function_departments'):
            return [dept.name for dept in obj.cross_function_departments.all()]
        if isinstance(obj, dict):
            depts = obj.get('cross_function_departments', [])
            return [dept.name if hasattr(dept, 'name') else str(dept) for dept in depts]
        return []

    def get_pending_change_count(self, obj):
        return len(_get_pending_changes(obj))

    def get_proposed_metrics(self, obj):
        return _build_proposed_metrics(obj)
    
    class Meta:
        model = RiskEntry
        fields = '__all__'
        read_only_fields = [
            'risk_score', 'updated_at', 'updated_by', 'owner_legacy',
            'project', 'sub_risk', 'description', 'likelihood', 'impact',
            'weightage', 'trend', 'owner',
        ]

class RiskSnapshotSerializer(serializers.ModelSerializer):
    project_details = ProjectSerializer(source='project', read_only=True)
    sub_risk_details = SubRiskSerializer(source='sub_risk', read_only=True)
    category_name = serializers.ReadOnlyField(source='sub_risk.category.name')

    class Meta:
        model = RiskSnapshot
        fields = '__all__'

class NotificationTriggerSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationTrigger
        fields = '__all__'

class NotificationSettingSerializer(serializers.ModelSerializer):
    project_details = ProjectSerializer(source='project', read_only=True)
    trigger_details = NotificationTriggerSerializer(source='triggers', many=True, read_only=True)
    recipient_details = UserSerializer(source='recipients', many=True, read_only=True)

    class Meta:
        model = NotificationSetting
        fields = '__all__'

class EscalationSettingSerializer(serializers.ModelSerializer):
    project_details = ProjectSerializer(source='project', read_only=True)
    recipient_details = UserSerializer(source='recipients', many=True, read_only=True)
    cc_recipient_details = UserSerializer(source='cc_recipients', many=True, read_only=True)

    class Meta:
        model = EscalationSetting
        fields = '__all__'

class InAppNotificationSerializer(serializers.ModelSerializer):
    project_code = serializers.ReadOnlyField(source='project.code')
    project_name = serializers.ReadOnlyField(source='project.name')

    class Meta:
        model = InAppNotification
        fields = '__all__'

class RiskChangeRequestSerializer(serializers.ModelSerializer):
    project_details = ProjectSerializer(source='project', read_only=True)
    risk_entry_details = RiskEntrySerializer(source='risk_entry', read_only=True)
    requested_by_name = serializers.ReadOnlyField(source='requested_by.username')
    reviewed_by_name = serializers.ReadOnlyField(source='reviewed_by.username')

    class Meta:
        model = RiskChangeRequest
        fields = '__all__'
        read_only_fields = ['status', 'requested_by', 'reviewed_by', 'reviewed_at']

class EnterpriseRiskSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnterpriseRisk
        fields = '__all__'

