import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Check, Copy, KeyRound, ListMusic, LogOut, Pencil, Plus, Share2, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Avatar, EmptyState } from '../../components/ui/Primitives.jsx';
import { reloadAccount, resolvePlaylistId } from '../../features/auth/accountSync.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { api } from '../../services/api/client.js';
import { relativeTime } from '../../utils/media.js';
import { FormAlert, TextField } from '../auth/authShared.jsx';

const ROLE_LABEL = { owner: 'Owner', admin: 'Admin', member: 'Member' };
const RANK = { owner: 3, admin: 2, member: 1 };
const MAX_MEMBERS = 12; // apps/api/src/models/Family.js

/** The signed-in family room, backed by /api/v1/family. Permissions are enforced by the server. */
export function AccountFamilyRoom() {
  const dispatch = useDispatch();
  const [family, setFamily] = useState(undefined);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/family')
      .then((f) => {
        setFamily(f);
        setError('');
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  /** Runs a family API call; shows its error; refreshes the room (and the account when asked). */
  const run = useCallback(
    async (fn, { success, reload = false } = {}) => {
      try {
        const result = await fn();
        if (success) dispatch(showToast(success, 'success'));
        if (reload) await dispatch(reloadAccount());
        load();
        return result;
      } catch (err) {
        dispatch(showToast(err.message, 'error'));
        return undefined;
      }
    },
    [dispatch, load],
  );

  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Family Music Room</p>
        <h1 className="sk-page-head__title">{family?.name ?? 'Your family group'}</h1>
        <p className="sk-muted">Shared playlists for the people you live with. Everyone keeps their own private library.</p>
      </header>
      <FormAlert>{error}</FormAlert>
      {family === undefined && !error && <p className="sk-subtle" role="status">Loading your family group…</p>}
      {family === null && <NoFamily run={run} />}
      {family && <FamilyRoom family={family} run={run} />}
    </div>
  );
}

function NoFamily({ run }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [invites, setInvites] = useState([]);
  useEffect(() => {
    api('/family/invitations/mine')
      .then(setInvites)
      .catch(() => setInvites([]));
  }, []);

  return (
    <div className="sk-family-layout">
      <div className="sk-family-main">
        {invites.length > 0 && (
          <Section id="fam-invited" title="You’re invited">
            <ul className="sk-notice-list">
              {invites.map((inv) => (
                <li key={inv.id} className="sk-notice is-unread">
                  <Users size={20} aria-hidden="true" />
                  <div className="sk-notice__text">
                    <strong>{inv.familyName}</strong>
                    <span className="sk-subtle">
                      Join as {ROLE_LABEL[inv.role]} · expires {new Date(inv.expiresAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                    </span>
                    <div className="sk-notice__actions">
                      <Button size="sm" variant="primary" icon={Check} onClick={() => run(() => api(`/family/invitations/${inv.id}/accept`, { method: 'POST' }), { success: `You joined ${inv.familyName}`, reload: true })}>
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        icon={X}
                        onClick={() =>
                          run(() => api(`/family/invitations/${inv.id}/decline`, { method: 'POST' }), { success: 'Invitation declined' }).then(() => setInvites((list) => list.filter((x) => x.id !== inv.id)))
                        }
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section id="fam-create" title="Start a family group" description="You become its owner and can invite up to 11 more people.">
          <form
            className="sk-inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) run(() => api('/family', { method: 'POST', body: { name: name.trim() } }), { success: 'Family group created' });
            }}
          >
            <label className="visually-hidden" htmlFor="fam-create-name">
              Family group name
            </label>
            <input id="fam-create-name" className="sk-input" placeholder="e.g. Sharma Ghar" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
            <Button type="submit" variant="primary" icon={Plus}>
              Create
            </Button>
          </form>
        </Section>
        <Section id="fam-join" title="Join with a code" description="Ask a family owner or admin for an invite code.">
          <form
            className="sk-inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) run(() => api('/family/join', { method: 'POST', body: { code: code.trim().toUpperCase() } }), { success: 'You joined the family group', reload: true });
            }}
          >
            <label className="visually-hidden" htmlFor="fam-join-code">
              Invite code
            </label>
            <input id="fam-join-code" className="sk-input" placeholder="ABCDE-FGH23" value={code} onChange={(e) => setCode(e.target.value)} maxLength={11} autoComplete="off" spellCheck={false} required />
            <Button type="submit" icon={KeyRound}>
              Join
            </Button>
          </form>
        </Section>
      </div>
    </div>
  );
}

function FamilyRoom({ family, run }) {
  const myPlaylists = useSelector((s) => s.library.playlists.filter((p) => p.isOwner !== false && p.visibility !== 'family'));
  const me = family.members.find((m) => m.isMe);
  const canManage = RANK[family.myRole] >= RANK.admin;
  const isOwner = family.myRole === 'owner';
  const [shareId, setShareId] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(family.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const share = (e) => {
    e.preventDefault();
    if (!shareId) return;
    const id = shareId;
    setShareId('');
    run(async () => api(`/playlists/${await resolvePlaylistId(id)}`, { method: 'PATCH', body: { visibility: 'family' } }), { success: 'Playlist shared with your family', reload: true });
  };

  return (
    <div className="sk-family-layout">
      <div className="sk-family-main">
        <Section id="fam-playlists" title="Shared playlists" description="Playlists members share with the family. Collaborative ones can be edited by every member.">
          {family.playlists.length ? (
            <ul className="sk-device-list">
              {family.playlists.map((p) => (
                <li key={p.id} className="sk-device">
                  <ListMusic size={20} aria-hidden="true" />
                  <div className="sk-device__text">
                    <strong>
                      <Link className="sk-link" to={`/playlist/${p.id}`}>
                        {p.title}
                      </Link>
                      {p.collaborative && <span className="sk-pill">Collaborative</span>}
                    </strong>
                    <span className="sk-subtle">
                      {p.songs} songs · by {p.ownerName} · updated {relativeTime(p.updatedAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={ListMusic} title="Nothing shared yet">
              Share one of your playlists below.
            </EmptyState>
          )}
          {myPlaylists.length > 0 && (
            <form className="sk-inline-form sk-mt-2" onSubmit={share}>
              <label className="visually-hidden" htmlFor="fam-share">
                Playlist to share with the family
              </label>
              <select id="fam-share" className="sk-select" value={shareId} onChange={(e) => setShareId(e.target.value)}>
                <option value="">Choose one of your playlists…</option>
                {myPlaylists.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <Button type="submit" icon={Share2} disabled={!shareId}>
                Share
              </Button>
            </form>
          )}
        </Section>

        <Section id="fam-activity" title="Activity">
          {family.activity.length ? (
            <ol className="sk-activity">
              {family.activity.map((a, i) => (
                <li key={`${a.at}-${i}`} className="sk-activity__item">
                  <span>{a.text}</span>
                  <span className="sk-subtle">{relativeTime(a.at)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sk-muted">Nothing has happened in this group yet.</p>
          )}
        </Section>
      </div>

      <aside className="sk-family-side" aria-label="Family members">
        <div className="sk-card">
          <h2 className="sk-card__title">Members ({family.members.length}/{MAX_MEMBERS})</h2>
          <ul className="sk-members">
            {family.members.map((m) => (
              <li key={m.userId} className="sk-members__item">
                <Avatar name={m.displayName} size={36} />
                <span className="sk-members__name">
                  {m.displayName}
                  {m.isMe && ' (you)'}
                </span>
                {isOwner && m.role !== 'owner' ? (
                  <>
                    <label className="visually-hidden" htmlFor={`role-${m.userId}`}>
                      Role for {m.displayName}
                    </label>
                    <select
                      id={`role-${m.userId}`}
                      className="sk-select sk-select--sm"
                      value={m.role}
                      onChange={(e) => run(() => api(`/family/members/${m.userId}`, { method: 'PATCH', body: { role: e.target.value } }), { success: 'Role changed' })}
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                    </select>
                  </>
                ) : (
                  <span className="sk-subtle">{ROLE_LABEL[m.role]}</span>
                )}
                {!m.isMe && RANK[family.myRole] > RANK[m.role] && (
                  <IconButton icon={UserMinus} size="sm" label={`Remove ${m.displayName}`} onClick={() => run(() => api(`/family/members/${m.userId}`, { method: 'DELETE' }), { success: `${m.displayName} was removed` })} />
                )}
              </li>
            ))}
          </ul>
        </div>

        {canManage && <InviteCard family={family} run={run} isOwner={isOwner} />}

        <div className="sk-card">
          <h2 className="sk-card__title">Group</h2>
          {isOwner && (
            <>
              {renaming ? (
                <form
                  className="sk-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() => api('/family', { method: 'PATCH', body: { name: newName.trim() } }), { success: 'Renamed' }).then(() => setRenaming(false));
                  }}
                >
                  <TextField id="fam-rename" label="Group name" value={newName} onChange={setNewName} maxLength={60} required />
                  <div className="sk-settings-actions">
                    <Button type="submit" variant="primary" icon={Check} disabled={!newName.trim()}>
                      Save
                    </Button>
                    <Button variant="ghost" onClick={() => setRenaming(false)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <Button variant="ghost" icon={Pencil} onClick={() => setRenaming(true)}>
                  Rename group
                </Button>
              )}
              <Button variant="danger" icon={Trash2} onClick={() => setConfirmDelete(true)}>
                Delete group
              </Button>
            </>
          )}
          {!isOwner && me && (
            <Button variant="secondary" icon={LogOut} onClick={() => run(() => api(`/family/members/${me.userId}`, { method: 'DELETE' }), { success: 'You left the family group', reload: true })}>
              Leave group
            </Button>
          )}
        </div>
      </aside>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete “${family.name}”?`}
        description="Everyone is removed and shared playlists become private again for their owners. Nobody’s own library is affected."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                setConfirmDelete(false);
                run(() => api('/family', { method: 'DELETE' }), { success: 'Family group deleted', reload: true });
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="sk-muted">This cannot be undone.</p>
      </Modal>
    </div>
  );
}

function InviteCard({ family, run, isOwner }) {
  const dispatch = useDispatch();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [created, setCreated] = useState(null);

  const create = async (e) => {
    e.preventDefault();
    const body = { role, ...(email.trim() ? { email: email.trim() } : {}) };
    const result = await run(() => api('/family/invitations', { method: 'POST', body }));
    if (result) {
      setCreated(result);
      setEmail('');
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created.code);
      dispatch(showToast('Invite code copied', 'success'));
    } catch {
      dispatch(showToast('Copy is not available in this browser', 'warning'));
    }
  };

  return (
    <div className="sk-card">
      <h2 className="sk-card__title">Invite someone</h2>
      <form className="sk-form" onSubmit={create}>
        <TextField id="fam-invite-email" label="Their email (optional)" type="email" value={email} onChange={setEmail} maxLength={254} autoComplete="off" hint="With an email, only that account can use the code and they get a notification. Without one, anyone with the code can join." />
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="fam-invite-role">
            Role
          </label>
          <select id="fam-invite-role" className="sk-select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="member">Member — listens and adds to collaborative playlists</option>
            {isOwner && <option value="admin">Admin — can also invite and remove members</option>}
          </select>
        </div>
        <Button type="submit" icon={UserPlus} disabled={family.members.length >= MAX_MEMBERS}>
          Create invite code
        </Button>
      </form>
      {created && (
        <div className="sk-invite-created" role="status">
          <p className="sk-subtle">Share this code now — it is shown only once and expires in 7 days.</p>
          <div className="sk-invites__item">
            <code className="sk-invites__code">{created.code}</code>
            <IconButton icon={Copy} size="sm" label="Copy invite code" onClick={copy} />
          </div>
        </div>
      )}
      {family.invitations.length > 0 && (
        <>
          <h3 className="sk-subtle sk-mt-2">Pending</h3>
          <ul className="sk-invites">
            {family.invitations.map((inv) => (
              <li key={inv.id} className="sk-invites__item">
                <span className="sk-truncate">{inv.email ?? 'Anyone with the code'}</span>
                <span className="sk-subtle">{ROLE_LABEL[inv.role]}</span>
                <IconButton icon={Trash2} size="sm" label={`Revoke invitation${inv.email ? ` for ${inv.email}` : ''}`} onClick={() => run(() => api(`/family/invitations/${inv.id}`, { method: 'DELETE' }), { success: 'Invitation revoked' })} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
