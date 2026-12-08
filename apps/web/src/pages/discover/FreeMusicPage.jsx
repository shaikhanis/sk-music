import { Link } from 'react-router-dom';
import { ARCHIVE_SHELVES } from '@sk/music-engine/providers/archive';
import { FreeMusicNote, FreeShelf } from '../../components/discover/FreeMusic.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

/** Free, full-length, legal music: Creative Commons netlabel releases from the Internet Archive. */
export default function FreeMusicPage() {
  useDocumentTitle('Free Music');
  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Full-length · free · Creative Commons</p>
        <h1 className="sk-page-head__title">Free Music</h1>
        <p className="sk-muted">Whole songs from independent artists who chose to share them. No previews, no ads.</p>
      </header>
      <FreeMusicNote />
      {Object.keys(ARCHIVE_SHELVES).map((id) => (
        <FreeShelf key={id} shelfId={id} />
      ))}
      <p className="sk-subtle">
        Film and label hits are not here: they are not free to stream. For those, SK plays the official YouTube upload or Apple’s 30-second preview. <Link className="sk-link" to="/settings/audio">Playback settings</Link>
      </p>
    </div>
  );
}
