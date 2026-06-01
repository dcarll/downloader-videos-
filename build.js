/**
 * Build script — Packages VideoDownloader into a portable folder.
 *
 * Creates: dist/VideoDownloader/
 *   ├── VideoDownloader.exe   (Node app compiled by pkg)
 *   ├── yt-dlp.exe            (downloaded from GitHub)
 *   ├── ffmpeg.exe            (downloaded from GitHub)
 *   └── downloads/            (created at runtime)
 *
 * Usage:  node build.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { createWriteStream, mkdirSync, existsSync } = fs;

const DIST_DIR = path.join(__dirname, 'dist', 'VideoDownloader');
const YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
const FFMPEG_URL = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip';

// ─── Helpers ────────────────────────────────────────────────────────────────
function log(msg) {
  console.log(`  \x1b[36m▸\x1b[0m ${msg}`);
}

function success(msg) {
  console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
}

function warn(msg) {
  console.log(`  \x1b[33m⚠\x1b[0m ${msg}`);
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const follow = (url) => {
      https.get(url, { headers: { 'User-Agent': 'VideoDownloader-Build/1.0' } }, (res) => {
        // Follow redirects
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return follow(res.headers.location);
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
          return;
        }

        const total = parseInt(res.headers['content-length'] || '0', 10);
        let downloaded = 0;

        const file = createWriteStream(dest);
        res.on('data', (chunk) => {
          downloaded += chunk.length;
          if (total > 0) {
            const pct = ((downloaded / total) * 100).toFixed(1);
            process.stdout.write(`\r  \x1b[36m▸\x1b[0m Downloading... ${pct}% (${(downloaded / 1048576).toFixed(1)} MB)`);
          }
        });
        res.pipe(file);
        file.on('finish', () => {
          file.close();
          process.stdout.write('\n');
          resolve();
        });
        file.on('error', reject);
      }).on('error', reject);
    };
    follow(url);
  });
}

// ─── Main ───────────────────────────────────────────────────────────────────
async function build() {
  console.log('\n  \x1b[1m\x1b[35m⚡ VideoDownloader — Build\x1b[0m\n');

  // 1. Clean & create dist dir
  if (!existsSync(DIST_DIR)) {
    mkdirSync(DIST_DIR, { recursive: true });
  }
  const mainExe = path.join(DIST_DIR, 'VideoDownloader.exe');
  if (existsSync(mainExe)) {
    fs.unlinkSync(mainExe);
  }
  const downloadsDir = path.join(DIST_DIR, 'downloads');
  if (!existsSync(downloadsDir)) {
    mkdirSync(downloadsDir, { recursive: true });
  }
  success('Prepared dist/VideoDownloader/');

  // 2. Compile with pkg
  log('Compiling Node.js app with pkg (this may take a minute)...');
  try {
    execSync(
      `npx -y pkg . --target node18-win-x64 --output "${path.join(DIST_DIR, 'VideoDownloader.exe')}"`,
      { stdio: 'inherit', cwd: __dirname }
    );
    success('Compiled VideoDownloader.exe');
  } catch (err) {
    console.error('\n  \x1b[31m✗ pkg compilation failed.\x1b[0m');
    console.error('    Make sure you have internet access for pkg to download the Node.js base binary.');
    process.exit(1);
  }

  // 3. Download yt-dlp.exe
  const ytdlpDest = path.join(DIST_DIR, 'yt-dlp.exe');
  if (existsSync(ytdlpDest)) {
    success('yt-dlp.exe already exists, skipping');
  } else {
    log('Downloading yt-dlp.exe from GitHub...');
    try {
      await downloadFile(YTDLP_URL, ytdlpDest);
      success('Downloaded yt-dlp.exe');
    } catch (err) {
      warn(`Failed to download yt-dlp.exe: ${err.message}`);
      warn('You can download it manually from: https://github.com/yt-dlp/yt-dlp/releases');
      warn(`Place it in: ${DIST_DIR}`);
    }
  }

  // 4. Download ffmpeg
  const ffmpegDest = path.join(DIST_DIR, 'ffmpeg.exe');
  if (existsSync(ffmpegDest)) {
    success('ffmpeg.exe already exists, skipping');
  } else {
    log('Downloading ffmpeg (this is a large file ~80MB)...');
    const zipPath = path.join(DIST_DIR, '_ffmpeg.zip');
    try {
      await downloadFile(FFMPEG_URL, zipPath);
      success('Downloaded ffmpeg archive');

      // Extract ffmpeg.exe using PowerShell
      log('Extracting ffmpeg.exe from archive...');
      execSync(
        `powershell -Command "` +
        `Add-Type -AssemblyName System.IO.Compression.FileSystem; ` +
        `$zip = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/\\/g, '\\\\')}'); ` +
        `$entry = $zip.Entries | Where-Object { $_.FullName -like '*/bin/ffmpeg.exe' } | Select-Object -First 1; ` +
        `if ($entry) { ` +
        `  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, '${ffmpegDest.replace(/\\/g, '\\\\')}', $true); ` +
        `  Write-Host 'Extracted ffmpeg.exe' ` +
        `} else { Write-Host 'ffmpeg.exe not found in archive' }; ` +
        `$zip.Dispose()"`,
        { stdio: 'inherit', cwd: DIST_DIR }
      );

      // Also extract ffprobe.exe if available
      const ffprobeDest = path.join(DIST_DIR, 'ffprobe.exe');
      try {
        execSync(
          `powershell -Command "` +
          `Add-Type -AssemblyName System.IO.Compression.FileSystem; ` +
          `$zip = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/\\/g, '\\\\')}'); ` +
          `$entry = $zip.Entries | Where-Object { $_.FullName -like '*/bin/ffprobe.exe' } | Select-Object -First 1; ` +
          `if ($entry) { ` +
          `  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, '${ffprobeDest.replace(/\\/g, '\\\\')}', $true); ` +
          `  Write-Host 'Extracted ffprobe.exe' ` +
          `}; ` +
          `$zip.Dispose()"`,
          { stdio: 'inherit', cwd: DIST_DIR }
        );
      } catch { /* ffprobe is optional */ }

      // Clean up zip
      fs.unlinkSync(zipPath);
      success('Extracted ffmpeg binaries');
    } catch (err) {
      warn(`Failed to download/extract ffmpeg: ${err.message}`);
      warn('You can download it manually from: https://www.gyan.dev/ffmpeg/builds/');
      warn(`Place ffmpeg.exe in: ${DIST_DIR}`);
      // Clean up partial zip
      if (existsSync(zipPath)) fs.unlinkSync(zipPath);
    }
  }

  // 4.5. Copy files to main directory
  log('Copying executables to main directory...');
  const filesToCopy = ['VideoDownloader.exe', 'yt-dlp.exe', 'ffmpeg.exe', 'ffprobe.exe'];
  for (const f of filesToCopy) {
    const src = path.join(DIST_DIR, f);
    const dest = path.join(__dirname, f);
    if (existsSync(src)) {
      fs.copyFileSync(src, dest);
      success(`Copied ${f} to main directory`);
    }
  }

  // Ensure main directory has downloads folder
  const mainDownloadsDir = path.join(__dirname, 'downloads');
  if (!existsSync(mainDownloadsDir)) {
    mkdirSync(mainDownloadsDir, { recursive: true });
  }

  // 5. Summary
  console.log('\n  \x1b[1m\x1b[32m✅ Build complete!\x1b[0m\n');
  console.log(`  Output folder: \x1b[4m${DIST_DIR}\x1b[0m\n`);
  console.log('  Contents:');

  const files = fs.readdirSync(DIST_DIR).filter(f => f !== 'downloads');
  for (const f of files) {
    const stat = fs.statSync(path.join(DIST_DIR, f));
    const size = (stat.size / 1048576).toFixed(1);
    console.log(`    ${f.padEnd(30)} ${size} MB`);
  }

  console.log(`\n  Just double-click \x1b[1mVideoDownloader.exe\x1b[0m to start!`);
  console.log('  It will open your browser automatically.\n');
}

build().catch(err => {
  console.error('\n  \x1b[31m✗ Build failed:\x1b[0m', err.message);
  process.exit(1);
});
