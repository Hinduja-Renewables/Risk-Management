import pytest
from django.contrib.auth.models import User, Group
from risk.models import Project, RiskEntry
from rest_framework.test import APIClient

@pytest.fixture
def api_client():
    return APIClient()

@pytest.fixture
def hod_a(db):
    user = User.objects.create_user(username='hod_a', password='password')
    return user

@pytest.fixture
def hod_b(db):
    user = User.objects.create_user(username='hod_b', password='password')
    return user

@pytest.fixture
def control_user(db):
    user = User.objects.create_user(username='control', password='password')
    group, _ = Group.objects.get_or_create(name='Control Group')
    user.groups.add(group)
    return user

@pytest.fixture
def project(db):
    return Project.objects.create(name='Project 1', department='Finance')

@pytest.mark.django_db
def test_risk_score_calculation(project, hod_a):
    risk = RiskEntry.objects.create(
        project=project,
        hod_spoc=hod_a,
        risk_title='Test Risk',
        impact_score=4,
        probability_score=3
    )
    assert risk.risk_score == 12

@pytest.mark.django_db
def test_hod_isolation(api_client, hod_a, hod_b, project):
    # HOD A creates a risk
    risk_a = RiskEntry.objects.create(
        project=project,
        hod_spoc=hod_a,
        risk_title='Risk A',
        impact_score=4,
        probability_score=3
    )
    
    # HOD B creates a risk
    risk_b = RiskEntry.objects.create(
        project=project,
        hod_spoc=hod_b,
        risk_title='Risk B',
        impact_score=2,
        probability_score=2
    )
    
    # HOD A should only see Risk A
    api_client.force_authenticate(user=hod_a)
    response = api_client.get('/api/risks/')
    assert response.status_code == 200
    assert len(response.data) == 1
    assert response.data[0]['risk_title'] == 'Risk A'
    
    # HOD B should only see Risk B
    api_client.force_authenticate(user=hod_b)
    response = api_client.get('/api/risks/')
    assert response.status_code == 200
    assert len(response.data) == 1
    assert response.data[0]['risk_title'] == 'Risk B'

@pytest.mark.django_db
def test_control_group_visibility(api_client, control_user, hod_a, hod_b, project):
    RiskEntry.objects.create(project=project, hod_spoc=hod_a, risk_title='Risk A', impact_score=1, probability_score=1)
    RiskEntry.objects.create(project=project, hod_spoc=hod_b, risk_title='Risk B', impact_score=1, probability_score=1)
    
    # Control Group should see both
    api_client.force_authenticate(user=control_user)
    response = api_client.get('/api/risks/')
    assert response.status_code == 200
    assert len(response.data) == 2
