import { useState } from 'react';
import { CloudOff, Download, Share } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { useInstallState, useOnline } from '../../hooks/usePwa.js';
import { promptInstall } from '../../services/pwa.js';

/** Shown while the device is offline. Music needs a connection; SK says so plainly. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="sk-offline" role="status">
      <CloudOff size={16} aria-hidden="true" />
      <span>You’re offline. Your library, playlists and settings are here, but songs need a connection to play.</span>
    </div>
  );
}

/** Install SK Music as an app, in the way this browser supports. */
export function InstallCard() {
  const state = useInstallState();
  const [result, setResult] = useState(null);
  if (state === 'installed') return <p className="sk-muted">SK Music is installed on this device.</p>;
  if (state === 'available') {
    return (
      <div className="sk-install">
        <p className="sk-muted">Add SK Music to your home screen or desktop. It opens in its own window, without the browser’s address bar.</p>
        <Button
          variant="primary"
          icon={Download}
          onClick={async () => {
            const outcome = await promptInstall();
            setResult(outcome === 'accepted' ? 'Installing…' : outcome === 'dismissed' ? 'Not installed. You can install later from here.' : null);
          }}
        >
          Install SK Music
        </Button>
        {result && (
          <p className="sk-subtle" role="status">
            {result}
          </p>
        )}
      </div>
    );
  }
  if (state === 'ios') {
    return (
      <p className="sk-muted">
        On iPhone and iPad: tap <Share size={14} aria-label="Share" /> Share in Safari, then <strong>Add to Home Screen</strong>.
      </p>
    );
  }
  return <p className="sk-muted">This browser has not offered to install SK Music. In Chrome or Edge, use the install icon in the address bar or the menu’s “Install app” / “Add to Home screen”.</p>;
}
