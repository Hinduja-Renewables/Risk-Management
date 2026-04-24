from rest_framework import viewsets, permissions
from .models import Project, RiskEntry
from .serializers import ProjectSerializer, RiskEntrySerializer
from .permissions import IsControlGroupOrOwner

class ProjectViewSet(viewsets.ModelViewSet):
    queryset = Project.objects.all()
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

class RiskEntryViewSet(viewsets.ModelViewSet):
    serializer_class = RiskEntrySerializer
    permission_classes = [IsControlGroupOrOwner]

    def get_queryset(self):
        user = self.request.user
        # Control Group or Superuser sees everything
        if user.is_superuser or user.groups.filter(name='Control Group').exists():
            return RiskEntry.objects.all()
        # HODs only see their own data
        return RiskEntry.objects.filter(hod_spoc=user)
