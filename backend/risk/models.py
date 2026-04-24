from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator, MaxValueValidator

class Project(models.Model):
    name = models.CharField(max_length=255)
    department = models.CharField(max_length=255)

    def __str__(self):
        return f"{self.name} ({self.department})"

class RiskEntry(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='risk_entries')
    hod_spoc = models.ForeignKey(User, on_delete=models.CASCADE, related_name='risk_entries')
    risk_title = models.CharField(max_length=255)
    description = models.TextField()
    impact_score = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    probability_score = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    risk_score = models.IntegerField(editable=False)
    captured_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        self.risk_score = self.impact_score * self.probability_score
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.risk_title} - {self.project.name}"
