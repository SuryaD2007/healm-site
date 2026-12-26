// The order a waitlist sign-up runs in (src/lib/waitlist-submit.ts), with fakes only: no browser, no network. The rules
// that read the reply load before anything is sent, one time limit covers the load and the request, and once the server
// has said yes nothing on the page can turn that into an error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { submitInOrder } from '../src/lib/waitlist-submit.ts';
import { OFFLINE_MESSAGE } from '../src/lib/waitlist-form.ts';
import { FAILED_MESSAGE, replyOutcome } from '../src/lib/waitlist-reply.ts';

type Steps = Parameters<typeof submitInOrder>[0];

const reply = (status: number, body: unknown) => ({ status, json: async () => body });
const never = <T>() => new Promise<T>(() => {});
/** Lets every waiting promise callback run. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
const OFFLINE = `error: ${OFFLINE_MESSAGE} (field false)`;

/** Runs a sign-up with fakes and records what happened, in order. `expire()` is the time limit running out. */
function run(fakes: Partial<Steps> = {}) {
  const log: string[] = [];
  let expire = () => {};
  let signal: AbortSignal | undefined;
  const finished = submitInOrder({
    setSending: (on) => void log.push(`sending ${on}`),
    startTimer: (onTimeout) => {
      log.push('timer on');
      expire = onTimeout;
      return () => void log.push('timer off');
    },
    showDone: () => void log.push('done'),
    showError: (message, aboutField) => void log.push(`error: ${message} (field ${aboutField})`),
    ...fakes,
    loadRules: () => {
      log.push('load');
      return (fakes.loadRules ?? (async () => replyOutcome))();
    },
    send: (s) => {
      log.push('send');
      signal = s;
      return (fakes.send ?? (async () => reply(200, { ok: true })))(s);
    },
  });
  return { log, finished, expire: () => expire(), signal: () => signal };
}

test('success: the rules load first, then the email goes, then the thank-you', async () => {
  const { log, finished } = run();
  // Before anything is waited for, so a second submit in the same moment is already ignored.
  assert.equal(log[0], 'sending true');
  await finished;
  assert.deepEqual(log, ['sending true', 'timer on', 'load', 'send', 'timer off', 'done', 'sending false']);
});

test('the rules fail to load: nothing is sent and the offline message shows', async () => {
  const { log, finished } = run({ loadRules: () => Promise.reject(new TypeError('chunk is gone')) });
  await finished;
  assert.deepEqual(log, ['sending true', 'timer on', 'load', 'timer off', OFFLINE, 'sending false']);
});

test('the rules take too long: nothing is sent, not even when they turn up later', async () => {
  let arrive!: (rules: typeof replyOutcome) => void;
  const { log, finished, expire } = run({ loadRules: () => new Promise((resolve) => (arrive = resolve)) });
  await settle();
  expire();
  await finished;
  arrive(replyOutcome);
  await settle();
  assert.deepEqual(log, ['sending true', 'timer on', 'load', 'timer off', OFFLINE, 'sending false']);
});

test('the request fails: the offline message', async () => {
  const { log, finished } = run({ send: () => Promise.reject(new TypeError('network')) });
  await finished;
  assert.deepEqual(log.slice(3), ['send', 'timer off', OFFLINE, 'sending false']);
});

test('the reply takes too long: the request is cut off and the offline message shows', async () => {
  const { log, finished, expire, signal } = run({ send: () => never() });
  await settle();
  assert.equal(signal()?.aborted, false);
  expire();
  await finished;
  assert.equal(signal()?.aborted, true);
  assert.deepEqual(log.slice(3), ['send', 'timer off', OFFLINE, 'sending false']);
});

test('the reply starts but its body never ends: the time limit still ends it', async () => {
  // Like a browser: cutting the request off makes the body fail too.
  const send: Steps['send'] = async (signal) => ({
    status: 200,
    json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
  });
  const { log, finished, expire } = run({ send });
  await settle();
  expire();
  await finished;
  assert.deepEqual(log.slice(3), ['send', 'timer off', OFFLINE, 'sending false']);
});

test('success with a showDone that throws: no error shows and the button is let go', async () => {
  const broken = new Error('the ring broke');
  const { log, finished } = run({
    showDone: () => {
      throw broken;
    },
  });
  // The page's own mistake surfaces in the console, never as a message to the person who just joined.
  await assert.rejects(finished, broken);
  assert.deepEqual(log.slice(3), ['send', 'timer off', 'sending false']);
});

test('a refusal shows the server’s words on the field', async () => {
  const { log, finished } = run({ send: async () => reply(400, { ok: false, error: 'Enter a valid email.' }) });
  await finished;
  assert.deepEqual(log.slice(3), ['send', 'timer off', 'error: Enter a valid email. (field true)', 'sending false']);
});

test('a reply that is not JSON goes through the reply rules, not the offline message', async () => {
  const send: Steps['send'] = async () => ({ status: 503, json: () => Promise.reject(new SyntaxError('not JSON')) });
  const { log, finished } = run({ send });
  await finished;
  assert.deepEqual(log.slice(3), ['send', 'timer off', `error: ${FAILED_MESSAGE} (field false)`, 'sending false']);
});

test('the form script runs through submitInOrder and ignores a second submit', () => {
  const script = readFileSync(new URL('../src/scripts/waitlist.ts', import.meta.url), 'utf8');
  assert.match(script, /private async submit\(\) \{\s*if \(this\.sending\) return;/);
  assert.match(script, /await submitInOrder\(\{/);
  assert.match(script, /private setSending\(on: boolean\) \{\s*this\.sending = on;/);
});
