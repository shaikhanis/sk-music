import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { authActions, selectSignedIn } from '../features/auth/authSlice.js';
import { api } from '../services/api/client.js';

const POLL_MS = 60_000;

/** Keeps the unread count fresh while signed in: on sign-in, every minute while visible, and on return. */
export function useNotificationPoll() {
  const dispatch = useDispatch();
  const signedIn = useSelector(selectSignedIn);
  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      api('/notifications')
        .then((r) => live && dispatch(authActions.setUnread(r.unread)))
        .catch(() => {});
    };
    check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [signedIn, dispatch]);
}
