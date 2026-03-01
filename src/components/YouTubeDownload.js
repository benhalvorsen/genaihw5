import { useState } from 'react';
import './YouTubeDownload.css';

const API = process.env.REACT_APP_API_URL || '';

export default function YouTubeDownload() {
  const [url, setUrl] = useState('https://www.youtube.com/@veritasium');
  const [maxVideos, setMaxVideos] = useState(10);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleDownloadFetch = async () => {
    setError('');
    setResult(null);
    setDownloading(true);
    setProgress(0);
    setProgressMessage('Starting...');

    try {
      const res = await fetch(`${API}/api/youtube/channel-download-stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, maxVideos }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || res.statusText);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'progress') {
                setProgress(data.percent);
                setProgressMessage(data.message || '');
              } else if (data.type === 'complete') {
                setProgress(100);
                setProgressMessage('Done!');
                setResult(data);
              } else if (data.type === 'error') {
                setError(data.error || 'Download failed');
              }
            } catch (e) {
              // ignore parse errors
            }
          }
        }
      }
    } catch (err) {
      setError(err.message || 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadClick = handleDownloadFetch;

  const downloadJson = () => {
    if (!result?.videos) return;
    const blob = new Blob([JSON.stringify({ videos: result.videos, channelId: result.channelId }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `youtube-channel-${result.channelId || 'data'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="youtube-download">
      <div className="youtube-download-card">
        <h1 className="youtube-download-title">YouTube Channel Download</h1>
        <p className="youtube-download-subtitle">
          Enter a YouTube channel URL to download video metadata
        </p>

        <div className="youtube-download-form">
          <input
            type="url"
            placeholder="https://www.youtube.com/@veritasium"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={downloading}
            className="youtube-download-input"
          />
          <div className="youtube-download-row">
            <label className="youtube-download-label">
              Max videos:
              <input
                type="number"
                min={1}
                max={100}
                value={maxVideos}
                onChange={(e) => setMaxVideos(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 10)))}
                disabled={downloading}
                className="youtube-download-num"
              />
            </label>
            <button
              onClick={handleDownloadClick}
              disabled={downloading}
              className="youtube-download-btn"
            >
              {downloading ? 'Downloading...' : 'Download Channel Data'}
            </button>
          </div>
        </div>

        {downloading && (
          <div className="youtube-download-progress-wrap">
            <div className="youtube-download-progress-bar">
              <div
                className="youtube-download-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="youtube-download-progress-msg">{progressMessage}</p>
          </div>
        )}

        {error && <p className="youtube-download-error">{error}</p>}

        {result?.videos && (
          <div className="youtube-download-result">
            <p className="youtube-download-success">
              Downloaded {result.videos.length} videos successfully!
            </p>
            <button onClick={downloadJson} className="youtube-download-json-btn">
              Download JSON
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
