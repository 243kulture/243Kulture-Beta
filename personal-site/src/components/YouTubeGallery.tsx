import { useMemo, useState } from 'react';
import type { Locale } from '../i18n/ui';
import { youtubeCopy } from '../i18n/youtube';
import {
  youtubeCatalog,
  videoTitle,
  thumbnailUrl,
  type YoutubeCategoryId,
  type YoutubeVideo,
} from '../data/youtube';
import YouTubeEmbed from './YouTubeEmbed';

type Props = {
  locale: Locale;
};

type Filter = 'all' | YoutubeCategoryId;

function PlaceholderTile({
  video,
  locale,
  badge,
  hint,
}: {
  video: YoutubeVideo;
  locale: Locale;
  badge: string;
  hint: string;
}) {
  return (
    <article className="yt-tile yt-tile--placeholder" aria-label={videoTitle(video, locale)}>
      <div className="yt-tile__poster yt-tile__poster--empty">
        <span className="yt-tile__badge">{badge}</span>
      </div>
      <div className="yt-tile__meta">
        <h3 className="yt-tile__title">{videoTitle(video, locale)}</h3>
        <p className="yt-tile__hint">{hint}</p>
        {video.note && <p className="yt-tile__note">{video.note}</p>}
      </div>
    </article>
  );
}

export default function YouTubeGallery({ locale }: Props) {
  const copy = youtubeCopy(locale);
  const [filter, setFilter] = useState<Filter>('all');
  const [activeId, setActiveId] = useState<string | null>(null);

  const videos = useMemo(() => {
    return youtubeCatalog.videos.filter((v) => {
      if (filter === 'all') return true;
      return v.category === filter;
    });
  }, [filter]);

  return (
    <div className="yt-gallery">
      <div className="yt-gallery__filters" role="tablist" aria-label={copy.title}>
        <button
          type="button"
          role="tab"
          className={filter === 'all' ? 'yt-filter is-active' : 'yt-filter'}
          aria-selected={filter === 'all'}
          onClick={() => setFilter('all')}
        >
          {copy.all}
        </button>
        {youtubeCatalog.categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            className={filter === cat.id ? 'yt-filter is-active' : 'yt-filter'}
            aria-selected={filter === cat.id}
            onClick={() => setFilter(cat.id)}
          >
            {cat.label[locale]}
          </button>
        ))}
      </div>

      {videos.length === 0 ? (
        <p className="yt-gallery__empty">{copy.emptyCategory}</p>
      ) : (
        <div className="yt-gallery__grid">
          {videos.map((video) => {
            if (video.placeholder) {
              return (
                <PlaceholderTile
                  key={video.id}
                  video={video}
                  locale={locale}
                  badge={copy.placeholderBadge}
                  hint={copy.placeholderHint}
                />
              );
            }

            const thumb = thumbnailUrl(video)!;
            const title = videoTitle(video, locale);
            const isActive = activeId === video.id;

            return (
              <article key={video.id} className="yt-tile">
                {isActive ? (
                  <YouTubeEmbed
                    videoId={video.id}
                    title={title}
                    thumbnail={thumb}
                    playLabel={copy.play}
                    startPlaying
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      className="yt-tile__poster"
                      onClick={() => setActiveId(video.id)}
                      aria-label={`${copy.play}: ${title}`}
                    >
                      <img src={thumb} alt="" decoding="async" loading="lazy" />
                      <span className="yt-embed__play" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="24" height="24" focusable="false">
                          <path fill="currentColor" d="M8 5.14v13.72L19 12 8 5.14z" />
                        </svg>
                      </span>
                    </button>
                    <div className="yt-tile__meta">
                      <p className="yt-tile__cat">
                        {youtubeCatalog.categories.find((c) => c.id === video.category)?.label[
                          locale
                        ]}
                      </p>
                      <h3 className="yt-tile__title">{title}</h3>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
