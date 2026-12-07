import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { libraryActions } from '../../features/library/librarySlice.js';
import { familyActions } from '../../features/family/familySlice.js';
import { selectSignedIn } from '../../features/auth/authSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api/client.js';
import { downloadJson } from '../../utils/download.js';

export default function PrivacySettingsPage() {
  useDocumentTitle('Privacy settings');
  const dispatch = useDispatch();
  const s = useSelector((st) => st.settings);
  const signedIn = useSelector(selectSignedIn);
  const { history, recentSearches } = useSelector((st) => st.library);
  const [confirmReset, setConfirmReset] = useState(false);
  const [exporting, setExporting] = useState(false);
  const set = (patch) => dispatch(settingsActions.updateSettings(patch));

  const exportData = async () => {
    setExporting(true);
    try {
      downloadJson('sk-music-my-data.json', await api('/users/me/export'));
      dispatch(showToast('Your data was downloaded.', 'success'));
    } catch (err) {
      dispatch(showToast(`Could not export your data: ${err.message}`, 'error'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Section
        id="set-privacy"
        title="Your data"
        description={
          signedIn
            ? 'Your library, playlists, history and settings are stored in your SK account so they follow you across devices. To find a recording, only the song title and artist are sent to SK’s streaming API.'
            : 'As a guest, everything below is stored only in this browser. To find a recording, only the song title and artist are sent to SK’s streaming API.'
        }
      >
        <Switch label="Remember listening history" description={`Used for Continue Listening and mixes. ${history.length} plays stored. Off stops recording new plays.`} checked={s.rememberHistory} onChange={(v) => set({ rememberHistory: v })} />
        <Switch label="Remember searches" description={`Shows your recent searches in the search box. ${recentSearches.length} stored.`} checked={s.rememberSearches} onChange={(v) => set({ rememberSearches: v })} />
        <Switch label="Personalised recommendations" description="Use your likes, follows and history for Made For You. Off gives everyone the same editorial picks." checked={s.personalised} onChange={(v) => set({ personalised: v })} />
        <div className="sk-settings-actions">
          <Button
            variant="secondary"
            icon={Trash2}
            disabled={!history.length}
            onClick={() => {
              dispatch(libraryActions.clearHistory());
              dispatch(showToast('Listening history cleared', 'success'));
            }}
          >
            Clear history
          </Button>
          <Button
            variant="secondary"
            icon={Trash2}
            disabled={!recentSearches.length}
            onClick={() => {
              dispatch(libraryActions.clearRecentSearches());
              dispatch(showToast('Recent searches cleared', 'success'));
            }}
          >
            Clear searches
          </Button>
        </div>
      </Section>

      {signedIn ? (
        <Section id="set-rights" title="Your rights" description="Under India’s Digital Personal Data Protection Act you can get a copy of your data and have it erased.">
          <div className="sk-settings-actions">
            <Button variant="secondary" icon={Download} onClick={exportData} disabled={exporting}>
              {exporting ? 'Preparing…' : 'Download my data'}
            </Button>
            <Button variant="danger" icon={Trash2} to="/settings/account#delete-account">
              Delete my account
            </Button>
          </div>
        </Section>
      ) : (
        <Section id="set-device" title="This device" description="Guest data never leaves this browser. Create an account to keep it across devices, export it or have it erased.">
          <div className="sk-settings-actions">
            <Button variant="danger" icon={RotateCcw} onClick={() => setConfirmReset(true)}>
              Reset demo data
            </Button>
          </div>
        </Section>
      )}

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all demo data?"
        description="Your likes, playlists, history, family room and settings on this device go back to the starting demo state."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={RotateCcw}
              onClick={() => {
                dispatch(libraryActions.resetLibrary());
                dispatch(familyActions.resetFamily());
                dispatch(settingsActions.resetSettings());
                dispatch(showToast('Demo data reset', 'success'));
                setConfirmReset(false);
              }}
            >
              Reset
            </Button>
          </>
        }
      >
        <p className="sk-muted">This cannot be undone.</p>
      </Modal>
    </>
  );
}
