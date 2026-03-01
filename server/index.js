require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI;
const DB = 'chatapp';

let db;

async function connect() {
  const client = await MongoClient.connect(URI);
  db = client.db(DB);
  console.log('MongoDB connected');
}

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3000" style="color:#ffd700">localhost:3000</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', async (req, res) => {
  try {
    const usersCount = await db.collection('users').countDocuments();
    const sessionsCount = await db.collection('sessions').countDocuments();
    res.json({ usersCount, sessionsCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users ────────────────────────────────────────────────────────────────────

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, email } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    await db.collection('users').insertOne({
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: req.body.firstName ? String(req.body.firstName).trim() : null,
      lastName: req.body.lastName ? String(req.body.lastName).trim() : null,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || null,
      lastName: user.lastName || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await db
      .collection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: s._id.toString(),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await db.collection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: result.insertedId.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await db.collection('sessions').deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', async (req, res) => {
  try {
    const { title } = req.body;
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube Channel Download ─────────────────────────────────────────────────

const YOUTUBE_API_KEY = process.env.REACT_APP_YOUTUBE_API_KEY || process.env.YOUTUBE_API_KEY;
const YOUTUBE_BASE = 'https://www.googleapis.com/youtube/v3';

function parseChannelUrl(url) {
  const u = String(url || '').trim();
  // https://www.youtube.com/@veritasium or https://youtube.com/@veritasium
  const handleMatch = u.match(/youtube\.com\/@([a-zA-Z0-9_-]+)/);
  if (handleMatch) return { type: 'handle', value: handleMatch[1] };
  // https://www.youtube.com/channel/UCxxxx
  const channelMatch = u.match(/youtube\.com\/channel\/([a-zA-Z0-9_-]+)/);
  if (channelMatch) return { type: 'channelId', value: channelMatch[1] };
  return null;
}

async function getChannelId(identifier) {
  if (identifier.type === 'channelId') return identifier.value;
  const res = await fetch(
    `${YOUTUBE_BASE}/channels?part=id&forHandle=${identifier.value}&key=${YOUTUBE_API_KEY}`
  );
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'YouTube API error');
  const channel = data.items?.[0];
  if (!channel) throw new Error('Channel not found');
  return channel.id;
}

async function getUploadsPlaylistId(channelId) {
  const res = await fetch(
    `${YOUTUBE_BASE}/channels?part=contentDetails&id=${channelId}&key=${YOUTUBE_API_KEY}`
  );
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'YouTube API error');
  const playlistId = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!playlistId) throw new Error('No uploads playlist found');
  return playlistId;
}

async function getVideoIdsFromPlaylist(playlistId, maxVideos) {
  const videoIds = [];
  let pageToken = '';
  while (videoIds.length < maxVideos) {
    const url = `${YOUTUBE_BASE}/playlistItems?part=contentDetails&playlistId=${playlistId}&maxResults=50&pageToken=${pageToken}&key=${YOUTUBE_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || 'YouTube API error');
    const items = data.items || [];
    for (const item of items) {
      const vid = item.contentDetails?.videoId;
      if (vid) videoIds.push(vid);
      if (videoIds.length >= maxVideos) break;
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return videoIds.slice(0, maxVideos);
}

function parseDuration(duration) {
  // ISO 8601: PT1H2M10S
  const match = duration?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return duration || '';
  const h = parseInt(match[1] || 0, 10);
  const m = parseInt(match[2] || 0, 10);
  const s = parseInt(match[3] || 0, 10);
  const parts = [];
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (s) parts.push(`${s}s`);
  return parts.join(' ') || '0s';
}

async function fetchTranscript(videoId) {
  try {
    const { YoutubeTranscript } = await import('youtube-transcript');
    const transcript = await YoutubeTranscript.fetchTranscript(videoId);
    return transcript.map((t) => t.text).join(' ');
  } catch {
    return null;
  }
}

app.post('/api/youtube/channel-download', async (req, res) => {
  if (!YOUTUBE_API_KEY) {
    return res.status(500).json({ error: 'YouTube API key not configured. Set YOUTUBE_API_KEY or REACT_APP_YOUTUBE_API_KEY in .env' });
  }
  try {
    const { url, maxVideos = 10 } = req.body;
    const parsed = parseChannelUrl(url);
    if (!parsed) return res.status(400).json({ error: 'Invalid YouTube channel URL' });
    const max = Math.min(Math.max(1, parseInt(maxVideos, 10) || 10), 100);

    const channelId = await getChannelId(parsed);
    const playlistId = await getUploadsPlaylistId(channelId);
    const videoIds = await getVideoIdsFromPlaylist(playlistId, max);

    const videos = [];
    const total = videoIds.length;
    for (let i = 0; i < videoIds.length; i += 50) {
      const chunk = videoIds.slice(i, i + 50);
      const ids = chunk.join(',');
      const res2 = await fetch(
        `${YOUTUBE_BASE}/videos?part=snippet,contentDetails,statistics&id=${ids}&key=${YOUTUBE_API_KEY}`
      );
      const data = await res2.json();
      if (data.error) throw new Error(data.error.message || 'YouTube API error');
      for (const v of data.items || []) {
        const videoId = v.id;
        const snippet = v.snippet || {};
        const stats = v.statistics || {};
        const contentDetails = v.contentDetails || {};
        const thumb = snippet.thumbnails?.high || snippet.thumbnails?.medium || snippet.thumbnails?.default;
        const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const video = {
          video_id: videoId,
          title: snippet.title || '',
          description: snippet.description || '',
          duration: parseDuration(contentDetails.duration),
          duration_raw: contentDetails.duration || '',
          release_date: snippet.publishedAt || '',
          view_count: parseInt(stats.viewCount || 0, 10),
          like_count: parseInt(stats.likeCount || 0, 10),
          comment_count: parseInt(stats.commentCount || 0, 10),
          video_url: videoUrl,
          thumbnail_url: thumb?.url || '',
        };
        videos.push(video);
      }
    }

    // Fetch transcripts (optional, one at a time to avoid rate limits)
    for (let i = 0; i < videos.length; i++) {
      const transcript = await fetchTranscript(videos[i].video_id);
      videos[i].transcript = transcript;
    }

    res.json({ ok: true, videos, channelId });
  } catch (err) {
    console.error('[YouTube download]', err);
    res.status(500).json({ error: err.message || 'Failed to download channel data' });
  }
});

// Streaming endpoint with progress (Server-Sent Events)
app.post('/api/youtube/channel-download-stream', async (req, res) => {
  if (!YOUTUBE_API_KEY) {
    return res.status(500).json({ error: 'YouTube API key not configured' });
  }
  const { url, maxVideos: maxVideosParam } = req.body || {};
  const maxVideos = Math.min(Math.max(1, parseInt(maxVideosParam, 10) || 10), 100);
  const parsed = parseChannelUrl(url);
  if (!parsed) {
    return res.status(400).json({ error: 'Invalid YouTube channel URL' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    send({ type: 'progress', percent: 5, message: 'Resolving channel...' });
    const channelId = await getChannelId(parsed);
    send({ type: 'progress', percent: 15, message: 'Fetching video list...' });
    const playlistId = await getUploadsPlaylistId(channelId);
    const videoIds = await getVideoIdsFromPlaylist(playlistId, maxVideos);
    send({ type: 'progress', percent: 25, message: `Found ${videoIds.length} videos...` });

    const videos = [];
    const total = videoIds.length;
    for (let i = 0; i < videoIds.length; i += 50) {
      const chunk = videoIds.slice(i, i + 50);
      const ids = chunk.join(',');
      const pct = 25 + Math.floor((i / total) * 50);
      send({ type: 'progress', percent: pct, message: `Fetching metadata (${videos.length + chunk.length}/${total})...` });
      const res2 = await fetch(
        `${YOUTUBE_BASE}/videos?part=snippet,contentDetails,statistics&id=${ids}&key=${YOUTUBE_API_KEY}`
      );
      const data = await res2.json();
      if (data.error) throw new Error(data.error.message || 'YouTube API error');
      for (const v of data.items || []) {
        const videoId = v.id;
        const snippet = v.snippet || {};
        const stats = v.statistics || {};
        const contentDetails = v.contentDetails || {};
        const thumb = snippet.thumbnails?.high || snippet.thumbnails?.medium || snippet.thumbnails?.default;
        const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
        videos.push({
          video_id: videoId,
          title: snippet.title || '',
          description: snippet.description || '',
          duration: parseDuration(contentDetails.duration),
          duration_raw: contentDetails.duration || '',
          release_date: snippet.publishedAt || '',
          view_count: parseInt(stats.viewCount || 0, 10),
          like_count: parseInt(stats.likeCount || 0, 10),
          comment_count: parseInt(stats.commentCount || 0, 10),
          video_url: videoUrl,
          thumbnail_url: thumb?.url || '',
          transcript: null,
        });
      }
    }

    send({ type: 'progress', percent: 75, message: 'Fetching transcripts...' });
    for (let i = 0; i < videos.length; i++) {
      const pct = 75 + Math.floor(((i + 1) / videos.length) * 25);
      send({ type: 'progress', percent: pct, message: `Transcript ${i + 1}/${videos.length}...` });
      videos[i].transcript = await fetchTranscript(videos[i].video_id);
    }

    send({ type: 'complete', videos, channelId });
  } catch (err) {
    console.error('[YouTube download]', err);
    send({ type: 'error', error: err.message });
  } finally {
    res.end();
  }
});

// ── Image Generation (Imagen / placeholder) ──────────────────────────────────

app.post('/api/generate-image', async (req, res) => {
  try {
    const { prompt, anchorImageBase64, anchorImageMimeType } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt is required' });
    }

    // Try Google AI Imagen API (generativelanguage.googleapis.com)
    const geminiKey = process.env.REACT_APP_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    if (geminiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:generateImages?key=${geminiKey}`;
        const body = { prompt, numberOfImages: 1 };
        if (anchorImageBase64) {
          body.referenceImages = [{ imageBytes: anchorImageBase64 }];
        }
        const imgRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const imgData = await imgRes.json();
        if (imgData.generatedImages?.[0]?.image?.imageBytes) {
          return res.json({
            imageBase64: imgData.generatedImages[0].image.imageBytes,
            mimeType: 'image/png',
          });
        }
        if (imgData.error) {
          console.warn('[Imagen]', imgData.error.message);
        }
      } catch (e) {
        console.warn('[Imagen]', e.message);
      }
    }

    // Fallback: minimal 1x1 PNG placeholder (user must configure Imagen for real generation)
    const base64Placeholder = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    return res.json({ imageBase64: base64Placeholder, mimeType: 'image/png' });
  } catch (err) {
    console.error('[generate-image]', err);
    res.status(500).json({ error: err.message || 'Image generation failed' });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await db
      .collection('sessions')
      .findOne({ _id: new ObjectId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

connect()
  .then(() => {
    app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
