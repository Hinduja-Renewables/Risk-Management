from rest_framework import serializers
from django.contrib.auth.models import User
from .models import (
    Department, Role, UserProfile, Project,
    RiskCategory, SubRisk, RiskEntry, RiskSnapshot, AuditLog,
    ProjectAttachment, InAppNotification, RiskChangeRequest, EnterpriseRisk, EscalationSetting, RiskEscalation,
    PspApprovalFlow, PspApprovalStage,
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
    is_assessment_acknowledged = serializers.SerializerMethodField()
    assessment_acknowledged_by_name = serializers.SerializerMethodField()
    has_pending_approvals = serializers.SerializerMethodField()
    risk_score = serializers.SerializerMethodField()
    department_scores = serializers.SerializerMethodField()

    def get_risk_score(self, obj):
        # Match dashboard: only likelihood > 2 entries count toward the score
        scores = [float(r.risk_score) for r in obj.risk_entries.all() if r.likelihood > 2]
        return round(sum(scores) / len(scores), 1) if scores else None

    def get_department_scores(self, obj):
        # Per-department rollup for department heads: average score of just that
        # department's own risks on this project, same likelihood > 2 rule as the
        # overall project score above so the numbers are directly comparable.
        buckets = {}
        for r in obj.risk_entries.all():
            if r.likelihood <= 2 or not r.owner_id:
                continue
            bucket = buckets.setdefault(r.owner_id, {'department_id': r.owner_id, 'department_name': r.owner.name, 'scores': []})
            bucket['scores'].append(float(r.risk_score))

        result = [{
            'department_id': b['department_id'],
            'department_name': b['department_name'],
            'avg_score': round(sum(b['scores']) / len(b['scores']), 1),
            'risk_count': len(b['scores']),
        } for b in buckets.values()]
        result.sort(key=lambda d: d['avg_score'], reverse=True)
        return result

    def get_is_assessment_acknowledged(self, obj):
        return bool(obj.assessment_date) and obj.assessment_ack_for_date == obj.assessment_date

    def get_assessment_acknowledged_by_name(self, obj):
        if not self.get_is_assessment_acknowledged(obj) or not obj.assessment_acknowledged_by:
            return None
        u = obj.assessment_acknowledged_by
        return f"{u.first_name} {u.last_name}".strip() or u.username

    def get_is_overdue(self, obj):
        from django.utils import timezone
        # A change is already awaiting admin action -- don't also flag the project
        # "overdue" for the same underlying gap; show it as pending approval instead.
        if self.get_has_pending_approvals(obj):
            return False
        if obj.assessment_date and not self.get_is_assessment_acknowledged(obj):
            return obj.assessment_date < timezone.now().date()
        return False

    def get_has_pending_approvals(self, obj):
        # Read from annotation set by ProjectViewSet.get_queryset()
        if hasattr(obj, '_has_pending_approvals'):
            return obj._has_pending_approvals
        # Fallback for contexts without annotation (e.g. nested serializer):
        # still scope to the requesting user's own pending requests.
        qs = obj.risk_change_requests.filter(status='PENDING')
        request = self.context.get('request')
        if request is not None and getattr(request, 'user', None) is not None:
            qs = qs.filter(requested_by=request.user)
        return qs.exists()
    
    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        for field in ['capacity_mw', 'next_review_date', 'assessment_date']:
            if field in data and data[field] == '':
                data[field] = None
        return super().to_internal_value(data)
    
    class Meta:
        model = Project
        fields = '__all__'
        # The approval flow is assigned from the flow's own settings page.
        read_only_fields = ['psp_flow']

class UserProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    departments_details = DepartmentSerializer(source='departments', many=True, read_only=True)
    role_details = RoleSerializer(source='role', read_only=True)
    # Department.head is a separate relationship from profile.departments
    # (membership) -- a head isn't necessarily a member -- so it needs its own field.
    departments_headed = serializers.SerializerMethodField()
    portfolio_access = serializers.SerializerMethodField()

    def get_portfolio_access(self, obj):
        from .portfolio import portfolio_access
        return sorted(portfolio_access(obj.user))

    psp_stage_orders = serializers.SerializerMethodField()

    def get_psp_stage_orders(self, obj):
        return sorted(set(obj.user.psp_approval_stages.values_list('order', flat=True)))

    def get_departments_headed(self, obj):
        return list(Department.objects.filter(head=obj.user).values('id', 'name'))

    class Meta:
        model = UserProfile
        fields = '__all__'

    def create(self, validated_data):
        request = self.context.get('request')
        import logging
        logger = logging.getLogger(__name__)
        
        data = request.data if request else {}
        username = data.get('username')
        email = data.get('email', '')
        first_name = data.get('first_name', '')
        last_name = data.get('last_name', '')
        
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
                    # No usable password until the user sets their own via the
                    # emailed, signed setup link -- see notify_new_user.
                    user.set_unusable_password()
                    user.save()
                    try:
                        from risk.email_utils import notify_new_user
                        notify_new_user(user)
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
        
        data = request.data if request else {}
        user = instance.user
        email = data.get('email')
        first_name = data.get('first_name')
        last_name = data.get('last_name')
        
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
    psp_only = serializers.BooleanField(read_only=True, default=False)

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
    mit_threshold = payload.get('mitigation_threshold')
    mit_target = payload.get('mitigation_target')
    mit_timeline = payload.get('mitigation_timeline')
    mit_delta = payload.get('mitigation_delta_measure')
    mit_bplan = payload.get('mitigation_linked_to_bplan')
    own_position = payload.get('owner_position')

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
    if mit_threshold is not None:
        res['mitigation_threshold'] = float(mit_threshold) if mit_threshold != '' else None
    if mit_target is not None:
        res['mitigation_target'] = float(mit_target) if mit_target != '' else None
    if mit_timeline is not None:
        res['mitigation_timeline'] = mit_timeline if mit_timeline != '' else None
    if mit_delta is not None:
        res['mitigation_delta_measure'] = float(mit_delta) if mit_delta != '' else None
    if mit_bplan is not None:
        res['mitigation_linked_to_bplan'] = bool(mit_bplan)
    if own_position is not None:
        res['owner_position'] = own_position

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
    owner_name = serializers.SerializerMethodField()
    owner_role_name = serializers.ReadOnlyField(source='owner_role.name', default='')
    cross_function_department_names = serializers.SerializerMethodField()
    previous_justification = serializers.SerializerMethodField()
    previous_mitigation = serializers.SerializerMethodField()
    pending_change_count = serializers.SerializerMethodField()
    proposed_metrics = serializers.SerializerMethodField()
    aging_days = serializers.SerializerMethodField()
    score_delta_pct = serializers.SerializerMethodField()

    def get_owner_name(self, obj):
        # A risk is owned by either a Department or a Role, not both -- this is
        # the single display name regardless of which one is actually set.
        if isinstance(obj, dict):
            return ''
        if obj.owner_id:
            return obj.owner.name
        if obj.owner_role_id:
            return f"{obj.owner_role.name} (Role)"
        return ''

    def validate(self, attrs):
        owner = attrs.get('owner', getattr(self.instance, 'owner', None))
        owner_role = attrs.get('owner_role', getattr(self.instance, 'owner_role', None))
        if owner and owner_role:
            raise serializers.ValidationError('A risk can be owned by a department or a role, not both -- clear one before setting the other.')
        return attrs

    def get_aging_days(self, obj):
        if isinstance(obj, dict):
            return None
        from django.utils import timezone
        reference = obj.owner_last_acknowledged_at or obj.updated_at
        if not reference:
            return None
        return (timezone.now() - reference).days

    def get_score_delta_pct(self, obj):
        if isinstance(obj, dict):
            return None
        if obj.previous_risk_score in (None, 0):
            return None
        old_score = float(obj.previous_risk_score)
        return round(((float(obj.risk_score) - old_score) / old_score) * 100, 1)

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
        read_only_fields = [
            'risk_score', 'updated_at', 'updated_by', 'owner_legacy', 'owner_last_acknowledged_at',
            'previous_risk_score', 'score_changed_at',
        ]


class DepartmentRiskEntrySerializer(RiskEntrySerializer):
    """Restricted serializer for department-scoped risk access ('department' and
    'all_edit_own' levels): core taxonomy/score fields are read-only here, all writes
    for these levels go through the RiskChangeRequest approval queue instead."""

    class Meta:
        model = RiskEntry
        fields = '__all__'
        read_only_fields = [
            'risk_score', 'updated_at', 'updated_by', 'owner_legacy', 'owner_last_acknowledged_at',
            'previous_risk_score', 'score_changed_at',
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

class EscalationSettingSerializer(serializers.ModelSerializer):
    project_details = ProjectSerializer(source='projects', many=True, read_only=True)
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
    current_stage_label = serializers.SerializerMethodField()

    def get_current_stage_label(self, obj):
        from .portfolio import psp_route, effective_level, stage_label
        route = psp_route(obj)
        return stage_label(route, effective_level(route, obj)) if route else None

    class Meta:
        model = RiskChangeRequest
        fields = '__all__'
        # `payload` stays writable -- the approval-review UI edits a pending
        # request's proposed values before approving it via direct PATCH. Every
        # other field only changes through the approve/reject actions, which also
        # apply the real side effects (RiskEntry mutation, notifications, audit
        # log) that a bare field-level PATCH would silently skip.
        read_only_fields = [
            'status', 'requested_by', 'reviewed_by', 'reviewed_at',
            'project', 'risk_entry', 'request_type', 'old_payload', 'review_comment',
            'current_level', 'last_stage_approved_by', 'last_stage_approved_at',
        ]

class EnterpriseRiskSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnterpriseRisk
        fields = '__all__'
        read_only_fields = ['risk_score']  # derived in EnterpriseRisk.save()


class PspApprovalStageSerializer(serializers.ModelSerializer):
    approvers = serializers.PrimaryKeyRelatedField(many=True, queryset=User.objects.filter(is_active=True))
    approver_details = serializers.SerializerMethodField()

    def get_approver_details(self, obj):
        return [{'id': u.id, 'username': u.username,
                 'full_name': f"{u.first_name} {u.last_name}".strip() or u.username}
                for u in obj.approvers.all()]

    class Meta:
        model = PspApprovalStage
        fields = ['id', 'order', 'label', 'sla_hours', 'tat_days', 'approvers', 'approver_details']
        read_only_fields = ['order']


class PspApprovalFlowSerializer(serializers.ModelSerializer):
    """stages / project_ids are replaced wholesale on write; list order is the sequence order."""
    stages = PspApprovalStageSerializer(many=True, required=False)
    project_ids = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Project.objects.filter(is_psp=True), required=False, source='projects')

    class Meta:
        model = PspApprovalFlow
        fields = ['id', 'name', 'stages', 'project_ids']

    def validate_stages(self, stages):
        if not stages:
            raise serializers.ValidationError('Add at least one approval stage.')
        for n, stage in enumerate(stages, start=1):
            if not stage['approvers']:
                raise serializers.ValidationError(f'Stage {n} needs at least one approver.')
            for user in stage['approvers']:
                from .portfolio import is_risk_analyst
                if is_risk_analyst(user):
                    raise serializers.ValidationError(f"{user.username} is a Risk Analyst and can't be an approver.")
                profile = getattr(user, 'profile', None)
                if not (user.is_superuser or (profile and profile.psp_access)):
                    raise serializers.ValidationError(f"{user.username} does not have PSP access.")
        return stages

    def validate_project_ids(self, projects):
        flow_id = self.instance.id if self.instance else None
        for project in projects:
            if project.psp_flow_id and project.psp_flow_id != flow_id:
                raise serializers.ValidationError(f"{project.code} already belongs to the flow '{project.psp_flow.name}'.")
        return projects

    def _save_related(self, flow, stages, projects):
        from django.db import transaction
        with transaction.atomic():
            if stages is not None:
                flow.stages.all().delete()
                for order, data in enumerate(stages, start=1):
                    stage = PspApprovalStage.objects.create(
                        flow=flow, order=order, label=data.get('label', ''),
                        sla_hours=data.get('sla_hours', 24), tat_days=data.get('tat_days', 1))
                    stage.approvers.set(data['approvers'])
            if projects is not None:
                Project.objects.filter(psp_flow=flow).exclude(id__in=[p.id for p in projects]).update(psp_flow=None)
                Project.objects.filter(id__in=[p.id for p in projects]).update(psp_flow=flow)

    def create(self, validated_data):
        stages = validated_data.pop('stages', None)
        projects = validated_data.pop('projects', None)
        flow = PspApprovalFlow.objects.create(**validated_data)
        self._save_related(flow, stages, projects)
        return flow

    def update(self, instance, validated_data):
        stages = validated_data.pop('stages', None)
        projects = validated_data.pop('projects', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        self._save_related(instance, stages, projects)
        return instance
