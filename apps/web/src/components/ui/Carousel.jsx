import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './Button.jsx';

/**
 * Native scroll-snap carousel: touch and trackpad friendly, keyboard reachable
 * (each item is focusable content), with optional arrow controls on pointer devices.
 */
export function Carousel({ label, children, itemWidth = 'var(--sk-card-w, 176px)', gap = 'var(--sk-space-4)', className = '' }) {
  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    update();
    const el = trackRef.current;
    const observer = new ResizeObserver(update);
    if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [update, children]);

  const scrollBy = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const reduce = document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div className={`sk-carousel ${className}`} role="region" aria-label={label} style={{ '--sk-carousel-item': itemWidth, '--sk-carousel-gap': gap }}>
      <div className="sk-carousel__controls">
        <IconButton icon={ChevronLeft} label={`Scroll ${label} left`} size="sm" variant="soft" onClick={() => scrollBy(-1)} disabled={edges.start} />
        <IconButton icon={ChevronRight} label={`Scroll ${label} right`} size="sm" variant="soft" onClick={() => scrollBy(1)} disabled={edges.end} />
      </div>
      <ul className="sk-carousel__track" ref={trackRef} onScroll={update}>
        {[children].flat().filter(Boolean).map((child, i) => (
          <li className="sk-carousel__item" key={child.key ?? i}>
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
