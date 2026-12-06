import type { Locale } from './ui';

export const youtubeUi = {
  fr: {
    kicker: 'Multimédia',
    title: 'Portfolio vidéo 243Kulture',
    lede: 'Contenus éditoriaux produits par 243Kulture — lectures culturelles, musique et chroniques.',
    founder:
      'Jordy Lassman est fondateur et responsable de projet de 243Kulture.',
    featuredLabel: 'À la une',
    play: 'Lire la vidéo',
    all: 'Tout',
    channelCta: 'Voir la chaîne YouTube',
    placeholderBadge: 'ID à fournir',
    placeholderHint: 'Emplacement réservé — Jordy doit fournir l’ID YouTube.',
    emptyCategory: 'Aucune vidéo dans cette catégorie pour le moment.',
  },
  en: {
    kicker: 'Multimedia',
    title: '243Kulture video portfolio',
    lede: 'Editorial content produced by 243Kulture — cultural readings, music and chronicles.',
    founder: 'Jordy Lassman is founder and project lead of 243Kulture.',
    featuredLabel: 'Featured',
    play: 'Play video',
    all: 'All',
    channelCta: 'Open the YouTube channel',
    placeholderBadge: 'ID needed',
    placeholderHint: 'Placeholder slot — Jordy must supply the YouTube ID.',
    emptyCategory: 'No videos in this category yet.',
  },
  nl: {
    kicker: 'Multimedia',
    title: '243Kulture videoportfolio',
    lede: 'Redactionele content van 243Kulture — culturele lectuur, muziek en kronieken.',
    founder: 'Jordy Lassman is oprichter en projectleider van 243Kulture.',
    featuredLabel: 'Uitgelicht',
    play: 'Video afspelen',
    all: 'Alles',
    channelCta: 'YouTube-kanaal openen',
    placeholderBadge: 'ID nodig',
    placeholderHint: 'Plaatshouder — Jordy moet de YouTube-ID aanleveren.',
    emptyCategory: 'Nog geen video’s in deze categorie.',
  },
} as const;

export function youtubeCopy(locale: Locale) {
  return youtubeUi[locale];
}
