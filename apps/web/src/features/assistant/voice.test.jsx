import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/renderApp.jsx';
import { engine } from '../../services/engine.js';
import { localise } from './useAssistant.js';

// jsdom has no speech recognition. This stand-in implements the Web Speech API surface the app
// uses, so these tests check SK's handling of recognition events, not real speech recognition.
class FakeRecognition {
  static last = null;
  constructor() {
    FakeRecognition.last = this;
    this.started = false;
  }
  start() {
    this.started = true;
    this.onstart?.();
  }
  stop() {
    this.onend?.();
  }
  abort() {
    this.onend?.();
  }
  say(text, isFinal = true) {
    const result = [{ transcript: text }];
    result.isFinal = isFinal;
    this.onresult?.({ resultIndex: 0, results: [result] });
    if (isFinal) this.onend?.();
  }
  fail(error) {
    this.onerror?.({ error });
    this.onend?.();
  }
}

// The assistant page is a lazy chunk; compile it once before the first test's timeout starts.
beforeAll(() => import('../../pages/assistant/AssistantPage.jsx'), 60_000);

describe('voice input (stubbed speech recognition)', () => {
  afterEach(() => {
    delete window.SpeechRecognition;
    FakeRecognition.last = null;
  });

  it('asks for consent once, shows the live transcript and runs the spoken command', async () => {
    window.SpeechRecognition = FakeRecognition;
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    await user.click(await screen.findByRole('button', { name: /speak to sk \(english\)/i }));
    expect(screen.getByRole('dialog', { name: /use your voice with sk/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /allow and start/i }));
    expect(store.getState().settings.voiceConsent).toBe(true);
    expect(FakeRecognition.last.lang).toBe('en-IN');
    expect(screen.getByRole('button', { name: /stop listening/i })).toHaveAttribute('aria-pressed', 'true');

    act(() => FakeRecognition.last.say('play kishore', false));
    expect(screen.getByText('“play kishore”')).toBeInTheDocument();
    await act(async () => FakeRecognition.last.say('play kishore kumar romantic songs'));
    await vi.waitFor(() => expect(store.getState().player.isPlaying).toBe(true));
    const said = store.getState().assistant.messages.find((m) => m.role === 'user');
    expect(said).toMatchObject({ text: 'play kishore kumar romantic songs', via: 'voice' });
  });

  it('explains a blocked microphone', async () => {
    window.SpeechRecognition = FakeRecognition;
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    store.dispatch({ type: 'settings/updateSettings', payload: { voiceConsent: true } });
    await user.click(await screen.findByRole('button', { name: /speak to sk/i }));
    act(() => FakeRecognition.last.fail('not-allowed'));
    expect(await screen.findByText(/microphone access is blocked/i)).toBeInTheDocument();
  });

  it('uses the Hindi recogniser when Hindi is chosen', async () => {
    window.SpeechRecognition = FakeRecognition;
    const user = userEvent.setup();
    const { store } = renderApp('/assistant');
    store.dispatch({ type: 'settings/updateSettings', payload: { voiceConsent: true, voiceLanguage: 'hi-IN' } });
    await user.click(await screen.findByRole('button', { name: /speak to sk \(hindi\)/i }));
    expect(FakeRecognition.last.lang).toBe('hi-IN');
  });

  it('says so when the browser has no speech recognition', async () => {
    renderApp('/assistant');
    expect(await screen.findByText(/voice input is not supported in this browser/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /speak to sk/i })).toBeNull();
  });
});

describe('Hindi requests', () => {
  it('finds catalogue songs for a Hindi (Devanagari) request', () => {
    const text = 'अरिजीत सिंह के गाने बजाओ';
    const command = localise(engine.parseCommand(text), text);
    expect(command.intent).toBe('play');
    expect(engine.resolvePlay(command.params.query).kind).toBe('play');
  });
});
