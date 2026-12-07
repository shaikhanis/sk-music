import { Clapperboard, Compass, Heart, History, House, Library, MicVocal, Search, Settings, Sparkles, SlidersHorizontal, Users } from 'lucide-react';

/** Single source of navigation, shared by the desktop rail and mobile surfaces. */
export const NAV_PRIMARY = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/assistant', label: 'SK AI', icon: Sparkles },
  { to: '/mood', label: 'Mood Engine', icon: SlidersHorizontal },
];

export const NAV_UNIVERSE = [
  { to: '/artists', label: 'Singer Universe', icon: MicVocal },
  { to: '/movies', label: 'Movie Music', icon: Clapperboard },
];

export const NAV_LIBRARY = [
  { to: '/library', label: 'Your Library', icon: Library, end: true },
  { to: '/library/liked', label: 'Liked Songs', icon: Heart },
  { to: '/library/history', label: 'History', icon: History },
  { to: '/family', label: 'Family Room', icon: Users },
];

export const NAV_FOOTER = [{ to: '/settings', label: 'Settings', icon: Settings }];

export const TAB_BAR = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/assistant', label: 'SK AI', icon: Sparkles, featured: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/library', label: 'Library', icon: Library },
];
