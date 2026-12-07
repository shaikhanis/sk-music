import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Check, Settings } from 'lucide-react';
import { GENRES, LANGUAGES, formatTotalDuration } from '@sk/shared';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Avatar, Chip, DemoNotice } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { selectSignedIn } from '../../features/auth/authSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

const HUES = [265, 330, 200, 150, 30, 0];

export default function ProfilePage() {
  useDocumentTitle('Profile');
  const dispatch = useDispatch();
  const settings = useSelector((s) => s.settings);
  const library = useSelector((s) => s.library);
  const signedIn = useSelector(selectSignedIn);
  const [name, setName] = useState(settings.displayName);

  const stats = useMemo(() => {
    const played = catalogue.getTracks(library.history.map((h) => h.trackId));
    const artistCounts = new Map();
    for (const t of played) for (const a of t.artistIds) artistCounts.set(a, (artistCounts.get(a) ?? 0) + 1);
    const top = [...artistCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => catalogue.getArtist(id));
    return { plays: played.length, seconds: played.reduce((s, t) => s + t.durationSec, 0), top };
  }, [library.history]);

  return (
    <div className="sk-page sk-page--narrow">
      <header className="sk-profile-head">
        <Avatar name={settings.displayName} hue={settings.avatarHue} size={96} />
        <div>
          <p className="sk-eyebrow">{signedIn ? 'Your SK account · synced across devices' : 'Guest profile · this device only'}</p>
          <h1 className="sk-page-head__title">{settings.displayName}</h1>
          <p className="sk-muted">
            {library.likedTrackIds.length} liked · {library.followedArtistIds.length} following · {library.playlists.length} playlists
          </p>
        </div>
      </header>

      <Section id="prof-identity" title="How you appear">
        <form
          className="sk-form"
          onSubmit={(e) => {
            e.preventDefault();
            dispatch(settingsActions.updateSettings({ displayName: name }));
            dispatch(showToast('Profile updated', 'success'));
          }}
        >
          <div className="sk-field">
            <label className="sk-field__label" htmlFor="prof-name">
              Display name
            </label>
            <div className="sk-inline-form">
              <input id="prof-name" className="sk-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
              <Button type="submit" icon={Check}>
                Save
              </Button>
            </div>
          </div>
          <fieldset className="sk-field">
            <legend className="sk-field__label">Avatar colour</legend>
            <div className="sk-hue-picker">
              {HUES.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`sk-hue ${settings.avatarHue === h ? 'is-selected' : ''}`}
                  style={{ background: `linear-gradient(135deg, hsl(${h} 80% 62%), hsl(${(h + 50) % 360} 85% 52%))` }}
                  aria-label={`Hue ${h}`}
                  aria-pressed={settings.avatarHue === h}
                  onClick={() => dispatch(settingsActions.updateSettings({ avatarHue: h }))}
                />
              ))}
            </div>
            <span className="sk-field__hint">Profile photos need secure storage and arrive with accounts.</span>
          </fieldset>
        </form>
      </Section>

      <Section id="prof-langs" title="Languages you listen to" description="Used for Home and Made For You. Choose as many as you like.">
        <div className="sk-chip-row">
          {LANGUAGES.map((l) => (
            <Chip key={l.id} selected={settings.preferredLanguages.includes(l.id)} onClick={() => dispatch(settingsActions.toggleListValue({ key: 'preferredLanguages', value: l.id }))}>
              {l.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section id="prof-genres" title="Favourite genres">
        <div className="sk-chip-row">
          {GENRES.map((g) => (
            <Chip key={g.id} selected={settings.favouriteGenres.includes(g.id)} onClick={() => dispatch(settingsActions.toggleListValue({ key: 'favouriteGenres', value: g.id }))}>
              {g.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section id="prof-stats" title="Your listening" description="Calculated from history stored in this browser.">
        <dl className="sk-stats">
          <div className="sk-stats__item">
            <dt>Plays recorded</dt>
            <dd>{stats.plays}</dd>
          </div>
          <div className="sk-stats__item">
            <dt>Time listened</dt>
            <dd>{formatTotalDuration(stats.seconds)}</dd>
          </div>
          <div className="sk-stats__item">
            <dt>Top artists</dt>
            <dd>
              {stats.top.length
                ? stats.top.map((a, i) => (
                    <span key={a.id}>
                      {i > 0 && ', '}
                      <Link className="sk-link" to={`/artist/${a.id}`}>
                        {a.name}
                      </Link>
                    </span>
                  ))
                : 'Not enough history yet'}
            </dd>
          </div>
        </dl>
      </Section>

      {signedIn ? (
        <Button variant="ghost" icon={Settings} to="/settings/account">
          Account & security
        </Button>
      ) : (
        <DemoNotice compact>
          This is a guest profile saved on this device. <Link className="sk-link" to="/register?next=/profile">Create an account</Link> to keep it across devices.
        </DemoNotice>
      )}
      <Button variant="ghost" icon={Settings} to="/settings/privacy">
        Privacy settings
      </Button>
    </div>
  );
}
