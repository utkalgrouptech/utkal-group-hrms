@echo off
rem Starts MongoDB, the API (port 5000) and the web app (port 5173), each in its own window.
rem Close those windows to stop everything.
set "MONGO=%USERPROFILE%\mongodb"
start "HRMS MongoDB" "%MONGO%\bin\mongod.exe" --dbpath "%MONGO%\data" --bind_ip 127.0.0.1 --port 27017
start "HRMS API" /D "%~dp0server" cmd /k npm run dev
start "HRMS Web" /D "%~dp0." cmd /k npm run dev
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
