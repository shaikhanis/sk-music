import { describe, expect, it } from 'vitest';
import player, { playerActions as P, selectCurrentTrackId } from './player/playerSlice.js';
import library, { libraryActions as L } from './library/librarySlice.js';
import family, { familyActions as F, selectActingRole } from './family/familySlice.js';
import settings, { settingsActions as S } from './settings/settingsSlice.js';
import admin, { adminActions as A } from './admin/adminSlice.js';

const run = (reducer, actions, state = reducer(undefined, { type: 'init' })) => actions.reduce(reducer, state);

describe('player slice', () => {
  it('plays a de-duplicated list from the chosen index', () => {
    const s = run(player, [P.playTracks({ trackIds: ['a', 'b', 'b', 'c'], startIndex: 1 })]);
    expect(s.queue).toEqual(['a', 'b', 'c']);
    expect(s.index).toBe(1);
    expect(s.isPlaying).toBe(true);
    expect(s.playToken).toBe(1);
  });

  it('ignores an empty list', () => {
    const s = run(player, [P.playTracks({ trackIds: [] })]);
    expect(s.index).toBe(-1);
    expect(s.isPlaying).toBe(false);
  });

  it('stops at the end of the queue on auto-advance when repeat is off', () => {
    const s = run(player, [P.playTracks({ trackIds: ['a', 'b'], startIndex: 1 }), P.next({ auto: true })]);
    expect(s.isPlaying).toBe(false);
    expect(s.index).toBe(1);
  });

  it('wraps around with repeat all', () => {
    const s = run(player, [P.playTracks({ trackIds: ['a', 'b'], startIndex: 1 }), P.setRepeat('all'), P.next({ auto: true })]);
    expect(s.index).toBe(0);
    expect(s.isPlaying).toBe(true);
  });

  it('keeps the current track when shuffling and restores order afterwards', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `t${i}`);
    let s = run(player, [P.playTracks({ trackIds: ids, startIndex: 5 }), P.toggleShuffle(true)]);
    expect(selectCurrentTrackId({ player: s })).toBe('t5');
    expect(s.index).toBe(0);
    expect([...s.queue].sort()).toEqual([...ids].sort());
    s = run(player, [P.toggleShuffle(false)], s);
    expect(s.queue).toEqual(ids);
    expect(s.index).toBe(5);
  });

  it('inserts play-next items right after the current track without duplicates', () => {
    const s = run(player, [P.playTracks({ trackIds: ['a', 'b', 'c'] }), P.playNext(['c'])]);
    expect(s.queue).toEqual(['a', 'c', 'b']);
  });

  it('never removes the playing track and keeps the index aligned', () => {
    let s = run(player, [P.playTracks({ trackIds: ['a', 'b', 'c'], startIndex: 2 }), P.removeFromQueue(2)]);
    expect(s.queue).toHaveLength(3);
    s = run(player, [P.removeFromQueue(0)], s);
    expect(s.queue).toEqual(['b', 'c']);
    expect(s.index).toBe(1);
  });

  it('clamps volume and unmutes when raised', () => {
    const s = run(player, [P.setMuted(true), P.setVolume(4)]);
    expect(s.volume).toBe(1);
    expect(s.muted).toBe(false);
    expect(run(player, [P.nudgeVolume(-5)]).volume).toBe(0);
  });
});

