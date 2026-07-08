from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from .views import (
    DepartmentViewSet, RoleViewSet, ProjectViewSet,
    RiskCategoryViewSet, SubRiskViewSet, RiskEntryViewSet,
    UserProfileViewSet, DashboardViewSet, AuditLogViewSet,
    AzureLoginView, NotificationSettingViewSet, NotificationTriggerViewSet, UserViewSet,
    ProjectAttachmentViewSet, CheckUserView, SetInitialPasswordView, DigiVerseCheckUserView,
    InAppNotificationViewSet, RiskChangeRequestViewSet, LoginView, EnterpriseRiskViewSet, LogoutView,
    ForgotPasswordView, ResetPasswordView, TestAssessmentOverdueEmailView, EscalationSettingViewSet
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
router.register(r'notification-settings', NotificationSettingViewSet)
router.register(r'notification-triggers', NotificationTriggerViewSet)
router.register(r'escalation-settings', EscalationSettingViewSet)
router.register(r'users', UserViewSet)
router.register(r'project-attachments', ProjectAttachmentViewSet)
router.register(r'in-app-notifications', InAppNotificationViewSet, basename='in_app_notification')
router.register(r'risk-change-requests', RiskChangeRequestViewSet, basename='risk_change_request')
router.register(r'enterprise-risks', EnterpriseRiskViewSet, basename='enterprise_risk')

urlpatterns = [
    path('', include(router.urls)),
    path('auth/login/', LoginView.as_view(), name='token_obtain_pair'),
    path('auth/logout/', LogoutView.as_view(), name='logout'),
    path('auth/azure-login/', AzureLoginView.as_view(), name='azure_login'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/check-user/', CheckUserView.as_view(), name='check_user'),
    path('auth/set-password/', SetInitialPasswordView.as_view(), name='set_password'),
    path('auth/forgot-password/', ForgotPasswordView.as_view(), name='forgot_password'),
    path('auth/reset-password/', ResetPasswordView.as_view(), name='reset_password'),
    path('digiverse/check-user/', DigiVerseCheckUserView.as_view(), name='digiverse_check_user'),
    path('test-assessment-overdue-email/', TestAssessmentOverdueEmailView.as_view(), name='test_assessment_overdue_email'),
]
