from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Avg, Count
from .models import (
    Department, Role, UserProfile, Project, 
    RiskCategory, SubRisk, RiskEntry, RiskSnapshot, AuditLog
)
from .serializers import (
    DepartmentSerializer, RoleSerializer, UserProfileSerializer,
    ProjectSerializer, RiskCategorySerializer, SubRiskSerializer,
    RiskEntrySerializer, RiskSnapshotSerializer, UserSerializer,
    AuditLogSerializer
)
from .permissions import HasModuleAccess, HasColumnAccess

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

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        if self.request.user.is_superuser:
            return AuditLog.objects.all()
        return AuditLog.objects.filter(user=self.request.user)

class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [permissions.IsAuthenticated]

class RoleViewSet(viewsets.ModelViewSet):
    queryset = Role.objects.all()
    serializer_class = RoleSerializer
    permission_classes = [permissions.IsAuthenticated]

class ProjectViewSet(viewsets.ModelViewSet):
    queryset = Project.objects.all()
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        project = serializer.save()
        create_audit_log(self.request.user, "CREATE", "Project", f"Created project: {project.name}", self.request)

    def perform_update(self, serializer):
        project = serializer.save()
        create_audit_log(self.request.user, "UPDATE", "Project", f"Updated project: {project.name}", self.request)
    
    def perform_destroy(self, instance):
        name = instance.name
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Project", f"Deleted project: {name}", self.request)

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Project.objects.all()
        return Project.objects.filter(assigned_users__user=user)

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
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['project', 'sub_risk__category']

    def get_queryset(self):
        user = self.request.user
        qs = RiskEntry.objects.all()
        project_id = self.request.query_params.get('project')
        
        if not user.is_superuser:
            qs = qs.filter(project__assigned_users__user=user)
            
        if project_id:
            qs = qs.filter(project_id=project_id)
            
        return qs

    def perform_create(self, serializer):
        risk = serializer.save(updated_by=self.request.user)
        create_audit_log(self.request.user, "CREATE", "Risk", f"Added risk for project {risk.project.code}: {risk.sub_risk.name}", self.request)

    def perform_update(self, serializer):
        risk = serializer.save(updated_by=self.request.user)
        create_audit_log(self.request.user, "UPDATE", "Risk", f"Updated risk for project {risk.project.code}: {risk.sub_risk.name}", self.request)
    
    def perform_destroy(self, instance):
        details = f"Deleted risk for project {instance.project.code}: {instance.sub_risk.name}"
        instance.delete()
        create_audit_log(self.request.user, "DELETE", "Risk", details, self.request)

class UserProfileViewSet(viewsets.ModelViewSet):
    queryset = UserProfile.objects.all()
    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    @action(detail=False, methods=['get', 'patch'])
    def me(self, request):
        profile = UserProfile.objects.get(user=request.user)
        if request.method == 'PATCH':
            serializer = self.get_serializer(profile, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)
        serializer = self.get_serializer(profile)
        return Response(serializer.data)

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

class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [permissions.IsAuthenticated]

    def list(self, request):
        user = request.user
        projects = Project.objects.all()
        if not user.is_superuser:
            projects = projects.filter(assigned_users__user=user)

        # Portfolio Summary Table Data
        portfolio_summary = []
        for p in projects:
            entries = p.risk_entries.all()
            avg_score = entries.aggregate(Avg('risk_score'))['risk_score__avg'] or 0
            high_count = entries.filter(risk_score__gte=15).count()
            med_count = entries.filter(risk_score__lt=15, risk_score__gte=8).count()
            
            # Simple rating logic
            rating = 'Low'
            if avg_score >= 15: rating = 'Critical'
            elif avg_score >= 10: rating = 'High'
            elif avg_score >= 5: rating = 'Medium'

            portfolio_summary.append({
                'id': p.id,
                'name': p.name,
                'stage': p.stage,
                'avg_score': round(float(avg_score), 2),
                'rating': rating,
                'high_count': high_count,
                'med_count': med_count
            })

        # Category Intensity Data
        categories = RiskCategory.objects.all()
        category_intensity = []
        for cat in categories:
            entries = RiskEntry.objects.filter(sub_risk__category=cat)
            if not user.is_superuser:
                entries = entries.filter(project__assigned_users__user=user)
            
            avg_score = entries.aggregate(Avg('risk_score'))['risk_score__avg'] or 0
            exposed_projects = entries.values('project').distinct().count()
            
            category_intensity.append({
                'name': cat.name,
                'avg_score': round(float(avg_score), 2),
                'intensity': 'High' if avg_score > 3 else 'Medium' if avg_score > 1.5 else 'Low',
                'exposed_projects': exposed_projects
            })

        return Response({
            'portfolio_summary': portfolio_summary,
            'category_intensity': category_intensity
        })
