import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { parseYouTubeUrl } from '@sk/music-engine/providers/youtube';
import { isOfficialUpload } from '@sk/music-engine/playback/selectSource';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Shelf } from '../../components/discover/Discover.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { registerStreamTracks } from '../../services/playback/playbackService.js';
import { streamsApi } from '../../services/streams/streamsApi.js';

/** A pasted YouTube link: checked through oEmbed, played in the page's own video player. */
function YouTubeLinkResult({ videoId }) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let live = true;
    streamsApi.lookupYouTube(videoId).then((res) => {
      if (!live) return;
      if (!res.ok) setState({ status: 'error' });
      else setState({ status: 'ready', ids: registerStreamTracks([res.data]) });
    });
    return () => {
      live = false;
    };
  }, [videoId]);

  return (
    <Shelf id="res-youtube-link" title="From your link">
      {state.status === 'loading' && (
        <p className="sk-subtle" role="status">
          Finding song…
        </p>
      )}
      {state.status === 'error' && (
        <p className="sk-subtle" role="status">
          This video can’t be played here.
        </p>
      )}
      {state.status === 'ready' && <TrackList trackIds={state.ids} context={{ type: 'stream', id: videoId, label: 'Your link' }} label="Your link" numbered={false} showSource={false} />}
    </Shelf>
  );
}

/**
 * Any song, new or old: official YouTube uploads (only official channels; covers, remixes, shorts
 * and fan uploads are left out). The free YouTube quota is small, so this runs only when asked
 * (a tap), or by itself when nothing else matched the search.
 */
function ProviderSearch({ query, autoRun = false }) {
  const [state, setState] = useState({ status: 'idle' });
  const started = useRef(false);

  async function run() {
    started.current = true;
    setState({ status: 'loading' });
    const providers = await streamsApi.providers();
    const res = providers.youtube?.search ? await streamsApi.searchYouTube(query.slice(0, 120), 10) : null;
    if (!res?.ok) {
      setState({ status: 'empty' });
      return;
    }
    const kept = res.data.filter((t) => isOfficialUpload(t, query));
    setState({ status: 'ready', ids: registerStreamTracks(kept) });
  }

  useEffect(() => {
    if (autoRun && !started.current) run();
    // run() reads the current query; a new query mounts a new component (keyed by query).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  if (state.status === 'ready' && state.ids.length) {
    return (
      <Shelf id="res-streams" title="More songs">
        <TrackList trackIds={state.ids} context={{ type: 'stream', id: `youtube:${query}`, label: query }} label="More songs results" numbered={false} showSource={false} />
      </Shelf>
    );
  }
  return (
    <div className="sk-find-more">
      {state.status === 'empty' || state.status === 'ready' ? (
        <p className="sk-subtle" role="status">
          No more songs found. Try the song and the singer’s name.
        </p>
      ) : (
        <Button size="sm" variant="secondary" icon={Search} onClick={run} disabled={state.status === 'loading'}>
          {state.status === 'loading' ? 'Finding songs…' : 'Find more songs'}
        </Button>
      )}
    </div>
  );
}

/** Free, ad-free full songs (Audius artists, and Jamendo when it is set up). */
export function FreeSongResults({ query }) {
  const [state, setState] = useState({ status: 'loading', ids: [] });
  useEffect(() => {
    let live = true;
    (async () => {
      const providers = await streamsApi.providers();
      const q = query.slice(0, 120);
      const [audius, jamendo] = await Promise.all([
        providers.audius?.search !== false ? streamsApi.searchAudius(q, 10).catch(() => null) : null,
        providers.jamendo?.search ? streamsApi.searchJamendo(q, 10).catch(() => null) : null,
      ]);
      if (!live) return;
      const tracks = [audius, jamendo].flatMap((r) => (r?.ok ? r.data : [])).filter((t) => t.playbackType === 'direct_audio');
      setState({ status: 'ready', ids: registerStreamTracks(tracks) });
    })();
    return () => {
      live = false;
    };
  }, [query]);
  if (state.status === 'loading') return <p className="sk-subtle">Finding free songs…</p>;
  if (!state.ids.length) return <p className="sk-subtle">No free songs found for this search.</p>;
  return (
    <Shelf id="res-free-songs" title="Free & Ad-free songs">
      <TrackList trackIds={state.ids} context={{ type: 'free-search', id: query, label: query }} label="Free and ad-free songs" numbered={false} showSource={false} />
    </Shelf>
  );
}

export function StreamingResults({ query, autoRun = false }) {
  const videoId = parseYouTubeUrl(query);
  return videoId ? <YouTubeLinkResult videoId={videoId} /> : <ProviderSearch key={query} query={query} autoRun={autoRun} />;
}
