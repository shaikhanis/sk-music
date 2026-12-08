import { forwardRef } from 'react';
import { Link } from 'react-router-dom';

/**
 * Button / link-button. Pass `to` for in-app navigation (renders a Link).
 * Variants: primary · secondary · ghost · danger · glow
 */
export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, to, href, className = '', children, type = 'button', ...rest },
  ref,
) {
  const classes = `sk-btn sk-btn--${variant} sk-btn--${size} ${className}`.trim();
  const content = (
    <>
      {Icon && <Icon className="sk-btn__icon" size={size === 'sm' ? 16 : 18} aria-hidden="true" />}
      {children && <span>{children}</span>}
      {IconRight && <IconRight className="sk-btn__icon" size={size === 'sm' ? 16 : 18} aria-hidden="true" />}
    </>
  );
  if (href) {
    // External links always open in a new tab without access to this window.
    return (
      <a ref={ref} href={href} className={classes} target="_blank" rel="noopener noreferrer" {...rest}>
        {content}
      </a>
    );
  }
  if (to) {
    return (
      <Link ref={ref} to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }
  return (
    <button ref={ref} type={type} className={classes} {...rest}>
      {content}
    </button>
  );
});

/** Icon-only button. `label` is required for screen readers and the tooltip. */
export const IconButton = forwardRef(function IconButton(
  { icon: Icon, label, size = 'md', variant = 'ghost', active = false, className = '', iconSize, ...rest },
  ref,
) {
  const px = iconSize ?? { sm: 16, md: 20, lg: 24, xl: 28 }[size];
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={`sk-icon-btn sk-icon-btn--${variant} sk-icon-btn--${size} ${active ? 'is-active' : ''} ${className}`.trim()}
      {...rest}
    >
      <Icon size={px} aria-hidden="true" />
    </button>
  );
});
