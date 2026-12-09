import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { catalogue } from '../services/engine.js';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp.jsx';
import { libraryActions } from '../features/library/librarySlice.js';

// Every route in the app, with the h1 text we expect to see.
const ROUTES = [
  ['/', /^good (morning|afternoon|evening|night)/i],
  ['/search', /search/i],
  ['/search?q=kishore', /results for/i],
  ['/explore', /every way into music/i],
  ['/explore/mood/romantic', /romantic/i],
  ['/explore/decade/1990s', /90s/i],
  ['/artists', /every voice/i],
  ['/artist/arijit-singh', /arijit singh/i],
  ['/movies', /find the song/i],
  ['/movie/ddlj', /dilwale dulhania le jayenge/i],
  ['/album/divide', /÷|divide/i],
  ['/playlist/pl-evening-chai', /evening chai/i],
  ['/playlist/sk-midnight-drive', /midnight drive/i],
  ['/mix/mix-discovery', /discovery weekly/i],
  ['/library', /everything you keep/i],
  ['/library/liked', /liked songs/i],
  ['/library/history', /listening history/i],
  ['/library/playlists', /my playlists/i],
  ['/new', /new releases/i],
  ['/made-for-you', /made for you/i],
  ['/music/pakistani', /pakistani music/i],
  ['/music/indian', /indian music/i],
  ['/music/regional', /regional music/i],
  ['/music/international', /international/i],
  ['/music/south', /south hits/i],
  ['/actors', /songs by the stars on screen/i],
  ['/actor/shah-rukh-khan', /shah rukh khan/i],
  ['/actor/nobody', /couldn’t find that actor/i],
  ['/best-of/2013', /bollywood best of 2013/i],
  ['/best-of/1850', /bollywood best of 2026/i],
  ['/albums', /albums and soundtracks/i],
  ['/discover/album/not-an-id', /album not available/i],
  ['/discover/artist/not-an-id', /artist not available/i],
  ['/free', /free music/i],
  ['/free/release/..%2Fbad', /release not available/i],
  ['/family', /ghar ka gaana/i],
  ['/assistant', /tell sk/i],
  ['/mood', /build a mix/i],
  ['/login', /welcome back/i],
  ['/register', /create your sk account/i],
  ['/forgot-password', /reset your password/i],
  ['/reset-password', /choose a new password/i],
  ['/notifications', /notifications/i],
  ['/profile', /guest listener/i],
  ['/settings', /make sk yours/i],
  ['/settings/account', /make sk yours/i],
  ['/settings/audio', /make sk yours/i],
  ['/settings/privacy', /make sk yours/i],
  ['/admin', /operations/i],
  ['/admin/providers', /operations/i],
  ['/this-does-not-exist', /.+/],
  ['/artist/not-a-real-artist', /.+/],
];

// Pages are lazy chunks; compiling the first ones on demand can outlast a test's own timeout.
beforeAll(() => Promise.all([import('../pages/home/HomePage.jsx'), import('../pages/assistant/AssistantPage.jsx')]), 60_000);

