@echo off
setlocal
set "SMARTPRINT_DB_PATH=%LOCALAPPDATA%\SmartPrint\data\smartprint.db"
set "SMARTPRINT_DB_URL=file:%SMARTPRINT_DB_PATH:\=/%"
if exist "%LOCALAPPDATA%\SmartPrint\station-config.cmd" call "%LOCALAPPDATA%\SmartPrint\station-config.cmd"
set "ELECTRON_RUN_AS_NODE="
pushd "%~dp0apps\desktop"
start "" "node_modules\electron\dist\electron.exe" . --manage-web
popd
