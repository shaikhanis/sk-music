import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers.js';

// Real speech recognition needs a microphone and the browser maker's speech service, which
// automated browsers do not have. This stand-in implements the Web Speech API events SK uses,
// so it tests SK's handling of a recognised sentence — not speech recognition itself.
const FAKE_RECOGNITION = () => {
  class FakeRecognition {
    start() {
      window.__lastRecognition = this;
      this.onstart?.();
    }
    stop() {
      this.onend?.();
    }
    abort() {
      this.onend?.();
    }
  }
  window.SpeechRecognition = FakeRecognition;
  window.__say = (text) => {
    const rec = window.__lastRecognition;
    const result = [{ transcript: text }];
    result.isFinal = true;
    rec.onresult({ resultIndex: 0, results: [result] });
    rec.onend();
  };
};

test('tap to talk: consent, listening state, spoken command runs', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_RECOGNITION);
  await page.goto('/assistant');
  await page.getByRole('button', { name: /speak to sk \(english\)/i }).click();
  await page.getByRole('button', { name: /allow and start/i }).click();
  await expect(page.getByRole('button', { name: /stop listening/i })).toBeVisible();
  await expect(page.getByText(/listening in english/i)).toBeVisible();
  await page.evaluate(() => window.__say('next song'));
  await expect(page.locator('.sk-convo__msg.is-user').last()).toContainText('next song');
  await expect(page.locator('.sk-convo__msg.is-sk').last()).toContainText(/start something first|skipping/i);
  expect(errors).toEqual([]);
});

test('browsers without speech recognition get a clear message', async ({ page }) => {
  await page.addInitScript(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
  });
  await page.goto('/assistant');
  await expect(page.getByText(/voice input is not supported in this browser/i)).toBeVisible();
});
