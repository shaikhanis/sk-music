import { useSelector } from 'react-redux';

/**
 * Opt-in only (unchecked by default): copy this device's guest library into the account.
 * Shown only when the device has something to copy.
 */
export function ImportGuestChoice({ id, checked, onChange }) {
  const lib = useSelector((s) => s.library);
  const count = lib.likedTrackIds.length + lib.playlists.length + lib.savedAlbumIds.length + lib.followedArtistIds.length + lib.savedMovieIds.length;
  if (!count) return null;
  return (
    <div className="sk-check">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id}>
        Also add this device’s guest library to my account ({lib.likedTrackIds.length} liked songs, {lib.playlists.length} playlists). It stays on this device either way.
      </label>
    </div>
  );
}
