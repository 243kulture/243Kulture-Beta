import { useId, useState } from 'react';
import { embedUrl } from '../data/youtube';

type Props = {
  videoId: string;
  title: string;
  thumbnail: string;
  playLabel: string;
  featured?: boolean;
  /** Start with iframe loaded (still user-initiated via button for a11y default). */
  startPlaying?: boolean;
};

export default function YouTubeEmbed({
  videoId,
  title,
  thumbnail,
  playLabel,
  featured = false,
  startPlaying = false,
}: Props) {
  const [playing, setPlaying] = useState(startPlaying);
  const titleId = useId();

  return (
    <figure className={featured ? 'yt-embed yt-embed--featured' : 'yt-embed'}>
      <div className="yt-embed__frame">
        {playing ? (
          <iframe
            title={title}
            src={embedUrl(videoId, true)}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            className="yt-embed__poster"
            onClick={() => setPlaying(true)}
            aria-describedby={titleId}
          >
            <img src={thumbnail} alt="" decoding="async" />
            <span className="yt-embed__play" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
                <path fill="currentColor" d="M8 5.14v13.72L19 12 8 5.14z" />
              </svg>
            </span>
            <span className="sr-only">{playLabel}</span>
          </button>
        )}
      </div>
      <figcaption id={titleId} className="yt-embed__caption">
        {title}
      </figcaption>
    </figure>
  );
}
