import { useEffect } from 'react';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · SK Music` : 'SK Music — Your Music. Your Mood. Your Universe.';
  }, [title]);
}
