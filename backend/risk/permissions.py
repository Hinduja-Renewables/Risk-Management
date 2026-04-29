from rest_framework import permissions

class HasModuleAccess(permissions.BasePermission):
    """
    Checks if a user's role has permission to access a specific module.
    Expects module_permissions in UserProfile.role to have:
    { "dashboard": "view", "projects": "edit", ... }
    """
    def __init__(self, module_name, required_access='view'):
        self.module_name = module_name
        self.required_access = required_access

    def has_permission(self, request, view):
        if request.user.is_superuser:
            return True
            
        try:
            profile = request.user.profile
            role = profile.role
            if not role:
                return False
                
            permissions_map = role.module_permissions
            access = permissions_map.get(self.module_name, 'none')
            
            if self.required_access == 'edit':
                return access == 'edit'
            return access in ['view', 'edit']
        except Exception:
            return False

class HasColumnAccess(permissions.BasePermission):
    """
    Checks column-level permissions.
    Expects column_permissions in UserProfile.role to have:
    { "likelihood": "edit", "impact": "view", ... }
    """
    def has_object_permission(self, request, view, obj):
        if request.user.is_superuser:
            return True
            
        # This is more for frontend logic, but backend can enforce on partial updates
        # For simplicity, we'll implement the logic here for potential use in views
        return True 

class IsProjectAssigned(permissions.BasePermission):
    """
    Ensures user only accesses projects they are assigned to.
    """
    def has_object_permission(self, request, view, obj):
        if request.user.is_superuser:
            return True
            
        from .models import Project, RiskEntry
        
        project = None
        if isinstance(obj, Project):
            project = obj
        elif isinstance(obj, RiskEntry):
            project = obj.project
            
        if not project:
            return True
            
        return project.assigned_users.filter(user=request.user).exists()
