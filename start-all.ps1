# AI DevOps Agent launcher script
Write-Host "Starting AI DevOps Agent..." -ForegroundColor Cyan

# Check Python backend venv
$pythonExe = ".\backend\.venv\Scripts\python.exe"
if (-not (Test-Path $pythonExe)) {
    Write-Host "Backend venv not found. Creating..." -ForegroundColor Yellow
    python -m venv backend\.venv
    & ".\backend\.venv\Scripts\pip.exe" install -r backend\requirements.txt
}

Write-Host "Launching Backend (FastAPI on http://127.0.0.1:8000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; Write-Host 'FastAPI Backend' -ForegroundColor Green; & '$PSScriptRoot\backend\.venv\Scripts\python.exe' -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload"

Write-Host "Launching Frontend (Vite on http://localhost:5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\frontend'; Write-Host 'Vite Frontend' -ForegroundColor Green; npm run dev"

Write-Host "`nBoth services launched!" -ForegroundColor Cyan
Write-Host "Frontend: http://localhost:5173" -ForegroundColor White
Write-Host "Backend Docs: http://127.0.0.1:8000/docs`n" -ForegroundColor White
