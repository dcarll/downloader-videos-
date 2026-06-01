const express = require('express');
const cors = require('cors');
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// ─── Portable / Packaged exe support ────────────────────────────────────────
const isPkg = typeof process.pkg !== 'undefined';
const appDir = isPkg ? path.dirname(process.execPath) : __dirname;
const DOWNLOADS_DIR = path.join(appDir, 'downloads');

// Ensure downloads directory exists
if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── yt-dlp spawn helper ────────────────────────────────────────────────────
function spawnYtDlp(args) {
  if (isPkg) {
    const ytdlpExe = path.join(appDir, 'yt-dlp.exe');
    const ffmpegExe = path.join(appDir, 'ffmpeg.exe');
    const extraArgs = [];
    if (fs.existsSync(ffmpegExe)) {
      extraArgs.push('--ffmpeg-location', appDir);
    }
    return spawn(ytdlpExe, [...extraArgs, ...args]);
  }
  return spawn('python', ['-m', 'yt_dlp', ...args]);
}

// ─── POST /api/info ─────────────────────────────────────────────────────────
// Extracts metadata + available quality list using yt-dlp --dump-json
app.post('/api/info', (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const proc = spawnYtDlp(['--dump-json', '--no-warnings', '--no-playlist', url]);

  let stdout = '';
  let stderr = '';

  proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
  proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  proc.on('close', (code) => {
    if (code !== 0) {
      console.error('[info] yt-dlp error:', stderr);
      return res.status(500).json({ error: stderr || 'Failed to fetch video info' });
    }
    try {
      const raw = JSON.parse(stdout);

      // ── Extract available video qualities ──
      const heightSet = new Set();
      for (const fmt of (raw.formats || [])) {
        if (fmt.height && fmt.vcodec && fmt.vcodec !== 'none') {
          heightSet.add(fmt.height);
        }
      }
      const qualities = Array.from(heightSet)
        .sort((a, b) => b - a)
        .map(h => ({
          height: h,
          label: h >= 2160 ? `${h}p 4K` : h >= 1440 ? `${h}p 2K` : `${h}p`,
        }));

      const info = {
        title: raw.title || raw.fulltitle || 'Unknown Title',
        thumbnail: raw.thumbnail || '',
        duration: raw.duration || 0,
        duration_string: raw.duration_string || formatDuration(raw.duration || 0),
        uploader: raw.uploader || raw.channel || '',
        extractor: raw.extractor_key || raw.extractor || '',
        webpage_url: raw.webpage_url || url,
        view_count: raw.view_count || null,
        like_count: raw.like_count || null,
        description: raw.description ? raw.description.substring(0, 200) : '',
        formats_available: (raw.formats || []).length,
        qualities,
      };
      res.json(info);
    } catch (e) {
      console.error('[info] JSON parse error:', e.message);
      res.status(500).json({ error: 'Failed to parse video metadata' });
    }
  });

  proc.on('error', (err) => {
    console.error('[info] spawn error:', err.message);
    res.status(500).json({ error: 'yt-dlp not found. Make sure it is installed and in PATH.' });
  });
});

