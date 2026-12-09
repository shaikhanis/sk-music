import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './Button.jsx';
import { lockScroll, registerOverlay } from '../../services/overlayHistory.js';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
// Sheets that slide up from the bottom and close with a downward swipe.
const SWIPEABLE = new Set(['sheet', 'nowplaying', 'drawer', 'dialog']);
const CLOSE_DISTANCE = 110; // px dragged down
const CLOSE_VELOCITY = 0.6; // px per ms

const narrow = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767.98px)').matches;

/**
 * Swipe down to close, from the grab handle, the header, or any element marked
 * `data-sheet-drag` (never from sliders, buttons or scrolled content).
 */
function useSwipeToClose(panelRef, enabled, onClose) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!enabled || !panel) return undefined;
    let start = null;
    const onDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const zone = e.target.closest('[data-sheet-drag], .sk-modal__grab, .sk-modal__header');
      if (!zone || e.target.closest('button, a, input, select, textarea, [role="slider"]') || !narrow()) return;
      start = { y: e.clientY, t: performance.now(), id: e.pointerId, dy: 0 };
      panel.style.transition = 'none';
    };
    const onMove = (e) => {
      if (!start || e.pointerId !== start.id) return;
      start.dy = Math.max(0, e.clientY - start.y);
      panel.style.transform = start.dy ? `translateY(${start.dy}px)` : '';
    };
    const onUp = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const { dy, t } = start;
      start = null;
      const velocity = dy / Math.max(1, performance.now() - t);
      panel.style.transition = '';
      if (dy > CLOSE_DISTANCE || (dy > 30 && velocity > CLOSE_VELOCITY)) {
        panel.style.transform = 'translateY(100%)';
        setTimeout(onClose, 160);
      } else {
        panel.style.transform = '';
      }
    };
    panel.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      panel.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [panelRef, enabled, onClose]);
}

/**
 * Accessible dialog: focus moves in and is trapped, Escape and the phone's Back button close it,
 * focus returns on close. Sheets close with a downward swipe on phones.
 * `variant`: 'dialog' (centred; a bottom sheet on phones), 'sheet' (bottom sheet), 'drawer'
 * (right side; a bottom sheet on phones), 'nowplaying' (the Now Playing sheet), 'immersive' (full screen).
 */
export function Modal({ open, onClose, title, description, variant = 'dialog', children, footer, hideTitle = false, className = '' }) {
  const panelRef = useRef(null);
  const titleId = useId();
  const descId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const panel = panelRef.current;
    const first = panel?.querySelector('[data-autofocus]') ?? panel?.querySelector(FOCUSABLE) ?? panel;
    first?.focus({ preventScroll: true });
    const unlock = lockScroll();
    const unregister = registerOverlay(() => closeRef.current());

    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      unregister();
      unlock();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  useSwipeToClose(panelRef, open && SWIPEABLE.has(variant), onClose);

  if (!open) return null;

  return createPortal(
    <div className={`sk-modal sk-modal--${variant}`}>
      <div className="sk-modal__scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className={`sk-modal__panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        {SWIPEABLE.has(variant) && <div className="sk-modal__grab" aria-hidden="true" />}
        <header className={`sk-modal__header ${hideTitle ? 'visually-hidden' : ''}`}>
          <div>
            <h2 id={titleId} className="sk-modal__title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="sk-modal__desc">
                {description}
              </p>
            )}
          </div>
          {!hideTitle && <IconButton icon={X} label="Close" onClick={onClose} />}
        </header>
        <div className="sk-modal__body">{children}</div>
        {footer && <footer className="sk-modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
