import { seededRandom } from '@sk/shared';

/**
 * Generates a gentle, original ambient sketch in the browser for the current demo track.
 * It is NOT the recorded song: the catalogue holds no audio rights. Each track gets a
 * deterministic key, tempo and progression derived from its id, mood and energy tags.
 */

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

function buildPattern(track) {
  const rand = seededRandom(track.id);
  const minor = track.moods.some((m) => ['sad', 'heartbreak', 'late-night'].includes(m));
  const scale = minor ? MINOR : MAJOR;
  const root = 50 + Math.floor(rand() * 7);
  const progressions = minor
    ? [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6]]
    : [[0, 5, 3, 4], [0, 4, 5, 3], [0, 3, 0, 4]];
  const progression = progressions[Math.floor(rand() * progressions.length)];
  const energy = track.energy ?? 3;
  const bpm = 64 + energy * 14;
  const arp = Array.from({ length: 8 }, () => Math.floor(rand() * 5));
  const density = 0.35 + energy * 0.12;
  const gates = arp.map(() => rand() < density);
  const chordAt = (degree) => [0, 2, 4].map((step) => {
    const index = degree + step;
    return root + scale[index % 7] + 12 * Math.floor(index / 7);
  });
  return { bpm, progression, chordAt, arp, gates, energy };
}

export function createToneEngine() {
  let ctx = null;
  let master = null;
  let bus = null;
  let timer = null;
  let pattern = null;
  let step = 0;
  let nextTime = 0;
  let volume = 0.8;

  const ensureContext = () => {
    if (ctx) return true;
    const AudioCtx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = volume * 0.3;
    const compressor = ctx.createDynamicsCompressor();
    master.connect(compressor);
    compressor.connect(ctx.destination);
    return true;
  };

  const voice = (freq, start, length, { type = 'sine', gain = 0.12, attack = 0.02, detune = 0 } = {}) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(env);
    env.connect(bus);
    osc.start(start);
    osc.stop(start + length + 0.05);
  };

  const scheduleStep = (time) => {
    const eighth = 60 / pattern.bpm / 2;
    const bar = Math.floor(step / 8) % pattern.progression.length;
    const chord = pattern.chordAt(pattern.progression[bar]);
    const inBar = step % 8;
    if (inBar === 0) {
      const barLength = eighth * 8;
      chord.forEach((note, i) => {
        voice(midiToHz(note), time, barLength * 1.1, { type: 'triangle', gain: 0.045, attack: 0.6, detune: i * 4 });
        voice(midiToHz(note + 12), time, barLength, { type: 'sine', gain: 0.025, attack: 0.8, detune: -6 });
      });
      voice(midiToHz(chord[0] - 12), time, barLength * 0.9, { type: 'sine', gain: 0.08, attack: 0.05 });
    }
    if (pattern.gates[inBar]) {
      const note = chord[pattern.arp[inBar] % 3] + (pattern.arp[inBar] > 2 ? 12 : 0) + 12;
      voice(midiToHz(note), time, eighth * 1.8, { type: 'sine', gain: 0.05 + pattern.energy * 0.008, attack: 0.008 });
    }
    step += 1;
  };

  const tick = () => {
    if (!ctx || !pattern || ctx.state !== 'running') return;
    const eighth = 60 / pattern.bpm / 2;
    while (nextTime < ctx.currentTime + 0.2) {
      scheduleStep(nextTime);
      nextTime += eighth;
    }
  };

  const releaseBus = () => {
    if (!bus) return;
    const old = bus;
    const now = ctx.currentTime;
    old.gain.cancelScheduledValues(now);
    old.gain.setValueAtTime(old.gain.value, now);
    old.gain.linearRampToValueAtTime(0, now + 0.25);
    setTimeout(() => old.disconnect(), 400);
    bus = null;
  };

  return {
    get supported() {
      return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
    },
    start(track) {
      if (!track || !ensureContext()) return;
      releaseBus();
      bus = ctx.createGain();
      bus.gain.setValueAtTime(0, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
      bus.connect(master);
      pattern = buildPattern(track);
      step = 0;
      nextTime = ctx.currentTime + 0.05;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!timer) timer = setInterval(tick, 50);
    },
    pause() {
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    },
    resume() {
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    },
    stop() {
      if (!ctx) return;
      releaseBus();
      pattern = null;
      clearInterval(timer);
      timer = null;
    },
    setVolume(next) {
      volume = next;
      if (master) master.gain.setTargetAtTime(next * 0.3, ctx.currentTime, 0.05);
    },
  };
}
