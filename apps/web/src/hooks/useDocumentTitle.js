import { useEffect } from 'react';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · SK Music Universe` : 'SK Music Universe';
  }, [title]);
}
