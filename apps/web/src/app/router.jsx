import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.jsx';
import { RouteError } from '../pages/system/RouteError.jsx';

// Route-level code splitting: each page is its own chunk.
const HomePage = lazy(() => import('../pages/home/HomePage.jsx'));
const SearchPage = lazy(() => import('../pages/search/SearchPage.jsx'));
const ExplorePage = lazy(() => import('../pages/explore/ExplorePage.jsx'));
const CollectionPage = lazy(() => import('../pages/explore/CollectionPage.jsx'));
const ArtistsPage = lazy(() => import('../pages/artist/ArtistsPage.jsx'));
const ArtistPage = lazy(() => import('../pages/artist/ArtistPage.jsx'));
const MoviesPage = lazy(() => import('../pages/movie/MoviesPage.jsx'));
const MoviePage = lazy(() => import('../pages/movie/MoviePage.jsx'));
const ActorsPage = lazy(() => import('../pages/actor/ActorsPage.jsx'));
const ActorPage = lazy(() => import('../pages/actor/ActorPage.jsx'));
const BestOfYearPage = lazy(() => import('../pages/discover/BestOfYearPage.jsx'));
const AlbumPage = lazy(() => import('../pages/album/AlbumPage.jsx'));
const PlaylistPage = lazy(() => import('../pages/playlist/PlaylistPage.jsx'));
const MixPage = lazy(() => import('../pages/playlist/MixPage.jsx'));
const SharedPlaylistPage = lazy(() => import('../pages/playlist/SharedPlaylistPage.jsx'));
const LibraryPage = lazy(() => import('../pages/library/LibraryPage.jsx'));
const LikedPage = lazy(() => import('../pages/library/LikedPage.jsx'));
const HistoryPage = lazy(() => import('../pages/library/HistoryPage.jsx'));
const FamilyPage = lazy(() => import('../pages/family/FamilyPage.jsx'));
const AssistantPage = lazy(() => import('../pages/assistant/AssistantPage.jsx'));
const MoodPage = lazy(() => import('../pages/mood/MoodPage.jsx'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage.jsx'));
const ProfilePage = lazy(() => import('../pages/profile/ProfilePage.jsx'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage.jsx'));
const NotificationsPage = lazy(() => import('../pages/notifications/NotificationsPage.jsx'));
const SettingsLayout = lazy(() => import('../pages/settings/settingsShared.jsx').then((m) => ({ default: m.SettingsLayout })));
const SettingsPage = lazy(() => import('../pages/settings/SettingsPage.jsx'));
const AccountSettingsPage = lazy(() => import('../pages/settings/AccountSettingsPage.jsx'));
const AudioSettingsPage = lazy(() => import('../pages/settings/AudioSettingsPage.jsx'));
const PrivacySettingsPage = lazy(() => import('../pages/settings/PrivacySettingsPage.jsx'));
const AdminLayout = lazy(() => import('../pages/admin/AdminLayout.jsx'));
const NotFoundPage = lazy(() => import('../pages/system/NotFoundPage.jsx'));
const RegionPage = lazy(() => import('../pages/discover/RegionPage.jsx'));
const MadeForYouPage = lazy(() => import('../pages/discover/MadeForYouPage.jsx'));
const DiscoverAlbumPage = lazy(() => import('../pages/discover/DiscoverAlbumPage.jsx'));
const DiscoverArtistPage = lazy(() => import('../pages/discover/DiscoverArtistPage.jsx'));
const AlbumsPage = lazy(() => import('../pages/album/AlbumsPage.jsx'));
const PlaylistsPage = lazy(() => import('../pages/library/PlaylistsPage.jsx'));
const FreeMusicPage = lazy(() => import('../pages/discover/FreeMusicPage.jsx'));
const FreeReleasePage = lazy(() => import('../pages/discover/FreeReleasePage.jsx'));

export const routes = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'explore', element: <ExplorePage /> },
      { path: 'new', element: <RegionPage region="new" /> },
      { path: 'made-for-you', element: <MadeForYouPage /> },
      { path: 'music/:region', element: <RegionPage /> },
      { path: 'albums', element: <AlbumsPage /> },
      { path: 'discover/album/:id', element: <DiscoverAlbumPage /> },
      { path: 'free', element: <FreeMusicPage /> },
      { path: 'free/release/:id', element: <FreeReleasePage /> },
      { path: 'discover/artist/:id', element: <DiscoverArtistPage /> },
      { path: 'explore/:kind/:id', element: <CollectionPage /> },
      { path: 'artists', element: <ArtistsPage /> },
      { path: 'artist/:id', element: <ArtistPage /> },
      { path: 'movies', element: <MoviesPage /> },
      { path: 'movie/:id', element: <MoviePage /> },
      { path: 'actors', element: <ActorsPage /> },
      { path: 'actor/:id', element: <ActorPage /> },
      { path: 'best-of', element: <BestOfYearPage /> },
      { path: 'best-of/:year', element: <BestOfYearPage /> },
      { path: 'album/:id', element: <AlbumPage /> },
      { path: 'playlist/:id', element: <PlaylistPage /> },
      { path: 'mix/:id', element: <MixPage /> },
      { path: 'shared/:shareId', element: <SharedPlaylistPage /> },
      { path: 'library', element: <LibraryPage /> },
      { path: 'library/liked', element: <LikedPage /> },
      { path: 'library/playlists', element: <PlaylistsPage /> },
      { path: 'library/history', element: <HistoryPage /> },
      { path: 'family', element: <FamilyPage /> },
      { path: 'assistant', element: <AssistantPage /> },
      { path: 'mood', element: <MoodPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'profile', element: <ProfilePage /> },
      {
        path: 'settings',
        element: <SettingsLayout />,
        children: [
          { index: true, element: <SettingsPage /> },
          { path: 'account', element: <AccountSettingsPage /> },
          { path: 'audio', element: <AudioSettingsPage /> },
          { path: 'privacy', element: <PrivacySettingsPage /> },
        ],
      },
      { path: 'admin/*', element: <AdminLayout /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
