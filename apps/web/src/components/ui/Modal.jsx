import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './Button.jsx';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible dialog: focus moves in and is trapped, Escape closes, focus returns on close.
 * `variant`: 'dialog' (centred), 'sheet' (bottom on mobile), 'drawer' (right side), 'immersive' (full screen).
 */
export function Modal({ open, onClose, title, description, variant = 'dialog', children, footer, hideTitle = false, className = '' }) {
  const panelRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const panel = panelRef.current;
    const first = panel?.querySelector('[data-autofocus]') ?? panel?.querySelector(FOCUSABLE) ?? panel;
    first?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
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
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [open, onClose]);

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
