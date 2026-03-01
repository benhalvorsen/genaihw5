export default function PlayVideoCard({ video }) {
  if (!video?.video_url) return null;

  const handleClick = () => {
    window.open(video.video_url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="play-video-card" onClick={handleClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && handleClick()}>
      {video.thumbnail_url && (
        <div className="play-video-thumb">
          <img src={video.thumbnail_url} alt="" />
          <span className="play-video-play-icon">▶</span>
        </div>
      )}
      <div className="play-video-info">
        <span className="play-video-title">{video.title || 'Video'}</span>
        <span className="play-video-hint">Click to open in new tab</span>
      </div>
    </div>
  );
}
