@echo off
chcp 65001 >nul
echo Starting Buffett 2.0...

set "ROOT=%~dp0"
if not exist "%ROOT%backend\.venv" (
    echo Creating Python 3.12 environment...
    py -3.12 -m venv "%ROOT%backend\.venv"
    if errorlevel 1 goto :python_missing
)

start "Buffett backend" cmd /k "cd /d %ROOT%backend && .venv\Scripts\activate.bat && pip install -r requirements.txt && uvicorn app.main:app --reload"
start "Buffett frontend" cmd /k "cd /d %ROOT%frontend && npm install && npm run dev"

echo Both parts are starting. Open http://127.0.0.1:5173
pause
exit /b 0

:python_missing
echo Python 3.12 not found. Install it from https://www.python.org/downloads/ and run start.bat again.
pause
exit /b 1
