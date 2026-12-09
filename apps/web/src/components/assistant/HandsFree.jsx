import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useAssistant } from '../../features/assistant/useAssistant.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { uiActions } from '../../features/ui/uiSlice.js';
import { handsFree } from '../../services/voice/handsFree.js';
import { onSpeakingChange } from '../../services/voice/speech.js';
/**
 * Mounted once in the app shell. Starts hands-free listening only when the listener turned it on
 * and agreed to the voice notice; pauses it while SK speaks; turns it off on a microphone error.
 */
export default function HandsFreeManager() {
  const dispatch = useDispatch();
  const { handsFree: enabled, voiceConsent, voiceLanguage } = useSelector((s) => s.settings);
  const voiceAllowed = useSelector((s) => s.admin.flags.voiceInput);
  const { run } = useAssistant();

  useEffect(() => {
    handsFree.configure({
      language: voiceLanguage,
      onWake: () => run('SK', { via: 'voice' }),
      onCommand: (text) => run(text, { via: 'voice' }),
    });
  }, [run, voiceLanguage]);

  useEffect(() => {
    if (enabled && voiceConsent && voiceAllowed) handsFree.start();
    else handsFree.stop();
  }, [enabled, voiceConsent, voiceAllowed]);

  useEffect(() => () => handsFree.stop(), []);
  useEffect(() => onSpeakingChange((speaking) => (speaking ? handsFree.suspend() : handsFree.resume())), []);
  useEffect(
    () =>
      handsFree.subscribe(({ state, error }) => {
        if ((state === 'error' || state === 'unsupported') && error) {
          dispatch(settingsActions.updateSettings({ handsFree: false }));
          dispatch(uiActions.showToast(error, 'error'));
        }
      }),
    [dispatch],
  );
  return null;
}
