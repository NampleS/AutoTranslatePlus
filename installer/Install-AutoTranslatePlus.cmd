@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title AutoTranslatePlus 설치

echo.
echo   ====================================================
echo     AutoTranslatePlus  (BetterDiscord 플러그인) 설치
echo   ====================================================
echo.

if not exist "%APPDATA%\BetterDiscord" (
  echo   [!] BetterDiscord 가 설치되어 있지 않아요.
  echo       먼저 https://betterdiscord.app 에서 BetterDiscord 를 설치한 뒤
  echo       이 파일을 다시 실행해 주세요.
  echo.
  pause
  exit /b 1
)

set "DEST=%APPDATA%\BetterDiscord\plugins"
if not exist "%DEST%" mkdir "%DEST%"

echo   플러그인을 내려받는 중...  (잠깐만요)
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;" ^
  "$u='https://raw.githubusercontent.com/NampleS/AutoTranslatePlus/main/AutoTranslatePlus.plugin.js';" ^
  "$d=Join-Path $env:APPDATA 'BetterDiscord\plugins\AutoTranslatePlus.plugin.js';" ^
  "try { Invoke-WebRequest -Uri $u -OutFile $d -UseBasicParsing -ErrorAction Stop;" ^
  "  if ((Get-Item $d).Length -lt 5000) { throw '받은 파일이 너무 작아요.' };" ^
  "  Write-Host ('  설치 완료: ' + $d) -ForegroundColor Green }" ^
  "catch { Write-Host ('  [실패] ' + $_.Exception.Message) -ForegroundColor Red; exit 1 }"

if errorlevel 1 (
  echo.
  echo   내려받기에 실패했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.
  echo.
  pause
  exit /b 1
)

echo.
echo   ----------------------------------------------------
echo   다 됐어요!  이제 디스코드에서:
echo     1. 설정 → 플러그인(Plugins) 에서 AutoTranslatePlus 를 켜세요.
echo     2. 번역할 서버 아이콘을 우클릭 → "자동 번역 (서버 전체)"
echo     3. 무료 AI 번역을 쓰려면 플러그인 설정에서 Gemini 키를 넣으세요.
echo        (방법: https://github.com/NampleS/AutoTranslatePlus#설정하는-법)
echo.
echo   앞으로 새 버전이 나오면 플러그인이 알아서 업데이트돼요.
echo   ----------------------------------------------------
echo.
pause
exit /b 0
