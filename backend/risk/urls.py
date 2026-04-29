from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from .views import (
    DepartmentViewSet, RoleViewSet, ProjectViewSet,
    RiskCategoryViewSet, SubRiskViewSet, RiskEntryViewSet,
    UserProfileViewSet, DashboardViewSet, AuditLogViewSet
)

router = DefaultRouter()
router.register(r'departments', DepartmentViewSet)
router.register(r'roles', RoleViewSet)
router.register(r'projects', ProjectViewSet, basename='project')
router.register(r'risk-categories', RiskCategoryViewSet)
router.register(r'sub-risks', SubRiskViewSet)
router.register(r'risks', RiskEntryViewSet, basename='risk')
router.register(r'profiles', UserProfileViewSet)
router.register(r'dashboard', DashboardViewSet, basename='dashboard')
router.register(r'audit-logs', AuditLogViewSet, basename='auditlog')

urlpatterns = [
    path('', include(router.urls)),
    path('auth/login/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
]
