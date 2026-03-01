import { useState } from 'react';

export default function GeneratedImage({ data, mimeType, prompt }) {
  const [enlarged, setEnlarged] = useState(false);

  if (!data) return null;

  const src = `data:${mimeType || 'image/png'};base64,${data}`;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = src;
    a.download = `generated-${Date.now()}.png`;
    a.click();
  };

  const img = (
    <div className="generated-image-wrap">
      <img
        src={src}
        alt={prompt || 'Generated image'}
        className="generated-image-img"
        onClick={() => setEnlarged(true)}
      />
      <div className="generated-image-actions">
        <button type="button" className="generated-image-btn" onClick={() => setEnlarged(true)}>
          Enlarge
        </button>
        <button type="button" className="generated-image-btn" onClick={handleDownload}>
          Download
        </button>
      </div>
    </div>
  );

  if (enlarged) {
    return (
      <div className="generated-image-lightbox" onClick={() => setEnlarged(false)}>
        <div className="generated-image-lightbox-inner" onClick={(e) => e.stopPropagation()}>
          <img src={src} alt={prompt || 'Generated'} className="generated-image-enlarged" />
          <button type="button" className="generated-image-close" onClick={() => setEnlarged(false)}>
            ×
          </button>
          <button type="button" className="generated-image-download-lg" onClick={handleDownload}>
            Download
          </button>
        </div>
      </div>
    );
  }

  return img;
}
