from rest_framework import serializers
from .models import Project, RiskEntry
from django.contrib.auth.models import User

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name']

class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = '__all__'

class RiskEntrySerializer(serializers.ModelSerializer):
    hod_spoc_details = UserSerializer(source='hod_spoc', read_only=True)
    project_details = ProjectSerializer(source='project', read_only=True)
    
    class Meta:
        model = RiskEntry
        fields = '__all__'
        read_only_fields = ['risk_score', 'captured_at', 'hod_spoc']

    def create(self, validated_data):
        # Automatically assign the current user as HOD/SPOC
        validated_data['hod_spoc'] = self.context['request'].user
        return super().create(validated_data)