describe('route smoke test', () => {
  it.each(ROUTES)('%s renders its page heading', async (path, heading) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderApp(path);
    const h1 = await screen.findByRole('heading', { level: 1, name: heading }, { timeout: 4000 });
    expect(h1).toBeInTheDocument();
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

/** A stand-in for the SK API: answers by method and path, records each request body. */
function fakeApi(routes) {
  const calls = [];
  const fetchMock = vi.fn(async (url, init = {}) => {
    const path = String(url).replace(/^\/api\/v1/, '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method ?? 'GET', path, body });
    const key = `${init.method ?? 'GET'} ${path.split('?')[0]}`;
    const [status, data] = routes[key] ?? [404, { ok: false, error: { code: 'not_found', message: 'Not found.' } }];
    return new Response(JSON.stringify(status < 400 ? { ok: true, data } : data), { status, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

const USER = { id: 'u1', email: 'listener@example.com', displayName: 'Asha', role: 'user', settings: { theme: 'dark', rememberHistory: true }, createdAt: '2026-01-01T00:00:00.000Z' };
const ACCOUNT = {
  'GET /library': [200, { likedTrackIds: ['kesariya'], followedArtistIds: [], savedAlbumIds: [], savedMovieIds: [], tracks: [] }],
  'GET /playlists': [200, { items: [{ id: 'a'.repeat(24), title: 'Server mix', description: '', trackIds: ['kesariya'], visibility: 'private', collaborative: false, isOwner: true, canEdit: true }], tracks: [] }],
  'GET /history': [200, { items: [], tracks: [] }],
  'GET /history/searches': [200, []],
  'GET /users/me': [200, USER],
};

describe('account forms', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates input and shows the server’s answer without keeping the password', async () => {
    const user = userEvent.setup();
    const calls = fakeApi({ 'POST /auth/login': [401, { ok: false, error: { code: 'invalid_credentials', message: 'Email or password is not correct.' } }] });
    const { store } = renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: /welcome back/i });
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.type(screen.getByLabelText(/^email$/i), 'listener@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-long-passphrase');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/email or password is not correct/i);
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/auth/login', body: { email: 'listener@example.com', password: 'a-long-passphrase' } });
    expect(store.getState().auth.status).toBe('guest');
    expect(screen.getByLabelText(/^password$/i)).toHaveValue('');
    expect(JSON.stringify(store.getState())).not.toContain('a-long-passphrase');
  });

  it('signs in, loads the account library and replaces the guest library', async () => {
    const user = userEvent.setup();
    fakeApi({ 'POST /auth/login': [200, { user: USER, accessToken: 'test-access-token', expiresIn: 900 }], ...ACCOUNT });
    const { store, router } = renderApp('/login?next=/library');
    await user.type(await screen.findByLabelText(/^email$/i), 'listener@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-long-passphrase');
    // Importing the guest library is opt-in.
    expect(screen.getByRole('checkbox', { name: /guest library/i })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await vi.waitFor(() => expect(store.getState().library.playlists.map((p) => p.name)).toEqual(['Server mix']));
    expect(store.getState().auth.status).toBe('signedIn');
    expect(store.getState().library.likedTrackIds).toEqual(['kesariya']);
    expect(router.state.location.pathname).toBe('/library');
  });

  it('never follows a "next" link to another site', async () => {
    const user = userEvent.setup();
    fakeApi({ 'POST /auth/login': [200, { user: USER, accessToken: 'test-access-token', expiresIn: 900 }], ...ACCOUNT });
    const { router } = renderApp('/login?next=//evil.example.net');
    await user.type(await screen.findByLabelText(/^email$/i), 'listener@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-long-passphrase');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('mirrors a like to the account while signed in', async () => {
    const calls = fakeApi({ ...ACCOUNT, 'PUT /library/track/lag-ja-gale': [200, { saved: true }] });
    const { store } = renderApp('/library', { auth: { user: USER, server: true } });
    await vi.waitFor(() => expect(store.getState().library.playlists.map((p) => p.name)).toEqual(['Server mix']));
    store.dispatch(libraryActions.toggleLike('lag-ja-gale'));
    await vi.waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.path === '/library/track/lag-ja-gale')).toBe(true));
  });

  it('explains when accounts are not available in this deployment', async () => {
    renderApp('/register', { auth: { user: null, server: false } });
    expect(await screen.findByText(/accounts are not available in this deployment/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeDisabled();
  });
});

describe('core interactions', () => {
  it('the K key opens SK, ready to type (keyboard wake)', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 }, { timeout: 4000 });
    await userEvent.keyboard('k');
    // The assistant loads on first use (its own chunk).
    const dialog = await screen.findByRole('dialog', { name: 'SK AI' }, { timeout: 8000 });
    await waitFor(() => expect(document.activeElement).toBe(dialog.querySelector('#sk-assistant-input')));
  }, 15_000);

  it('plays a song from search and shows it in the player', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/search?q=lag%20ja%20gale');
    const results = await screen.findByRole('list', { name: /song results/i }, { timeout: 4000 });
    // The whole row is the play button.
    await user.click(within(results).getAllByRole('button', { name: /^play lag ja gale/i })[0]);
    expect(store.getState().player.isPlaying).toBe(true);
    expect(store.getState().player.queue[store.getState().player.index]).toBe('lag-ja-gale');
  });

  it('runs an assistant command through the schema', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    const input = await screen.findByRole('textbox', { name: /message sk|ask sk|tell sk/i });
    await user.type(input, 'play kishore kumar songs{Enter}');
    // A bare artist request gets a follow-up question, like a person would ask.
    expect(await screen.findByText(/kishore kumar’s romantic songs, latest releases, or popular songs\?/i)).toBeInTheDocument();
    expect(store.getState().player.isPlaying).toBe(false);
    await user.type(input, 'romantic{Enter}');
    await waitFor(() => expect(store.getState().player.isPlaying).toBe(true));
    const current = catalogue.getTrack(store.getState().player.queue[store.getState().player.index]);
    expect(current.artistIds).toContain('kishore-kumar');
    expect(current.moods).toContain('romantic');
  });

  it('plays a song straight away when the request is specific', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    const input = await screen.findByRole('textbox', { name: /message sk|ask sk|tell sk/i });
    await user.type(input, 'play kishore kumar romantic songs{Enter}');
    await waitFor(() => expect(store.getState().player.isPlaying).toBe(true));
  });

  it('the brief’s conversation: a mood, a choice, then the song goes into a named playlist', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    const input = await screen.findByRole('textbox', { name: /message sk|ask sk|tell sk/i });
    await user.type(input, 'Mood thoda sad hai{Enter}');
    expect(await screen.findByText(/samajh gaya/i)).toBeInTheDocument();
    expect(store.getState().player.isPlaying).toBe(false);
    await user.type(input, 'Emotional Bollywood{Enter}');
    await waitFor(() => expect(store.getState().player.isPlaying).toBe(true));
    const playing = store.getState().player.queue[store.getState().player.index];

    await user.type(input, 'add this song to road trip{Enter}');
    expect(await screen.findByText(/so i made one/i)).toBeInTheDocument();
    const roadTrip = store.getState().library.playlists.find((p) => p.name === 'Road Trip');
    expect(roadTrip.trackIds).toEqual([playing]);
    // Two playlists now fit "road trip": SK asks which one instead of guessing.
    store.dispatch(libraryActions.createPlaylist({ name: 'Road Trip 2', trackIds: [] }));
    await user.type(input, 'add this song to trip{Enter}');
    expect(await screen.findByText(/which one\?/i)).toBeInTheDocument();
    await user.type(input, 'road trip 2{Enter}');
    await waitFor(() => expect(store.getState().library.playlists.find((p) => p.name === 'Road Trip 2').trackIds).toEqual([playing]));
  });

  it('creates a playlist from the library dialog', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/library?new=1');
    const name = await screen.findByLabelText(/^name$/i);
    await user.type(name, 'Rainy Monday');
    await user.click(screen.getByRole('button', { name: /^create$/i }));
    expect(store.getState().library.playlists[0].name).toBe('Rainy Monday');
    expect(await screen.findByRole('heading', { level: 1, name: /rainy monday/i })).toBeInTheDocument();
  });
});

describe('admin console access', () => {
  it('asks guests to sign in', async () => {
    renderApp('/admin');
    expect(await screen.findByText(/admin access required/i)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /admin sections/i })).toBeNull();
  });

  it('refuses signed-in accounts without the admin role', async () => {
    fakeApi(ACCOUNT);
    renderApp('/admin', { auth: { user: USER, server: true } });
    expect(await screen.findByText(/does not have the admin role/i)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('shows the labelled sample preview only when accounts are not configured', async () => {
    renderApp('/admin', { auth: { user: null, server: false } });
    expect(await screen.findByText(/sample preview/i)).toBeInTheDocument();
  });
});
