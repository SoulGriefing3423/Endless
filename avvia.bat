@echo off
chcp 65001 >nul
title Endless Bot
cd /d "%~dp0"

where node >nul 2>nul || (echo [X] Node.js non installato: scaricalo da https://nodejs.org ^(versione LTS^) & pause & exit /b)
where git  >nul 2>nul || (echo [X] Git non installato: scaricalo da https://git-scm.com/download/win & pause & exit /b)

if not exist .env (
  echo === Prima configurazione ===
  set /p TOKEN=Incolla il DISCORD_TOKEN e premi Invio: 
  set /p CLIENT=Incolla il CLIENT_ID ^(Application ID^): 
  set /p GUILD=Incolla il GUILD_ID ^(ID del server^): 
  setlocal EnableDelayedExpansion
  > .env echo DISCORD_TOKEN=!TOKEN!
  >> .env echo CLIENT_ID=!CLIENT!
  >> .env echo GUILD_ID=!GUILD!
  endlocal
  echo.
  call npm run --silent invite
  echo Invita il bot con il link qui sopra, poi premi un tasto per continuare.
  pause >nul
)

echo === Scarico gli aggiornamenti ===
git pull --ff-only
call npm install --no-audit --no-fund --loglevel=error

:loop
echo === Avvio il bot (chiudi questa finestra per spegnerlo) ===
call npm start
echo Il bot si e' fermato, lo riavvio tra 5 secondi...
timeout /t 5 >nul
goto loop
