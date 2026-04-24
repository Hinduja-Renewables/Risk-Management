Write-Host "🚀 Starting Full Test Suite..." -ForegroundColor Cyan

# 1. Backend Tests
Write-Host "`n📁 Running Backend Tests (Django/Pytest)..." -ForegroundColor Yellow
cd backend
python manage.py test
cd ..

# 2. Frontend Tests
Write-Host "`n📁 Running Frontend Tests (Vitest)..." -ForegroundColor Yellow
cd frontend
npm run test
cd ..

Write-Host "`n✅ All tests completed." -ForegroundColor Green
