import {
  Clapperboard,
  Compass,
  Disc3,
  Earth,
  Gift,
  Heart,
  History,
  House,
  Library,
  ListMusic,
  MapPin,
  MicVocal,
  Moon,
  Search,
  Settings,
  Sparkles,
  Star,
  Users,
  Wand2,
} from 'lucide-react';

/** Single source of navigation, shared by the desktop sidebar and mobile surfaces. */
export const NAV_PRIMARY = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/new', label: 'New Releases', icon: Star },
  { to: '/made-for-you', label: 'Made For You', icon: Wand2 },
];

export const NAV_MUSIC = [
  { to: '/artists', label: 'Artists', icon: MicVocal },
  { to: '/albums', label: 'Albums', icon: Disc3 },
  { to: '/movies', label: 'Movie Music', icon: Clapperboard },
  { to: '/music/pakistani', label: 'Pakistani Music', icon: Moon },
  { to: '/music/indian', label: 'Indian Music', icon: MapPin },
  { to: '/music/regional', label: 'Regional Music', icon: Earth },
  { to: '/music/international', label: 'International', icon: Compass },
  { to: '/free', label: 'Free Music', icon: Gift },
];

export const NAV_LIBRARY = [
  { to: '/library', label: 'My Library', icon: Library, end: true },
  { to: '/library/liked', label: 'Liked Songs', icon: Heart },
  { to: '/library/playlists', label: 'My Playlists', icon: ListMusic },
  { to: '/library/history', label: 'Listening History', icon: History },
  { to: '/family', label: 'Family Room', icon: Users },
];

export const NAV_AI = [{ to: '/assistant', label: 'SK AI', icon: Sparkles }];

export const NAV_FOOTER = [{ to: '/settings', label: 'Settings', icon: Settings }];

export const TAB_BAR = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/assistant', label: 'SK AI', icon: Sparkles },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/library', label: 'Library', icon: Library },
];
