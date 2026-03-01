// ── YouTube Channel JSON Tools ───────────────────────────────────────────────
// Tools for analyzing YouTube channel data loaded as JSON.

const API = process.env.REACT_APP_API_URL || '';

export const YOUTUBE_TOOL_DECLARATIONS = [
  {
    name: 'generateImage',
    description:
      'Generate an image from a text prompt and an optional anchor/reference image. ' +
      'Use when the user wants to create, generate, or visualize an image based on a description. ' +
      'The anchor image (if provided) influences the style or content of the generated image.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: 'Text description of the image to generate (e.g. "a sunset over mountains")',
        },
        anchorImageBase64: {
          type: 'STRING',
          description: 'Optional. Base64-encoded anchor/reference image data (without data URL prefix). Omit if no anchor image.',
        },
        anchorImageMimeType: {
          type: 'STRING',
          description: 'MIME type of anchor image if provided (e.g. image/png, image/jpeg)',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot any numeric field (view_count, like_count, comment_count, etc.) vs time (release_date) for the channel videos. ' +
      'Creates a chart showing how the metric changes over time across the videos. ' +
      'Use when the user asks to plot, graph, or visualize a metric over time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        metric_field: {
          type: 'STRING',
          description: 'Numeric field to plot on Y-axis. Use exact field name: view_count, like_count, comment_count, or duration (as seconds).',
        },
      },
      required: ['metric_field'],
    },
  },
  {
    name: 'play_video',
    description:
      'Open/play a YouTube video from the loaded channel data. ' +
      'The user can specify the video by: title (e.g. "play the asbestos video"), ' +
      'ordinal (e.g. "play the first video", "play the 3rd video"), or ' +
      '"most viewed" / "most liked" to get the top video by that metric. ' +
      'Returns a clickable card with title and thumbnail that opens the video in a new tab.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: {
          type: 'STRING',
          description: 'How to select the video: "first", "second", "third", "1", "2", "3, "most viewed", "most liked", "most comments", or a partial title match (e.g. "asbestos")',
        },
      },
      required: ['selector'],
    },
  },
  {
    name: 'compute_stats_json',
    description:
      'Compute mean, median, std (standard deviation), min, and max for any numeric field in the channel JSON. ' +
      'Use when the user asks for statistics, average, distribution, or summary of a numeric column. ' +
      'Valid fields: view_count, like_count, comment_count, duration (parsed to seconds).',
    parameters: {
      type: 'OBJECT',
      properties: {
        field: {
          type: 'STRING',
          description: 'Exact field name: view_count, like_count, comment_count, or duration',
        },
      },
      required: ['field'],
    },
  },
];

