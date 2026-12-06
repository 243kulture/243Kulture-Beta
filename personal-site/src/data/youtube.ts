import catalog from './youtube-243kulture.json';
import type { Locale } from '../i18n/ui';

export type YoutubeCategoryId =
  | 'interviews'
  | 'musique-congolaise'
  | 'histoire-culture'
  | 'documentaires-chroniques';

export type LocalizedString = string | Record<Locale, string>;

export type YoutubeVideo = {
  id: string;
  title: LocalizedString;
  category: YoutubeCategoryId;
  featured: boolean;
  placeholder: boolean;
  thumbnail: string | null;
  source?: string;
  needsIdFrom?: string;
  note?: string;
};

export type YoutubeCatalog = {
  channelUrl: string;
  channelHandle: string;
  featuredId: string;
  categories: {
    id: YoutubeCategoryId;
    label: Record<Locale, string>;
  }[];
  videos: YoutubeVideo[];
};

export const youtubeCatalog = catalog as YoutubeCatalog;

export function resolveTitle(title: LocalizedString, locale: Locale): string {
  if (typeof title === 'string') return title;
  return title[locale] ?? title.fr;
}

export function videoTitle(video: YoutubeVideo, locale: Locale): string {
  return resolveTitle(video.title, locale);
}

export function getFeaturedVideo(): YoutubeVideo | undefined {
  return (
    youtubeCatalog.videos.find((v) => v.id === youtubeCatalog.featuredId && !v.placeholder) ??
    youtubeCatalog.videos.find((v) => v.featured && !v.placeholder)
  );
}

export function embedUrl(videoId: string, autoplay = false): string {
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  if (autoplay) params.set('autoplay', '1');
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function thumbnailUrl(video: YoutubeVideo): string | null {
  if (video.placeholder) return null;
  return video.thumbnail ?? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
}
