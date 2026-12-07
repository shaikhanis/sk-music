import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);

const api = (u) => ({
  get: (p) => request(app).get(`/api/v1${p}`).set(u.auth),
  post: (p, b = {}) => request(app).post(`/api/v1${p}`).set(u.auth).send(b),
  patch: (p, b = {}) => request(app).patch(`/api/v1${p}`).set(u.auth).send(b),
  del: (p) => request(app).delete(`/api/v1${p}`).set(u.auth),
});

describe('family music room', () => {
  it('owner invites by code; a member joins; roles and permissions are enforced', async () => {
    const owner = api(await signUp(app, { displayName: 'Asha' }));
    const memberUser = await signUp(app, { displayName: 'Ravi' });
    const member = api(memberUser);
    const outsider = api(await signUp(app));

    expect((await owner.post('/family', { name: 'The Sharmas' })).status).toBe(201);
    expect((await owner.post('/family', { name: 'Second' })).status).toBe(409);

    const invite = await owner.post('/family/invitations', {});
    expect(invite.status).toBe(201);
    expect(invite.body.data.code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);

    expect((await member.post('/family/join', { code: 'AAAAA-BBBBB' })).status).toBe(400);
    const joined = await member.post('/family/join', { code: invite.body.data.code });
    expect(joined.status).toBe(200);
    expect(joined.body.data.myRole).toBe('member');
    expect((await outsider.post('/family/join', { code: invite.body.data.code })).status).toBe(400); // single use

    // Members cannot invite or remove; only the owner changes roles.
    expect((await member.post('/family/invitations', {})).status).toBe(403);
    expect((await member.patch(`/family/members/${memberUser.user.id}`, { role: 'admin' })).status).toBe(403);
    expect((await owner.patch(`/family/members/${memberUser.user.id}`, { role: 'admin' })).body.data.members.find((m) => m.userId === memberUser.user.id).role).toBe('admin');

    const view = await owner.get('/family');
    expect(view.body.data.members).toHaveLength(2);
    expect(view.body.data.activity.map((a) => a.text).join(' ')).toMatch(/Ravi joined/);

    // Notifications reached the owner.
    const notes = await owner.get('/notifications');
    expect(notes.body.data.items[0].title).toMatch(/Ravi joined/);
    expect((await outsider.get('/family')).body.data).toBeNull();
  });

  it('email invitations appear for the invitee, who can decline or accept', async () => {
    const owner = api(await signUp(app));
    const invitee = await signUp(app, { email: 'cousin@example.com' });
    await owner.post('/family', { name: 'Cousins' });
    await owner.post('/family/invitations', { email: 'cousin@example.com' });
    const mine = await api(invitee).get('/family/invitations/mine');
    expect(mine.body.data).toHaveLength(1);
    const note = await api(invitee).get('/notifications');
    expect(note.body.data.unread).toBe(1);
    expect((await api(invitee).post(`/family/invitations/${mine.body.data[0].id}/accept`)).status).toBe(200);
  });

  it('family playlists are shared with members; collaborative ones are editable', async () => {
    const ownerUser = await signUp(app);
    const owner = api(ownerUser);
    const member = api(await signUp(app));
    await owner.post('/family', { name: 'Home' });
    const { code } = (await owner.post('/family/invitations', {})).body.data;
    await member.post('/family/join', { code });

    const shared = (await owner.post('/playlists', { title: 'Sunday', visibility: 'family', trackIds: ['lag-ja-gale'] })).body.data;
    const collab = (await owner.post('/playlists', { title: 'Road trip', visibility: 'family', collaborative: true, trackIds: [] })).body.data;
    const list = await member.get('/playlists');
    expect(list.body.data.items.map((p) => p.title).sort()).toEqual(['Road trip', 'Sunday']);
    expect((await member.post(`/playlists/${shared.id}/tracks`, { trackIds: ['gerua'] })).status).toBe(403);
    expect((await member.post(`/playlists/${collab.id}/tracks`, { trackIds: ['gerua'] })).status).toBe(200);
    expect((await member.del(`/playlists/${collab.id}`)).status).toBe(403);
  });

  it('members can leave; the owner cannot leave but can delete the group', async () => {
    const ownerUser = await signUp(app);
    const owner = api(ownerUser);
    const memberUser = await signUp(app);
    const member = api(memberUser);
    await owner.post('/family', { name: 'Temp' });
    const { code } = (await owner.post('/family/invitations', {})).body.data;
    await member.post('/family/join', { code });
    expect((await owner.del(`/family/members/${ownerUser.user.id}`)).status).toBe(400);
    expect((await member.del(`/family/members/${memberUser.user.id}`)).status).toBe(200);
    expect((await owner.del('/family')).status).toBe(200);
    expect((await owner.get('/family')).body.data).toBeNull();
  });
});
