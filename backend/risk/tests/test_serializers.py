from django.contrib.auth.models import User
from rest_framework.test import APITestCase
from rest_framework import status

from risk.models import Department, Role, UserProfile


class UserProfileSerializerCreateUpdateTest(APITestCase):
    """UserProfileSerializer.create/update used to hand-roll a get_field()
    closure that checked request.data then fell back to request.POST;
    DRF's request.data already normalizes JSON/form/multipart bodies, so a
    plain .get() is equivalent and this locks that behavior in."""

    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.role = Role.objects.create(name="Admin", department=self.dept, module_permissions={"all": "edit"})
        self.admin = User.objects.create_superuser(username="admin", password="password", email="a@a.com")
        self.client.force_authenticate(user=self.admin)

    def test_create_new_user_via_json(self):
        response = self.client.post('/api/profiles/', {
            'username': 'newbie',
            'email': 'newbie@example.com',
            'first_name': 'New',
            'last_name': 'Bie',
            'departments': [self.dept.id],
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        user = User.objects.get(username='newbie')
        self.assertEqual(user.email, 'newbie@example.com')
        self.assertEqual(user.first_name, 'New')

    def test_create_missing_username_is_rejected(self):
        response = self.client.post('/api/profiles/', {'email': 'x@x.com'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_update_changes_user_fields(self):
        target = User.objects.create_user(username="existing", password="password")
        profile = target.profile
        response = self.client.patch(f'/api/profiles/{profile.id}/', {
            'email': 'updated@example.com',
            'first_name': 'Updated',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        target.refresh_from_db()
        self.assertEqual(target.email, 'updated@example.com')
        self.assertEqual(target.first_name, 'Updated')

    def test_update_omitted_fields_are_left_unchanged(self):
        target = User.objects.create_user(username="existing2", password="password", first_name="Keep")
        profile = target.profile
        response = self.client.patch(f'/api/profiles/{profile.id}/', {'designation': 'Engineer'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        target.refresh_from_db()
        self.assertEqual(target.first_name, 'Keep')
        profile.refresh_from_db()
        self.assertEqual(profile.designation, 'Engineer')
