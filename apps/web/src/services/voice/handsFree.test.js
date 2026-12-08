import { describe, expect, it, vi } from 'vitest';
import { createHandsFree } from './handsFree.js';

/** Minimal stand-in for the Web Speech API's SpeechRecognition. */
class FakeRecognition {
  static instances = [];
  constructor() {
    this.started = false;
    this.aborted = false;
    FakeRecognition.instances.push(this);
  }
  start() {
    this.started = true;
  }
  abort() {
    this.aborted = true;
  }
  hear(text) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
  }
}

function setup({ visible = true, recognition = FakeRecognition } = {}) {
  FakeRecognition.instances = [];
  const listeners = {};
  const doc = {
    visibilityState: visible ? 'visible' : 'hidden',
    addEventListener: (type, fn) => {
      listeners[type] = fn;
    },
    removeEventListener: (type) => {
      delete listeners[type];
    },
  };
  const timers = [];
  const hf = createHandsFree({
    getRecognition: () => recognition,
    doc,
    setTimeoutFn: (fn, ms) => timers.push({ fn, ms }) - 1,
    clearTimeoutFn: () => {},
  });
  const onWake = vi.fn();
  const onCommand = vi.fn();
  hf.configure({ onWake, onCommand, language: 'en-IN' });
  const setVisible = (v) => {
    doc.visibilityState = v ? 'visible' : 'hidden';
    listeners.visibilitychange?.();
  };
  const latest = () => FakeRecognition.instances.at(-1);
  return { hf, onWake, onCommand, setVisible, latest, timers };
}

describe('hands-free "Hey SK"', () => {
  it('does nothing until turned on', () => {
    const { hf } = setup();
    expect(FakeRecognition.instances).toHaveLength(0);
    expect(hf.getState().state).toBe('off');
  });

  it('listens continuously once on, and ignores speech without the wake phrase', () => {
    const { hf, onWake, onCommand, latest } = setup();
    hf.start();
    expect(latest()).toMatchObject({ started: true, continuous: true, lang: 'en-IN' });
    expect(hf.getState().state).toBe('listening');
    latest().hear('pass me the salt please');
    expect(onWake).not.toHaveBeenCalled();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('runs a command said in the same breath as the wake phrase', () => {
    const { hf, onCommand, latest } = setup();
    hf.start();
    latest().hear('Hey SK play Tum Hi Ho');
    expect(onCommand).toHaveBeenCalledWith('play tum hi ho');
  });

  it('wakes on the phrase alone and takes the next sentence as the command', () => {
    const { hf, onWake, onCommand, latest } = setup();
    hf.start();
    latest().hear('hey SK');
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(hf.getState().state).toBe('awake');
    latest().hear('play something romantic');
    expect(onCommand).toHaveBeenCalledWith('play something romantic');
    expect(hf.getState().state).toBe('listening');
  });

  it('stops the microphone when the tab is hidden and starts again when it is back', () => {
    const { hf, setVisible, latest } = setup();
    hf.start();
    const first = latest();
    setVisible(false);
    expect(first.aborted).toBe(true);
    expect(hf.getState().state).toBe('paused');
    setVisible(true);
    expect(latest()).not.toBe(first);
    expect(latest().started).toBe(true);
  });

  it('does not start while the tab is hidden', () => {
    const { hf } = setup({ visible: false });
    hf.start();
    expect(FakeRecognition.instances).toHaveLength(0);
    expect(hf.getState().state).toBe('paused');
  });

  it('pauses while SK speaks so it never hears itself', () => {
    const { hf, latest } = setup();
    hf.start();
    const first = latest();
    hf.suspend();
    expect(first.aborted).toBe(true);
    hf.resume();
    expect(latest()).not.toBe(first);
  });

  it('turns itself off with a clear reason when the microphone is blocked', () => {
    const { hf, latest } = setup();
    hf.start();
    latest().onerror({ error: 'not-allowed' });
    expect(hf.getState()).toEqual({ state: 'error', error: expect.stringMatching(/microphone access is blocked/i) });
    latest().onend();
    expect(FakeRecognition.instances).toHaveLength(1); // no restart
  });

  it('says so when the browser has no speech recognition', () => {
    const { hf } = setup({ recognition: null });
    hf.start();
    expect(hf.getState().state).toBe('unsupported');
  });

  it('treats the next sentence as an answer after SK asks a question', () => {
    const { hf, onCommand, latest } = setup();
    hf.start();
    hf.expectReply();
    latest().hear('romantic');
    expect(onCommand).toHaveBeenCalledWith('romantic');
  });
});
