import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp.jsx';

// Every route in the app, with the h1 text we expect to see.
const ROUTES = [
  ['/', /what would you like to listen to/i],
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
  ['/family', /ghar ka gaana/i],
  ['/assistant', /tell sk/i],
  ['/mood', /build a mix/i],
  ['/login', /welcome back/i],
  ['/register', /create your sk account/i],
  ['/profile', /guest listener/i],
  ['/settings', /make sk yours/i],
  ['/admin', /operations/i],
  ['/admin/providers', /operations/i],
  ['/this-does-not-exist', /.+/],
  ['/artist/not-a-real-artist', /.+/],
];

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

describe('honest auth forms', () => {
  it('validates input and never claims to sign in', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: /welcome back/i });
    await user.click(screen.getByRole('button', { name: /check and continue/i }));
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^email$/i), 'listener@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-long-passphrase');
    await user.click(screen.getByRole('button', { name: /check and continue/i }));
    const status = await screen.findByRole('status');
    expect(within(status).getByText(/you were not signed in/i)).toBeInTheDocument();
    expect(window.localStorage.getItem('sk-music-universe/v1') ?? '').not.toContain('a-long-passphrase');
  });

  it('keeps Google sign-in disabled until OAuth exists', async () => {
    renderApp('/register');
    expect(await screen.findByRole('button', { name: /sign up with google/i })).toBeDisabled();
  });
});

describe('core interactions', () => {
  it('plays a song from search and shows it in the player', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/search?q=lag%20ja%20gale');
    const play = await screen.findByRole('button', { name: /^play$/i }, { timeout: 4000 });
    await user.click(play);
    expect(store.getState().player.isPlaying).toBe(true);
    expect(store.getState().player.queue[store.getState().player.index]).toBe('lag-ja-gale');
  });

  it('runs an assistant command through the schema', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    const input = await screen.findByRole('textbox', { name: /message sk|ask sk|tell sk/i });
    await user.type(input, 'play kishore kumar songs{Enter}');
    expect(store.getState().player.isPlaying).toBe(true);
    const current = store.getState().player.queue[store.getState().player.index];
    expect(current).toBeTruthy();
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
