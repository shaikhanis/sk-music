import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { AccountFamilyRoom } from './AccountFamilyRoom.jsx';
import { Copy, Play, Plus, ShieldCheck, Trash2, UserMinus, UserPlus, X } from 'lucide-react';
import { ArtistLinks } from '../../components/media/ArtistLinks.jsx';
import { Artwork } from '../../components/artwork/Artwork.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Avatar, DemoNotice, EmptyState } from '../../components/ui/Primitives.jsx';
import { FAMILY_ROLES, familyActions, selectActingRole } from '../../features/family/familySlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue, engine } from '../../services/engine.js';
import { relativeTime } from '../../utils/media.js';

function SharedPlaylist({ playlist, members, role }) {
  const dispatch = useDispatch();
  const { playList } = useTrackActions();
  const [query, setQuery] = useState('');
  const results = useMemo(() => (query.trim().length > 1 ? engine.search(query, { limit: 5 }).trackIds.filter((id) => !playlist.trackIds.includes(id)) : []), [query, playlist.trackIds]);
  const memberName = (id) => members.find((m) => m.id === id)?.name ?? 'A former member';
  const headingId = `fam-${playlist.id}`;

  return (
    <article className="sk-card sk-family-pl" aria-labelledby={headingId}>
      <header className="sk-family-pl__head">
        <Artwork seed={playlist.id} size="sm" rounded="md" />
        <div className="sk-family-pl__titles">
          <h3 id={headingId} className="sk-card__title">
            {playlist.name}
          </h3>
          <p className="sk-subtle">{playlist.trackIds.length} songs</p>
        </div>
        <Button size="sm" variant="primary" icon={Play} disabled={!playlist.trackIds.length} onClick={() => playList(playlist.trackIds, 0, { type: 'family', id: playlist.id, label: playlist.name })}>
          Play
        </Button>
      </header>
      {playlist.trackIds.length ? (
        <ul className="sk-family-pl__list">
          {catalogue.getTracks(playlist.trackIds).map((t) => (
            <li key={t.id} className="sk-family-pl__item">
              <span className="sk-family-pl__text">
                <span className="sk-truncate">{t.title}</span>
                <span className="sk-subtle sk-truncate">
                  <ArtistLinks ids={t.artistIds} /> · added by {memberName(playlist.addedBy[t.id])}
                </span>
              </span>
              {role.canEdit && <IconButton icon={X} size="sm" label={`Remove ${t.title}`} onClick={() => dispatch(familyActions.removeFromShared({ playlistId: playlist.id, trackId: t.id, title: t.title }))} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="sk-muted">No songs yet.</p>
      )}
      {role.canEdit ? (
        <div className="sk-family-pl__add">
          <label className="visually-hidden" htmlFor={`${headingId}-add`}>
            Add a song to {playlist.name}
          </label>
          <input id={`${headingId}-add`} className="sk-input" placeholder="Add a song…" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
          {results.length > 0 && (
            <ul className="sk-add-list">
              {catalogue.getTracks(results).map((t) => (
                <li key={t.id} className="sk-add-list__item">
                  <span className="sk-add-list__text">
                    <span className="sk-truncate">{t.title}</span>
                    <span className="sk-subtle sk-truncate">{catalogue.names(t.artistIds).join(', ')}</span>
                  </span>
                  <Button
                    size="sm"
                    icon={Plus}
                    onClick={() => {
                      dispatch(familyActions.addToShared({ playlistId: playlist.id, trackId: t.id, title: t.title }));
                      setQuery('');
                    }}
                  >
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="sk-subtle">Listeners can play but not change this playlist.</p>
      )}
    </article>
  );
}

export default function FamilyPage() {
  useDocumentTitle('Family Room');
  const auth = useSelector((s) => s.auth);
  if (auth.status === 'signedIn') return <AccountFamilyRoom />;
  return <DemoFamilyRoom accounts={auth.server !== false} />;
}

function DemoFamilyRoom({ accounts }) {
  const dispatch = useDispatch();
  const family = useSelector((s) => s.family);
  const enabled = useSelector((s) => s.admin.flags.familyRooms);
  const role = useSelector(selectActingRole);
  const [newName, setNewName] = useState('');
  const [inviteRole, setInviteRole] = useState('listener');

  if (!enabled) {
    return (
      <div className="sk-page">
        <EmptyState icon={ShieldCheck} title="Family rooms are switched off" action={<Button to="/admin/flags">Open feature flags</Button>}>
          An administrator turned this feature off in the demo admin panel.
        </EmptyState>
      </div>
    );
  }

  const acting = family.members.find((m) => m.id === family.actingMemberId);

  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Family Music Room</p>
        <h1 className="sk-page-head__title">{family.room.name}</h1>
        <p className="sk-muted">Shared playlists for the people you live with. Everyone keeps their own private library.</p>
      </header>

      <DemoNotice>
        This household is fictional and lives only in your browser. Invites, roles and shared playlists are simulated. Use “Viewing as” to see how permissions change.{' '}
        {accounts ? (
          <>
            <Link className="sk-link" to="/login?next=/family">
              Sign in
            </Link>{' '}
            to create a real family group and invite people.
          </>
        ) : (
          'Real family groups need accounts, which are not available in this deployment.'
        )}
      </DemoNotice>

      <div className="sk-family-layout">
        <div className="sk-family-main">
          <Section id="fam-playlists" title="Shared playlists">
            <div className="sk-family-pls">
              {family.playlists.map((p) => (
                <SharedPlaylist key={p.id} playlist={p} members={family.members} role={role} />
              ))}
            </div>
            {role.canEdit && (
              <form
                className="sk-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  dispatch(familyActions.createSharedPlaylist(newName));
                  setNewName('');
                }}
              >
                <label className="visually-hidden" htmlFor="fam-new">
                  New shared playlist name
                </label>
                <input id="fam-new" className="sk-input" placeholder="New shared playlist" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} required />
                <Button type="submit" icon={Plus}>
                  Create
                </Button>
              </form>
            )}
          </Section>

          <Section id="fam-activity" title="Activity">
            {family.activity.length ? (
              <ol className="sk-activity">
                {family.activity.map((a) => (
                  <li key={a.id} className="sk-activity__item">
                    <span>{a.text}</span>
                    <span className="sk-subtle">{relativeTime(a.at)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="sk-muted">Nothing has happened in this room yet.</p>
            )}
          </Section>
        </div>

        <aside className="sk-family-side" aria-label="Room members">
          <div className="sk-card">
            <label className="sk-field__label" htmlFor="acting-as">
              Viewing as
            </label>
            <select id="acting-as" className="sk-select" value={family.actingMemberId} onChange={(e) => dispatch(familyActions.setActingMember(e.target.value))}>
              {family.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {FAMILY_ROLES[m.role].label}
                </option>
              ))}
            </select>
            <p className="sk-subtle sk-mt-2">
              {acting?.name} {role.canManage ? 'manages the room.' : role.canEdit ? 'can add and remove songs.' : 'can only listen.'}
            </p>
          </div>

          <div className="sk-card">
            <h2 className="sk-card__title">Members</h2>
            <ul className="sk-members">
              {family.members.map((m) => (
                <li key={m.id} className="sk-members__item">
                  <Avatar name={m.name} hue={m.hue} size={36} />
                  <span className="sk-members__name">{m.name}</span>
                  {role.canManage && m.role !== 'owner' ? (
                    <>
                      <label className="visually-hidden" htmlFor={`role-${m.id}`}>
                        Role for {m.name}
                      </label>
                      <select id={`role-${m.id}`} className="sk-select sk-select--sm" value={m.role} onChange={(e) => dispatch(familyActions.setMemberRole({ memberId: m.id, role: e.target.value }))}>
                        <option value="editor">{FAMILY_ROLES.editor.label}</option>
                        <option value="listener">{FAMILY_ROLES.listener.label}</option>
                      </select>
                      <IconButton icon={UserMinus} size="sm" label={`Remove ${m.name}`} onClick={() => dispatch(familyActions.removeMember(m.id))} />
                    </>
                  ) : (
                    <span className="sk-subtle">{FAMILY_ROLES[m.role].label}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="sk-card">
            <h2 className="sk-card__title">Invite someone</h2>
            {role.canManage ? (
              <>
                <div className="sk-inline-form">
                  <label className="visually-hidden" htmlFor="invite-role">
                    Invite role
                  </label>
                  <select id="invite-role" className="sk-select" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    <option value="listener">{FAMILY_ROLES.listener.label}</option>
                    <option value="editor">{FAMILY_ROLES.editor.label}</option>
                  </select>
                  <Button icon={UserPlus} onClick={() => dispatch(familyActions.createInvite(inviteRole))}>
                    Create code
                  </Button>
                </div>
                <p className="sk-subtle">Demo codes cannot be redeemed. Sign in to create real invitations.</p>
                {family.invites.length > 0 && (
                  <ul className="sk-invites">
                    {family.invites.map((inv) => (
                      <li key={inv.id} className="sk-invites__item">
                        <code className="sk-invites__code">{inv.code}</code>
                        <span className="sk-subtle">{FAMILY_ROLES[inv.role].label}</span>
                        <IconButton
                          icon={Copy}
                          size="sm"
                          label="Copy invite code"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(inv.code);
                              dispatch(showToast('Demo invite code copied', 'success'));
                            } catch {
                              dispatch(showToast('Copy is not available in this browser', 'warning'));
                            }
                          }}
                        />
                        <IconButton icon={Trash2} size="sm" label="Revoke invite" onClick={() => dispatch(familyActions.revokeInvite(inv.id))} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="sk-muted">Only the room owner can invite people.</p>
            )}
          </div>

          <Button variant="ghost" onClick={() => dispatch(familyActions.resetFamily())}>
            Reset demo room
          </Button>
        </aside>
      </div>
    </div>
  );
}
