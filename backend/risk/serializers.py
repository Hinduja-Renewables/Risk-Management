from rest_framework import serializers
from django.contrib.auth.models import User
from .models import (
    Department, Role, UserProfile, Project, 
    RiskCategory, SubRisk, RiskEntry, RiskSnapshot, AuditLog
)

class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.ReadOnlyField(source='user.username')
    
    class Meta:
        model = AuditLog
        fields = '__all__'

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name']

class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = '__all__'

class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = '__all__'

class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = '__all__'

class UserProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    department_details = DepartmentSerializer(source='department', read_only=True)
    role_details = RoleSerializer(source='role', read_only=True)
    
    class Meta:
        model = UserProfile
        fields = '__all__'

class SubRiskSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubRisk
        fields = '__all__'

class RiskCategorySerializer(serializers.ModelSerializer):
    sub_risks = SubRiskSerializer(many=True, read_only=True)
    
    class Meta:
        model = RiskCategory
        fields = '__all__'

class RiskEntrySerializer(serializers.ModelSerializer):
    sub_risk_details = SubRiskSerializer(source='sub_risk', read_only=True)
    category_name = serializers.ReadOnlyField(source='sub_risk.category.name')
    category_color = serializers.ReadOnlyField(source='sub_risk.category.color_code')
    
    class Meta:
        model = RiskEntry
        fields = '__all__'
        read_only_fields = ['risk_score', 'updated_at', 'updated_by']

class RiskSnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = RiskSnapshot
        fields = '__all__'
