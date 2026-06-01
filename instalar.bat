@echo off
title Video Downloader — Instalar Dependencias e Compilar
color 0B
echo.
echo   ====================================================
echo   Video Downloader - Instalacao Automatizada
echo   ====================================================
echo.
echo   Este script ira preparar o aplicativo para execucao:
echo   1. Instalar as dependencias do Node.js (Express, etc)
echo   2. Compilar o aplicativo principal em VideoDownloader.exe
echo   3. Baixar os motores portateis (yt-dlp e FFmpeg)
echo.
echo   Pressione qualquer tecla para iniciar a preparacao...
pause > nul
echo.
echo   ----------------------------------------------------
echo   Passo 1/2: Instalando pacotes do Node.js...
echo   ----------------------------------------------------
call npm install
if %errorlevel% neq 0 (
    color 0C
    echo.
    echo   [ERRO] Falha ao instalar dependencias do Node.js.
    echo   Certifique-se de que o Node.js esta instalado em seu computador.
    echo.
    pause
    exit /b %errorlevel%
)
echo.
echo   [OK] Dependencias instaladas com sucesso.
echo.
echo   ----------------------------------------------------
echo   Passo 2/2: Compilando executavel e baixando motores...
echo   ----------------------------------------------------
call npm run build
if %errorlevel% neq 0 (
    color 0C
    echo.
    echo   [ERRO] Falha ao compilar o executavel.
    echo.
    pause
    exit /b %errorlevel%
)
echo.
echo   ====================================================
echo   Instalacao concluida com sucesso!
echo   ====================================================
echo.
echo   Os arquivos abaixo foram gerados na pasta raiz:
echo   - VideoDownloader.exe (Clique duas vezes para iniciar o aplicativo)
echo   - yt-dlp.exe
echo   - ffmpeg.exe
echo   - ffprobe.exe
echo.
echo   Pressione qualquer tecla para sair...
pause > nul
