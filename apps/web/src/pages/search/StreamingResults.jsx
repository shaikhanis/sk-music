import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { parseYouTubeUrl } from '@sk/music-engine/providers/youtube';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { registerStreamTracks } from '../../services/playback/playbackService.js';
import { streamsApi } from '../../services/streams/streamsApi.js';

const ERROR_TEXT = {
  not_embeddable: 'The owner of this video does not allow it to be played outside YouTube.',
  not_found: 'This video is private, removed or does not exist.',
  provider_not_configured: 'This provider is not configured on the server.',
  not_configured: 'The streaming API is not available in this build.',
  quota_exceeded: 'YouTube search quota is used up for today. Pasted YouTube links still work.',
  network_error: 'The streaming provider could not be reached.',
};
const errorText = (error) => ERROR_TEXT[error?.code] ?? error?.message ?? 'Something went wrong.';

/** A pasted YouTube link: looked up through oEmbed, played in the official player. */
function YouTubeLinkResult({ videoId }) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let live = true;
    streamsApi.lookupYouTube(videoId).then((res) => {
      if (!live) return;
      if (!res.ok) setState({ status: 'error', error: res.error });
      else setState({ status: 'ready', ids: registerStreamTracks([res.data]) });
    });
    return () => {
      live = false;
    };
  }, [videoId]);

  return (
    <Section id="res-youtube-link" title="YouTube link" description="Plays in YouTube's official embedded player, with YouTube's branding and controls.">
      {state.status === 'loading' && <p className="sk-subtle" role="status">Checking the video with YouTube…</p>}
      {state.status === 'error' && <p className="sk-playback-status is-unavailable" role="alert">Playback unavailable — {errorText(state.error)}</p>}
      {state.status === 'ready' && <TrackList trackIds={state.ids} context={{ type: 'stream', id: videoId, label: 'YouTube link' }} label="YouTube link" showSource={false} />}
    </Section>
  );
}

/**
 * Searches authorised streaming providers on request (YouTube search costs API quota, so it
 * never runs automatically). Results play in the official YouTube player or as licensed audio.
 */
function ProviderSearch({ query }) {
  const [state, setState] = useState({ status: 'idle' });

  async function run() {
    setState({ status: 'loading' });
    const providers = await streamsApi.providers();
    const [yt, jm] = await Promise.all([
      providers.youtube?.search ? streamsApi.searchYouTube(query.slice(0, 120), 8) : null,
      providers.jamendo?.search ? streamsApi.searchJamendo(query.slice(0, 120), 8) : null,
    ]);
    if (!yt && !jm) {
      setState({ status: 'error', message: 'No streaming provider is configured on the server yet. A pasted YouTube link still plays.' });
      return;
    }
    const sections = [
      yt && { id: 'youtube', title: 'YouTube · official player', res: yt },
      jm && { id: 'jamendo', title: 'Jamendo · licensed audio (CC, non-commercial)', res: jm },
    ]
      .filter(Boolean)
      .map((s) => (s.res.ok ? { ...s, ids: registerStreamTracks(s.res.data) } : { ...s, error: errorText(s.res.error) }));
    setState({ status: 'ready', sections });
  }

  return (
    <Section id="res-streams" title="Streaming sources" description="Search YouTube and licensed providers for playable recordings.">
      {state.status !== 'ready' && (
        <Button size="sm" variant="secondary" icon={Radio} onClick={run} disabled={state.status === 'loading'}>
          {state.status === 'loading' ? 'Searching providers…' : `Find “${query}” on streaming providers`}
        </Button>
      )}
      {state.status === 'error' && (
        <p className="sk-subtle" role="alert">
          {state.message}
        </p>
      )}
      {state.status === 'ready' &&
        state.sections.map((s) => (
          <div key={s.id} className="sk-stream-results">
            <h3 className="sk-eyebrow">{s.title}</h3>
            {s.error ? (
              <p className="sk-subtle">{s.error}</p>
            ) : s.ids.length ? (
              <TrackList trackIds={s.ids} context={{ type: 'stream', id: `${s.id}:${query}`, label: `${s.title}: ${query}` }} label={`${s.title} results`} showSource={false} />
            ) : (
              <p className="sk-subtle">No playable results.</p>
            )}
          </div>
        ))}
    </Section>
  );
}

export function StreamingResults({ query }) {
  const videoId = parseYouTubeUrl(query);
  return videoId ? <YouTubeLinkResult videoId={videoId} /> : <ProviderSearch query={query} />;
}
