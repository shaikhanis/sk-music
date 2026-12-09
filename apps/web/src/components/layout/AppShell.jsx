import { lazy, Suspense, useEffect } from 'react';
import { Outlet, ScrollRestoration, useNavigate } from 'react-router-dom';
import { setNavigator } from '../../services/navigation.js';
import { useSelector } from 'react-redux';
import { NavRail } from './NavRail.jsx';
import { TopBar } from './TopBar.jsx';
import { MobileTabBar } from './MobileTabBar.jsx';
import { PlayerDock } from '../player/PlayerDock.jsx';
import { QueueDrawer } from '../player/QueueDrawer.jsx';
import { NowPlayingSheet } from '../player/NowPlayingSheet.jsx';
import { YouTubeStage } from '../player/YouTubeStage.jsx';
import { NowPlayingPanel } from '../player/NowPlayingPanel.jsx';
import { AddToPlaylistModal } from '../library/AddToPlaylistModal.jsx';
import { Toasts } from '../ui/Toasts.jsx';
import { PageLoader } from '../ui/Primitives.jsx';
import { OfflineBanner } from './Pwa.jsx';
import { useGlobalShortcuts } from '../../hooks/useGlobalShortcuts.js';

// The assistant console and hands-free listening load only when used: they are large.
const AssistantSheet = lazy(() => import('../assistant/AssistantSheet.jsx'));
const HandsFreeManager = lazy(() => import('../assistant/HandsFree.jsx'));

/** Applies theme and motion preferences to <html>. */
export function usePreferenceAttributes() {
  const { theme, motion } = useSelector((s) => s.settings);
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme;
      root.dataset.theme = resolved;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#f6f6f4' : '#0b0c0f');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    const root = document.documentElement;
    if (motion === 'reduce') root.dataset.motion = 'reduced';
    else delete root.dataset.motion;
  }, [motion]);
}

/** Persistent layout: navigation, top bar, player and global overlays survive route changes. */
export function AppShell() {
  const hasTrack = useSelector((s) => s.player.index >= 0);
  const panel = useSelector((s) => s.ui.nowPlayingPanel) && hasTrack;
  const assistantOpen = useSelector((s) => s.ui.assistantOpen);
  const handsFree = useSelector((s) => s.settings.handsFree);
  usePreferenceAttributes();
  useGlobalShortcuts();
  const navigate = useNavigate();
  useEffect(() => setNavigator(navigate), [navigate]);
  return (
    <div className={`sk-app ${hasTrack ? 'has-track' : ''} ${panel ? 'has-panel' : ''}`}>
      <a className="sk-skip-link" href="#main">
        Skip to content
      </a>
      <NavRail />
      <div className="sk-app__body">
        <TopBar />
        <OfflineBanner />
        <main id="main" className="sk-main" tabIndex={-1}>
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <NowPlayingPanel />
      <PlayerDock />
      <YouTubeStage />
      <MobileTabBar />
      <QueueDrawer />
      <NowPlayingSheet />
      <AddToPlaylistModal />
      <Suspense fallback={null}>
        {assistantOpen && <AssistantSheet />}
        {handsFree && <HandsFreeManager />}
      </Suspense>
      <Toasts />
      <ScrollRestoration />
    </div>
  );
}