// ─── GET /api/download ──────────────────────────────────────────────────────
// Downloads the video using yt-dlp and streams progress via SSE
app.get('/api/download', (req, res) => {
  const { url, quality } = req.query;
  if (!url) {
    res.status(400).json({ error: 'URL is required' });
    return;
  }

  // SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Build yt-dlp arguments based on quality preference
  let formatArgs = [];
  let outputTemplate = path.join(DOWNLOADS_DIR, '%(title)s.%(ext)s');

  if (quality.startsWith('audio-') || quality === 'audio') {
    const bitrate = quality.includes('-') ? quality.split('-')[1] : '320';
    formatArgs = ['-x', '--audio-format', 'mp3', '--audio-quality', `${bitrate}K`];
  } else if (quality === 'best') {
    formatArgs = ['-f', 'bestvideo+bestaudio/best', '--merge-output-format', 'mp4'];
  } else {
    // quality is a height value like "1080", "720", etc.
    const height = parseInt(quality, 10);
    if (height > 0) {
      formatArgs = [
        '-f', `bestvideo[height<=${height}]+bestaudio/best[height<=${height}]`,
        '--merge-output-format', 'mp4',
      ];
    } else {
      formatArgs = ['-f', 'bestvideo+bestaudio/best', '--merge-output-format', 'mp4'];
    }
  }

  const args = [
    ...formatArgs,
    '--newline',
    '--no-warnings',
    '--no-playlist',
    '-o', outputTemplate,
    url,
  ];

  console.log(`[download] Starting: yt-dlp ${args.join(' ')}`);
  sendEvent('status', { stage: 'starting', message: 'Initializing download...' });

  const proc = spawnYtDlp(args);
  let lastFilePath = '';

  proc.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Progress line: [download]  45.2% of  120.55MiB at  12.34MiB/s ETA 00:08
      const progressMatch = trimmed.match(
        /\[download\]\s+([\d.]+)%\s+of\s+~?([\d.]+\w+)\s+at\s+([\d.]+\w+\/s)\s+ETA\s+([\d:]+)/
      );
      if (progressMatch) {
        sendEvent('progress', {
          percent: parseFloat(progressMatch[1]),
          size: progressMatch[2],
          speed: progressMatch[3],
          eta: progressMatch[4],
        });
        continue;
      }

      // Destination line: [download] Destination: /path/to/file.mp4
      const destMatch = trimmed.match(/\[download\]\s+Destination:\s+(.+)/);
      if (destMatch) {
        lastFilePath = destMatch[1].trim();
        sendEvent('status', { stage: 'downloading', message: `Downloading: ${path.basename(lastFilePath)}` });
        continue;
      }

      // Merger line
      if (trimmed.includes('[Merger]') || trimmed.includes('[ExtractAudio]')) {
        sendEvent('status', { stage: 'merging', message: 'Merging audio & video streams...' });
        continue;
      }

      // Already downloaded
      if (trimmed.includes('has already been downloaded')) {
        const alreadyMatch = trimmed.match(/\[download\]\s+(.+?)\s+has already been downloaded/);
        if (alreadyMatch) lastFilePath = alreadyMatch[1].trim();
        sendEvent('status', { stage: 'complete', message: 'File already downloaded.' });
        continue;
      }

      // 100%
      if (trimmed.includes('100%')) {
        sendEvent('progress', { percent: 100, size: '', speed: '', eta: '00:00' });
      }
    }
  });

  proc.stderr.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) {
      console.error('[download] stderr:', msg);
      sendEvent('error', { message: msg });
    }
  });

  proc.on('close', (code) => {
    if (code === 0) {
      let finalPath = lastFilePath;
      if (!finalPath || !fs.existsSync(finalPath)) {
        const files = fs.readdirSync(DOWNLOADS_DIR)
          .map(f => ({ name: f, time: fs.statSync(path.join(DOWNLOADS_DIR, f)).mtimeMs }))
          .sort((a, b) => b.time - a.time);
        if (files.length > 0) {
          finalPath = path.join(DOWNLOADS_DIR, files[0].name);
        }
      }
      sendEvent('complete', {
        message: 'Download complete!',
        filename: path.basename(finalPath),
        filepath: finalPath,
      });
    } else {
      sendEvent('error', { message: `yt-dlp exited with code ${code}` });
    }
    res.end();
  });

  proc.on('error', (err) => {
    console.error('[download] spawn error:', err.message);
    sendEvent('error', { message: 'yt-dlp not found. Make sure it is installed and in PATH.' });
    res.end();
  });

  req.on('close', () => {
    proc.kill('SIGTERM');
  });
});

// ─── POST /api/open-file ────────────────────────────────────────────────────
app.post('/api/open-file', (req, res) => {
  const { filepath } = req.body;
  if (!filepath) return res.status(400).json({ error: 'filepath is required' });

  const safePath = path.resolve(filepath);
  if (!safePath.startsWith(DOWNLOADS_DIR)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  exec(`start "" "${safePath}"`, (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// ─── POST /api/open-folder ──────────────────────────────────────────────────
app.post('/api/open-folder', (req, res) => {
  const { filepath } = req.body;

  if (filepath) {
    const safePath = path.resolve(filepath);
    if (!safePath.startsWith(DOWNLOADS_DIR)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    exec(`explorer /select,"${safePath}"`, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true });
    });
  } else {
    exec(`explorer "${DOWNLOADS_DIR}"`, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true });
    });
  }
});

// ─── Helper ─────────────────────────────────────────────────────────────────
function formatDuration(seconds) {
  if (!seconds) return '0:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ─── Start Server ───────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n  ⚡ Video Downloader running at http://localhost:${PORT}\n`);

  // Auto-open browser when running as packaged exe
  if (isPkg) {
    exec(`start http://localhost:${PORT}`);
  }
});
