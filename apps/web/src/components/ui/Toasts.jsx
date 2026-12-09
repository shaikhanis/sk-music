import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { uiActions } from '../../features/ui/uiSlice.js';

const ICONS = { success: CircleCheck, warning: CircleAlert, info: Info };

function Toast({ toast }) {
  const dispatch = useDispatch();
  useEffect(() => {
    if (toast.sticky) return undefined;
    const t = setTimeout(() => dispatch(uiActions.dismissToast(toast.id)), 3800);
    return () => clearTimeout(t);
  }, [dispatch, toast.id, toast.sticky]);
  const Icon = ICONS[toast.tone] ?? Info;
  return (
    <li className={`sk-toast sk-toast--${toast.tone}`}>
      <Icon size={18} aria-hidden="true" />
      <span className="sk-toast__msg">{toast.message}</span>
      <button type="button" className="sk-toast__close" aria-label="Dismiss" onClick={() => dispatch(uiActions.dismissToast(toast.id))}>
        <X size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

export function Toasts() {
  const toasts = useSelector((s) => s.ui.toasts);
  return (
    <ol className="sk-toasts" aria-live="polite" aria-relevant="additions">
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} />
      ))}
    </ol>
  );
}
