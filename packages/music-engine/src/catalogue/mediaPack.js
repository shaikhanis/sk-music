/**
 * The generated media file stores Apple URLs in a packed form to keep the bundle small.
 * These helpers turn them back into full https URLs (and only into Apple's own hosts).
 */
export function unpackArtwork(packed) {
  if (typeof packed !== 'string') return null;
  const m = packed.match(/^(\d{1,2})\|([\w/.\-%]+)$/);
  return m ? `https://is${m[1]}-ssl.mzstatic.com/image/thumb/${m[2]}/600x600bb.jpg` : null;
}

export function unpackPreview(packed) {
  if (typeof packed !== 'string' || !/^[\w/.\-%]+$/.test(packed)) return null;
  return `https://audio-ssl.itunes.apple.com/itunes-assets/${packed}`;
}

/** A link to the song on Apple Music (Apple's terms ask for one next to previews). */
export function appleMusicUrl({ itunesId, collectionId, country = 'IN' }) {
  if (!/^\d+$/.test(String(collectionId ?? ''))) return null;
  const store = String(country).toLowerCase();
  return `https://music.apple.com/${store}/album/${collectionId}${/^\d+$/.test(String(itunesId ?? '')) ? `?i=${itunesId}` : ''}`;
}

/** Packed song row → media for one catalogue track. */
export function unpackTrackMedia(row) {
  if (!Array.isArray(row)) return null;
  const [itunesId, collectionId, country, art, preview] = row;
  const sourceUrl = appleMusicUrl({ itunesId, collectionId, country });
  const previewUrl = unpackPreview(preview);
  return {
    itunesId: String(itunesId),
    artwork: unpackArtwork(art),
    preview: previewUrl ? { url: previewUrl, sourceUrl } : null,
    appleUrl: sourceUrl,
  };
}
