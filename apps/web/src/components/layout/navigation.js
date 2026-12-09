import { Heart, History, House, Library, ListMusic, Search, Settings, Sparkles } from 'lucide-react';

/**
 * Single source of navigation. Phones: four tabs. Large screens: the same four in the sidebar,
 * plus quick links into the library. Everything else (moods, singers, films, regions, free music)
 * is reached from Home and Search → Browse all.
 */
export const TAB_BAR = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/assistant', label: 'SK AI', icon: Sparkles },
];

/** Tab destinations: every other page gets a Back button on phones and tablets. */
export const TAB_ROOTS = new Set(TAB_BAR.map((t) => t.to));

export const NAV_PRIMARY = TAB_BAR;

export const NAV_LIBRARY = [
  { to: '/library/liked', label: 'Liked Songs', icon: Heart },
  { to: '/library/playlists', label: 'Playlists', icon: ListMusic },
  { to: '/library/history', label: 'Recently played', icon: History },
];

export const NAV_FOOTER = [{ to: '/settings', label: 'Settings', icon: Settings }];