describe('library slice', () => {
  it('toggles likes', () => {
    const s = run(library, [L.toggleLike('zzz')]);
    expect(s.likedTrackIds).toContain('zzz');
    expect(run(library, [L.toggleLike('zzz')], s).likedTrackIds).not.toContain('zzz');
  });

  it('creates playlists with sanitised, bounded fields', () => {
    const s = run(library, [L.createPlaylist({ name: `  ${'x'.repeat(200)}  `, trackIds: ['a', 'a', 'b'] })]);
    const p = s.playlists[0];
    expect(p.id).toMatch(/^pl-/);
    expect(p.name).toHaveLength(80);
    expect(p.trackIds).toEqual(['a', 'b']);
    expect(p.visibility).toBe('private');
  });

  it('only updates allowed playlist fields', () => {
    const s0 = run(library, [L.createPlaylist({ name: 'Mine' })]);
    const id = s0.playlists[0].id;
    const s = run(library, [L.updatePlaylist({ id, changes: { name: '', trackIds: ['hack'], owner: 'x' } })], s0);
    expect(s.playlists[0].name).toBe('Untitled playlist');
    expect(s.playlists[0].trackIds).toEqual([]);
    expect(s.playlists[0].owner).toBeUndefined();
  });

  it('reorders within bounds only', () => {
    const s0 = run(library, [L.createPlaylist({ name: 'R', trackIds: ['a', 'b', 'c'] })]);
    const id = s0.playlists[0].id;
    expect(run(library, [L.moveTrackInPlaylist({ id, from: 0, to: 2 })], s0).playlists[0].trackIds).toEqual(['b', 'c', 'a']);
    expect(run(library, [L.moveTrackInPlaylist({ id, from: 0, to: 9 })], s0).playlists[0].trackIds).toEqual(['a', 'b', 'c']);
  });

  it('records history without consecutive duplicates and can clear it', () => {
    let s = run(library, [L.clearHistory(), L.recordPlay('a'), L.recordPlay('a'), L.recordPlay('b')]);
    expect(s.history.map((h) => h.trackId)).toEqual(['b', 'a']);
    s = run(library, [L.clearHistory()], s);
    expect(s.history).toEqual([]);
  });

  it('keeps at most 8 recent searches, case-insensitively unique', () => {
    const actions = ['one', 'two', 'ONE', ...Array.from({ length: 10 }, (_, i) => `q${i}`)].map((q) => L.addRecentSearch(q));
    const s = run(library, [L.clearRecentSearches(), ...actions]);
    expect(s.recentSearches).toHaveLength(8);
    expect(s.recentSearches.filter((q) => q.toLowerCase() === 'one')).toHaveLength(0);
  });
});

describe('family slice permissions', () => {
  it('lets the owner manage roles but not demote the owner', () => {
    const s = run(family, [F.setMemberRole({ memberId: 'm-riya', role: 'editor' }), F.setMemberRole({ memberId: 'm-you', role: 'listener' })]);
    expect(s.members.find((m) => m.id === 'm-riya').role).toBe('editor');
    expect(s.members.find((m) => m.id === 'm-you').role).toBe('owner');
  });

  it('blocks listeners from editing shared playlists', () => {
    const s = run(family, [F.setActingMember('m-riya'), F.addToShared({ playlistId: 'fp-sunday', trackId: 'new', title: 'New' })]);
    expect(s.playlists.find((p) => p.id === 'fp-sunday').trackIds).not.toContain('new');
    expect(selectActingRole({ family: s }).canEdit).toBe(false);
  });

  it('lets editors add songs and records who added them', () => {
    const s = run(family, [F.setActingMember('m-maa'), F.addToShared({ playlistId: 'fp-sunday', trackId: 'new', title: 'New' })]);
    const pl = s.playlists.find((p) => p.id === 'fp-sunday');
    expect(pl.trackIds).toContain('new');
    expect(pl.addedBy.new).toBe('m-maa');
    expect(s.activity[0].text).toMatch(/Maa added/);
  });

  it('only the owner can create invites, which use random codes', () => {
    const blocked = run(family, [F.setActingMember('m-papa'), F.createInvite('listener')]);
    expect(blocked.invites).toHaveLength(0);
    const s = run(family, [F.createInvite('listener'), F.createInvite('listener')]);
    expect(s.invites).toHaveLength(2);
    expect(s.invites[0].code).not.toBe(s.invites[1].code);
  });
});

describe('settings and admin slices', () => {
  it('ignores unknown settings keys and bounds the display name', () => {
    const s = run(settings, [S.updateSettings({ displayName: '   ', isAdmin: true })]);
    expect(s.displayName).toBe('Guest Listener');
    expect(s.isAdmin).toBeUndefined();
  });

  it('toggles list preferences', () => {
    const s = run(settings, [S.toggleListValue({ key: 'preferredLanguages', value: 'tamil' })]);
    expect(s.preferredLanguages).toContain('tamil');
  });

  it('toggles only known flags and validates moderation statuses', () => {
    const s = run(admin, [A.toggleFlag('nope'), A.toggleFlag('hiddenGems'), A.setModerationStatus({ id: 'mod-1', status: 'deleted' })]);
    expect(s.flags.nope).toBeUndefined();
    expect(s.flags.hiddenGems).toBe(false);
    expect(s.moderation.find((m) => m.id === 'mod-1').status).toBe('open');
  });
});
