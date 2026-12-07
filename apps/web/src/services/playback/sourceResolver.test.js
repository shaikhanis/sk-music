import { describe, expect, it } from 'vitest';
import { normalizeYouTubeVideo } from '@sk/music-engine';
import { createAppStore } from '../../app/store.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { catalogue } from '../engine.js';
import { createSourceResolver } from './sourceResolver.js';

// Data API response shapes for the selection logic; the fake API below is never a network call.
const song = catalogue.getTrack('lag-ja-gale');
const artist = catalogue.names(song.artistIds)[0];
const video = (id, title, channelTitle) =>
  normalizeYouTubeVideo({
    id,
    snippet: { title, channelTitle, channelId: `UC-${id}`, thumbnails: {} },
    contentDetails: { duration: `PT${Math.floor(song.durationSec / 60)}M${song.durationSec % 60}S` },
    status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
  });

function setup({ providers = { youtube: { search: true }, jamendo: { search: false } }, youtube = { ok: true, data: [] } } = {}) {
  const store = createAppStore({ persist: false });
  const calls = { providers: 0, youtube: 0 };
  const api = {
    providers: async () => {
      calls.providers += 1;
      return providers;
    },
    searchYouTube: async () => {
      calls.youtube += 1;
      return youtube;
    },
    searchJamendo: async () => ({ ok: true, data: [] }),
  };
  const resolver = createSourceResolver({ api, catalogue, getState: store.getState, dispatch: store.dispatch });
  return { store, resolver, calls };
}

describe('source resolver', () => {
  it('reports "not configured" when no provider has credentials', async () => {
    const { resolver } = setup({ providers: { youtube: { search: false }, jamendo: { search: false } } });
    expect(await resolver.resolve(song.id)).toEqual({ status: 'unavailable', reason: 'not_configured' });
  });

  it('chooses the official Topic upload and caches the decision', async () => {
    const official = video('Res00000001', song.title, `${artist} - Topic`);
    const cover = video('Res00000002', `${song.title} (Cover)`, 'Some Cover Channel');
    const { resolver, store, calls } = setup({ youtube: { ok: true, data: [cover, official] } });
    const r = await resolver.resolve(song.id);
    expect(r.status).toBe('resolved');
    expect(r.source.providerTrackId).toBe('Res00000001');
    expect(store.getState().streams.resolutions[song.id]).toMatchObject({ status: 'resolved', sourceId: official.id });
    await resolver.resolve(song.id);
    expect(calls.youtube).toBe(1);
  });

  it('never substitutes a different recording', async () => {
    const { resolver } = setup({ youtube: { ok: true, data: [video('Res00000003', `${song.title} karaoke`, 'Karaoke World'), video('Res00000004', 'Completely Different Song', `${artist} - Topic`)] } });
    expect(await resolver.resolve(song.id)).toEqual({ status: 'unavailable', reason: 'no_authorized_match' });
  });

  it('maps a used-up quota to a clear reason', async () => {
    const { resolver } = setup({ youtube: { ok: false, error: { code: 'quota_exceeded' } } });
    expect(await resolver.resolve(song.id)).toEqual({ status: 'unavailable', reason: 'quota_exceeded' });
  });

  it('respects the listener turning the YouTube player off', async () => {
    const { resolver, store } = setup({ youtube: { ok: true, data: [video('Res00000005', song.title, `${artist} - Topic`)] } });
    store.dispatch(settingsActions.updateSettings({ allowYouTube: false }));
    expect(await resolver.resolve(song.id)).toEqual({ status: 'unavailable', reason: 'youtube_disabled' });
  });
});
