import { useEffect, useRef, useState } from 'react';
import { Radio } from 'lucide-react';
import { parseYouTubeUrl } from '@sk/music-engine/providers/youtube';
import { isOfficialUpload } from '@sk/music-engine/playback/selectSource';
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
 * Searches beyond the SK catalogue: official YouTube uploads of any song (new, old, any language)
 * and licensed Jamendo audio. YouTube search uses API quota (about 100 searches a day by default),
 * so it runs on request, or by itself only when the catalogue has nothing for the query.
 * Only official uploads are shown: `isOfficialUpload` drops fan, lyric and cover channels,
 * remixes, shorts and jukeboxes. Results play in the official YouTube player.
 */
function ProviderSearch({ query, autoRun = false }) {
  const [state, setState] = useState({ status: 'idle' });
  const started = useRef(false);

  async function run() {
    started.current = true;
    setState({ status: 'loading' });
    const providers = await streamsApi.providers();
    const [yt, jm] = await Promise.all([
      providers.youtube?.search ? streamsApi.searchYouTube(query.slice(0, 120), 10) : null,
      providers.jamendo?.search ? streamsApi.searchJamendo(query.slice(0, 120), 8) : null,
    ]);
    if (!yt && !jm) {
      setState({
        status: 'error',
        message: 'Searching every song on YouTube is not switched on for this site yet (the site owner adds a YouTube API key). Songs in the SK catalogue and pasted YouTube links still play.',
      });
      return;
    }
    const sections = [
      yt && { id: 'youtube', title: 'YouTube · official uploads', res: yt, official: true },
      jm && { id: 'jamendo', title: 'Jamendo · licensed audio (CC, non-commercial)', res: jm },
    ]
      .filter(Boolean)
      .map((s) => {
        if (!s.res.ok) return { ...s, error: errorText(s.res.error) };
        const kept = s.official ? s.res.data.filter((t) => isOfficialUpload(t, query)) : s.res.data;
        return { ...s, ids: registerStreamTracks(kept), hidden: s.res.data.length - kept.length };
      });
    setState({ status: 'ready', sections });
  }

  useEffect(() => {
    if (autoRun && !started.current) run();
    // run() reads the current query; a new query mounts a new component (keyed by query).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  return (
    <Section id="res-streams" title="More songs from YouTube" description="Official uploads of any song, new or old, in any language. They play in YouTube's official player.">
      {state.status !== 'ready' && (
        <Button size="sm" variant="secondary" icon={Radio} onClick={run} disabled={state.status === 'loading'}>
          {state.status === 'loading' ? 'Searching YouTube…' : `Search YouTube for “${query}”`}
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
              <>
                <TrackList trackIds={s.ids} context={{ type: 'stream', id: `${s.id}:${query}`, label: `${s.title}: ${query}` }} label={`${s.title} results`} showSource={false} />
                {s.hidden > 0 && <p className="sk-subtle">{s.hidden} other {s.hidden === 1 ? 'upload was' : 'uploads were'} left out: not from an official channel, or a cover, remix, short or jukebox.</p>}
              </>
            ) : (
              <p className="sk-subtle">No official upload found for this search. Try the song and the singer&apos;s name.</p>
            )}
          </div>
        ))}
    </Section>
  );
}

export function StreamingResults({ query, autoRun = false }) {
  const videoId = parseYouTubeUrl(query);
  return videoId ? <YouTubeLinkResult videoId={videoId} /> : <ProviderSearch key={query} query={query} autoRun={autoRun} />;
}
