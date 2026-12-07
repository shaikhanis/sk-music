import { createSlice, nanoid } from '@reduxjs/toolkit';

/** Roles and what they allow. Enforced in the UI now; enforced on the server from Phase 4. */
export const FAMILY_ROLES = {
  owner: { label: 'Owner', canEdit: true, canManage: true },
  editor: { label: 'Can add & remove', canEdit: true, canManage: false },
  listener: { label: 'Can listen', canEdit: false, canManage: false },
};

const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString();

/** Fictional demo household — no real people. */
export function createDemoFamily() {
  return {
    room: { id: 'room-home', name: 'Ghar Ka Gaana', createdAt: daysAgo(40) },
    actingMemberId: 'm-you',
    members: [
      { id: 'm-you', name: 'You', role: 'owner', hue: 265 },
      { id: 'm-maa', name: 'Maa', role: 'editor', hue: 330 },
      { id: 'm-papa', name: 'Papa', role: 'editor', hue: 200 },
      { id: 'm-riya', name: 'Riya', role: 'listener', hue: 150 },
    ],
    playlists: [
      {
        id: 'fp-sunday',
        name: 'Sunday Lunch',
        trackIds: ['lag-ja-gale', 'yeh-dosti', 'tujhe-dekha-to', 'ek-ladki-ko-dekha', 'kal-ho-naa-ho'],
        addedBy: { 'lag-ja-gale': 'm-maa', 'yeh-dosti': 'm-papa', 'tujhe-dekha-to': 'm-you', 'ek-ladki-ko-dekha': 'm-papa', 'kal-ho-naa-ho': 'm-you' },
      },
      {
        id: 'fp-road-trip',
        name: 'Goa Road Trip 2026',
        trackIds: ['ilahi', 'chaiyya-chaiyya', 'naatu-naatu', 'levitating', 'zingaat'],
        addedBy: { ilahi: 'm-you', 'chaiyya-chaiyya': 'm-papa', 'naatu-naatu': 'm-riya', levitating: 'm-riya', zingaat: 'm-maa' },
      },
    ],
    invites: [],
    activity: [
      { id: 'a1', text: 'Maa added “Lag Ja Gale” to Sunday Lunch', at: daysAgo(1) },
      { id: 'a2', text: 'Riya suggested “Levitating” for Goa Road Trip 2026', at: daysAgo(2) },
      { id: 'a3', text: 'Papa joined the room', at: daysAgo(12) },
    ],
  };
}

const actor = (state) => state.members.find((m) => m.id === state.actingMemberId);
const can = (state, ability) => Boolean(FAMILY_ROLES[actor(state)?.role]?.[ability]);
const log = (state, text) => {
  state.activity.unshift({ id: nanoid(6), text, at: new Date().toISOString() });
  state.activity = state.activity.slice(0, 20);
};

const familySlice = createSlice({
  name: 'family',
  initialState: createDemoFamily(),
  reducers: {
    setActingMember(state, { payload }) {
      if (state.members.some((m) => m.id === payload)) state.actingMemberId = payload;
    },
    renameRoom(state, { payload }) {
      if (!can(state, 'canManage')) return;
      state.room.name = String(payload).trim().slice(0, 40) || state.room.name;
    },
    setMemberRole(state, { payload: { memberId, role } }) {
      if (!can(state, 'canManage') || !FAMILY_ROLES[role] || role === 'owner') return;
      const member = state.members.find((m) => m.id === memberId);
      if (member && member.role !== 'owner') {
        member.role = role;
        log(state, `${member.name} can now ${role === 'editor' ? 'add & remove songs' : 'listen only'}`);
      }
    },
    removeMember(state, { payload: memberId }) {
      if (!can(state, 'canManage')) return;
      const member = state.members.find((m) => m.id === memberId);
      if (!member || member.role === 'owner') return;
      state.members = state.members.filter((m) => m.id !== memberId);
      log(state, `${member.name} was removed from the room`);
    },
    createInvite: {
      reducer(state, { payload }) {
        if (!can(state, 'canManage')) return;
        state.invites.unshift(payload);
      },
      prepare(role) {
        const bytes = new Uint8Array(9);
        globalThis.crypto.getRandomValues(bytes);
        const code = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
        return { payload: { id: nanoid(6), code, role, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() } };
      },
    },
    revokeInvite(state, { payload: id }) {
      if (!can(state, 'canManage')) return;
      state.invites = state.invites.filter((i) => i.id !== id);
    },
    createSharedPlaylist: {
      reducer(state, { payload }) {
        if (!can(state, 'canEdit')) return;
        state.playlists.push(payload);
        log(state, `${actor(state).name} created “${payload.name}”`);
      },
      prepare(name) {
        return { payload: { id: `fp-${nanoid(6)}`, name: String(name).trim().slice(0, 60) || 'New family playlist', trackIds: [], addedBy: {} } };
      },
    },
    addToShared(state, { payload: { playlistId, trackId, title } }) {
      if (!can(state, 'canEdit')) return;
      const playlist = state.playlists.find((p) => p.id === playlistId);
      if (!playlist || playlist.trackIds.includes(trackId)) return;
      playlist.trackIds.push(trackId);
      playlist.addedBy[trackId] = state.actingMemberId;
      log(state, `${actor(state).name} added “${title}” to ${playlist.name}`);
    },
    removeFromShared(state, { payload: { playlistId, trackId, title } }) {
      if (!can(state, 'canEdit')) return;
      const playlist = state.playlists.find((p) => p.id === playlistId);
      if (!playlist) return;
      playlist.trackIds = playlist.trackIds.filter((id) => id !== trackId);
      delete playlist.addedBy[trackId];
      log(state, `${actor(state).name} removed “${title}” from ${playlist.name}`);
    },
    resetFamily() {
      return createDemoFamily();
    },
  },
});

export const familyActions = familySlice.actions;
export default familySlice.reducer;
export const selectActingRole = (state) => {
  const member = state.family.members.find((m) => m.id === state.family.actingMemberId);
  return FAMILY_ROLES[member?.role] ?? FAMILY_ROLES.listener;
};