// Parse ISO duration (PT1H2M10S) to seconds
function parseDurationToSeconds(durationRaw) {
  if (typeof durationRaw === 'number' && !isNaN(durationRaw)) return durationRaw;
  const match = String(durationRaw || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return NaN;
  const h = parseInt(match[1] || 0, 10);
  const m = parseInt(match[2] || 0, 10);
  const s = parseInt(match[3] || 0, 10);
  return h * 3600 + m * 60 + s;
}

// Execute YouTube tools (async for generateImage which calls API)
// userImages: optional array of { data, mimeType } from user's attached images (for generateImage anchor)
export async function executeYoutubeTool(toolName, args, jsonData, userImages = []) {
  const videos = jsonData?.videos || [];
  const availableFields = videos.length && typeof videos[0] === 'object' ? Object.keys(videos[0]) : [];

  switch (toolName) {
    case 'generateImage': {
      const prompt = args.prompt || '';
      let anchorBase64 = args.anchorImageBase64;
      let anchorMime = args.anchorImageMimeType || 'image/png';
      if (!anchorBase64 && userImages?.length > 0) {
        anchorBase64 = userImages[0].data;
        anchorMime = userImages[0].mimeType || 'image/png';
      }
      try {
        const res = await fetch(`${API}/api/generate-image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            anchorImageBase64: anchorBase64 || null,
            anchorImageMimeType: anchorBase64 ? anchorMime : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Image generation failed');
        return {
          _imageType: 'generated',
          data: data.imageBase64,
          mimeType: data.mimeType || 'image/png',
          prompt,
        };
      } catch (err) {
        return { error: err.message || 'Image generation failed' };
      }
    }

    case 'plot_metric_vs_time': {
      const metricField = args.metric_field || 'view_count';
      const validMetrics = ['view_count', 'like_count', 'comment_count', 'duration'];
      const field = validMetrics.includes(metricField) ? metricField : 'view_count';

      const dataPoints = videos
        .map((v) => {
          let value;
          if (field === 'duration') {
            value = parseDurationToSeconds(v.duration_raw || v.duration);
          } else {
            value = parseFloat(v[field]);
          }
          const dateStr = v.release_date || v.publishedAt || '';
          const date = dateStr ? new Date(dateStr).getTime() : null;
          if (isNaN(value) || !date) return null;
          return { date: dateStr, timestamp: date, value, title: v.title };
        })
        .filter(Boolean)
        .sort((a, b) => a.timestamp - b.timestamp);

      if (!dataPoints.length) {
        return { error: `No valid data for field "${metricField}". Available: ${availableFields.join(', ')}` };
      }

      return {
        _chartType: 'metric_vs_time',
        data: dataPoints,
        metricField: field,
        timeField: 'release_date',
      };
    }

    case 'play_video': {
      const selector = String(args.selector || '').trim().toLowerCase();
      let video = null;

      if (selector === 'first' || selector === '1' || selector === '1st') {
        video = videos[0];
      } else if (selector === 'second' || selector === '2' || selector === '2nd') {
        video = videos[1];
      } else if (selector === 'third' || selector === '3' || selector === '3rd') {
        video = videos[2];
      } else if (selector === 'most viewed') {
        video = [...videos].sort((a, b) => (b.view_count || 0) - (a.view_count || 0))[0];
      } else if (selector === 'most liked' || selector === 'most likes') {
        video = [...videos].sort((a, b) => (b.like_count || 0) - (a.like_count || 0))[0];
      } else if (selector === 'most comments') {
        video = [...videos].sort((a, b) => (b.comment_count || 0) - (a.comment_count || 0))[0];
      } else if (selector) {
        const search = selector.toLowerCase();
        video = videos.find((v) => (v.title || '').toLowerCase().includes(search));
      }

      if (!video) {
        return { error: `No video found matching "${args.selector}". Try "first", "most viewed", or a title keyword.` };
      }

      return {
        _chartType: 'play_video',
        video: {
          title: video.title,
          thumbnail_url: video.thumbnail_url,
          video_url: video.video_url,
        },
      };
    }

    case 'compute_stats_json': {
      const field = args.field || 'view_count';
      const validFields = ['view_count', 'like_count', 'comment_count', 'duration'];
      const useField = validFields.includes(field) ? field : 'view_count';

      let values;
      if (useField === 'duration') {
        values = videos
          .map((v) => parseDurationToSeconds(v.duration_raw || v.duration))
          .filter((v) => !isNaN(v));
      } else {
        values = videos
          .map((v) => parseFloat(v[useField]))
          .filter((v) => !isNaN(v));
      }

      if (!values.length) {
        return { error: `No numeric values for field "${field}". Available: ${availableFields.join(', ')}` };
      }

      const sorted = [...values].sort((a, b) => a - b);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const median =
        sorted.length % 2 === 0
          ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
          : sorted[Math.floor(sorted.length / 2)];
      const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
      const std = Math.sqrt(variance);

      return {
        field: useField,
        count: values.length,
        mean: +mean.toFixed(4),
        median: +median.toFixed(4),
        std: +std.toFixed(4),
        min: Math.min(...values),
        max: Math.max(...values),
      };
    }

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}
