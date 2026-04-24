from rest_framework import permissions

class IsControlGroupOrOwner(permissions.BasePermission):
    """
    Custom permission to only allow Control Group to see everything,
    and HODs to only see their own data.
    """
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        # Control Group sees everything
        if request.user.groups.filter(name='Control Group').exists() or request.user.is_superuser:
            return True
        
        # HODs only see their own data
        if isinstance(obj, RiskEntry):
            return obj.hod_spoc == request.user
        
        # For Projects, we might need a different logic or just allow authenticated read
        return True
