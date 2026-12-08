/**
 * Direct-audio adapter: ONE HTMLAudioElement for licensed audio files (e.g. Jamendo CC tracks).
 * Emits normalised events to the playback controller. It is only ever handed sources whose
 * `playbackType` is 'direct_audio' and whose rights allow streaming.
 */
export function createAudioAdapter({ createElement = () => new Audio() } = {}) {
  let audio = null;
  let current = null;
  let emit = () => {};
  let target = { volume: 1, muted: false };
  let fadeTimer = null;
  let fadePending = false;

  /** Starts each new song with a short fade-in instead of a hard cut. */
  function fadeIn() {
    clearInterval(fadeTimer);
    if (!audio || target.muted) return;
    const steps = 8;
    let i = 0;
    audio.volume = 0;
    fadeTimer = setInterval(() => {
      i += 1;
      if (!audio) return clearInterval(fadeTimer);
      audio.volume = Math.min(1, Math.max(0, (target.volume * i) / steps));
      if (i >= steps) clearInterval(fadeTimer);
      return undefined;
    }, 40);
  }

  const fire = (type, extra) => {
    if (current) emit({ type, ...extra });
  };

  function ensure() {
    if (audio) return audio;
    audio = createElement();
    audio.preload = 'auto';
    audio.addEventListener('playing', () => {
      if (fadePending) {
        fadePending = false;
        fadeIn();
      }
      fire('playing');
    });
    audio.addEventListener('pause', () => {
      if (!audio.ended) fire('paused');
    });
    audio.addEventListener('waiting', () => fire('buffering'));
    audio.addEventListener('stalled', () => fire('buffering'));
    audio.addEventListener('ended', () => fire('ended'));
    audio.addEventListener('loadedmetadata', () => fire('duration', { duration: Number.isFinite(audio.duration) ? audio.duration : 0 }));
    audio.addEventListener('durationchange', () => fire('duration', { duration: Number.isFinite(audio.duration) ? audio.duration : 0 }));
    audio.addEventListener('error', () => fire('error', { reason: audio.error?.code === 4 ? 'unavailable' : 'media_error' }));
    return audio;
  }

  return {
    kind: 'direct_audio',
    onEvent(handler) {
      emit = handler;
    },
    load(source, { autoplay }) {
      const el = ensure();
      current = source.id;
      fadePending = true;
      fire('loading');
      el.src = source.streamUrl;
      el.load();
      if (autoplay) this.play();
    },
    play() {
      if (!audio || !current) return;
      const attempt = audio.play();
      attempt?.catch?.((err) => {
        if (err?.name === 'NotAllowedError') fire('blocked');
        else if (err?.name !== 'AbortError') fire('error', { reason: 'media_error' });
      });
    },
    pause() {
      audio?.pause();
    },
    stop() {
      current = null; // silence events before tearing down
      clearInterval(fadeTimer);
      if (!audio) return;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
    seek(seconds) {
      if (audio && current && Number.isFinite(seconds)) audio.currentTime = Math.max(0, seconds);
    },
    setVolume(volume, muted) {
      target = { volume: Math.min(1, Math.max(0, volume)), muted };
      if (!audio) return;
      clearInterval(fadeTimer);
      audio.volume = target.volume;
      audio.muted = muted;
    },
    getPosition: () => (audio && current ? audio.currentTime || 0 : 0),
    getDuration: () => (audio && current && Number.isFinite(audio.duration) ? audio.duration : 0),
    isActive: () => Boolean(current),
  };
}
