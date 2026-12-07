import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { IconButton } from './Button.jsx';

/**
 * Accessible action menu (menu button pattern): arrow keys move, Escape closes,
 * focus returns to the trigger. Rendered in a portal so it is never clipped.
 * items: [{ label, icon, onSelect, disabled }]
 */
export function Menu({ label = 'More options', items, icon = MoreHorizontal, size = 'sm', variant = 'ghost', children, triggerClassName = '' }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = 232;
    const estimatedHeight = items.length * 42 + 12;
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    const below = rect.bottom + 6;
    const top = below + estimatedHeight > window.innerHeight - 8 ? Math.max(8, rect.top - estimatedHeight - 6) : below;
    setPos({ top, left });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    const close = (event) => {
      if (menuRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  const onKeyDown = (event) => {
    const options = [...menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')];
    const index = options.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      options[(index + 1) % options.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      options[(index - 1 + options.length) % options.length]?.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  return (
    <>
      {(() => {
        const triggerProps = {
          ref: triggerRef,
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': open ? menuId : undefined,
          onClick: (e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          },
        };
        // Custom trigger content (e.g. an avatar) still gets the full menu-button semantics.
        return children ? (
          <button type="button" aria-label={label} title={label} className={triggerClassName} {...triggerProps}>
            {children}
          </button>
        ) : (
          <IconButton icon={icon} label={label} size={size} variant={variant} {...triggerProps} />
        );
      })()}
      {open &&
        createPortal(
          <ul id={menuId} ref={menuRef} role="menu" aria-label={label} className="sk-menu" style={{ top: pos.top, left: pos.left }} onKeyDown={onKeyDown}>
            {items.filter(Boolean).map(({ label: itemLabel, icon: Icon, onSelect, disabled }) => (
              <li key={itemLabel} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className="sk-menu__item"
                  disabled={disabled}
                  onClick={() => {
                    setOpen(false);
                    triggerRef.current?.focus();
                    onSelect();
                  }}
                >
                  {Icon && <Icon size={16} aria-hidden="true" />}
                  <span>{itemLabel}</span>
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
