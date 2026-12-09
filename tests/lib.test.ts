import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllPayload, buildModsPayload, payloadKey, percentOf, statusOf,
} from '../src/lib/snapshot.ts';
import { ownEntries, parsePayload, pickShared } from '../src/lib/validate.ts';
import { createThrottle, type Clock } from '../src/lib/throttle.ts';
import { audienceFrom, channelsFor } from '../src/lib/audience.ts';
import { cleanId, cleanText } from '../src/lib/text.ts';
import type { ChannelEntry, LivePollRow } from '../src/lib/types.ts';

const OWNER = 'w_owner1';

function livePoll(overrides: Partial<LivePollRow> = {}): LivePollRow {
  return {
    pollId: 'poll-1',
    ownerId: OWNER,
    published: false,
    ended: false,
    secret: false,
    quiz: true,
    questionText: 'Hangisi?',
    multipleResponses: false,
    responses: [
      { optionId: 1, optionDesc: 'B', optionResponsesCount: 1, pollResponsesCount: 3, correctOption: false },
      { optionId: 0, optionDesc: 'A', optionResponsesCount: 2, pollResponsesCount: 3, correctOption: true },
    ],
    users: [
      { user: { name: 'Zeynep', userId: 'w_z' }, optionDescIds: ['A'] },
      { user: { name: 'Ali', userId: 'w_a' }, optionDescIds: ['B'] },
      { user: { name: 'Can', userId: 'w_c' }, optionDescIds: ['A'] },
      { user: { name: 'Bekleyen', userId: 'w_b' }, optionDescIds: [] },
    ],
    ...overrides,
  };
}

function entry(payload: unknown, createdBy = OWNER, entryId = 'e1', updatedAt = '2026-12-08T10:00:00Z'): ChannelEntry {
  return { entryId, createdBy, createdAt: updatedAt, updatedAt, payloadJson: payload };
}

const context = { ownerId: OWNER, pollId: 'poll-1', secret: false };

test('mods payload has counts, answer key and names in option order', () => {
  const payload = buildModsPayload(livePoll());
  assert.deepEqual(payload.options.map((o) => o.label), ['A', 'B']);
  assert.equal(payload.options[0].correct, true);
  assert.equal(payload.options[1].correct, undefined);
  assert.equal(payload.respondents, 3);
  assert.deepEqual(payload.voters?.map((v) => v.name), ['Ali', 'Can', 'Zeynep']);
  assert.deepEqual(payload.voters?.find((v) => v.name === 'Ali')?.answers, [1]);
  assert.equal(payload.votersTotal, 3);
});

test('everyone payload has no names, user ids or answer key', () => {
  const payload = buildAllPayload(livePoll());
  const text = JSON.stringify(payload);
  assert.equal(payload.voters, undefined);
  assert.equal(payload.votersTotal, undefined);
  assert.ok(!text.includes('Zeynep'));
  assert.ok(!text.includes('w_z'));
  assert.ok(!text.includes('correct'));
  assert.deepEqual(payload.options.map((o) => o.count), [2, 1]);
});

test('anonymous poll never carries names, even for moderators', () => {
  const payload = buildModsPayload(livePoll({ secret: true }));
  assert.equal(payload.voters, undefined);
  assert.ok(!JSON.stringify(payload).includes('Zeynep'));
});

test('receiver drops names for a secret poll even if a payload carries them', () => {
  const forged = { ...buildModsPayload(livePoll()), secret: false };
  const picked = pickShared([entry(forged)], 'mods', { ...context, secret: true });
  assert.ok(picked);
  assert.equal(picked!.voters, undefined);
  assert.equal(picked!.secret, true);
});

test('"all" channel strips names and answer key a sender may have added', () => {
  const sneaky = { ...buildModsPayload(livePoll()), audience: 'all' };
  const parsed = parsePayload(sneaky, 'all');
  assert.ok(parsed);
  assert.equal(parsed!.voters, undefined);
  assert.ok(parsed!.options.every((o) => o.correct === undefined));
});

test('entries not written by the poll owner are ignored', () => {
  const payload = buildAllPayload(livePoll());
  assert.equal(pickShared([entry(payload, 'w_other_mod')], 'all', context), null);
  assert.ok(pickShared([entry(payload)], 'all', context));
});

test('entries for another poll or channel are ignored', () => {
  assert.equal(pickShared([entry(buildAllPayload(livePoll({ pollId: 'old' })))], 'all', context), null);
  assert.equal(pickShared([entry(buildModsPayload(livePoll()))], 'all', context), null);
});

test('newest valid owner entry wins', () => {
  const older = entry(buildAllPayload(livePoll({ questionText: 'eski' })), OWNER, 'e1', '2026-12-08T10:00:00Z');
  const newer = entry(buildAllPayload(livePoll({ questionText: 'yeni' })), OWNER, 'e2', '2026-12-08T10:00:05Z');
  assert.equal(pickShared([newer, older], 'all', context)?.question, 'yeni');
  assert.equal(pickShared([older, newer], 'all', context)?.question, 'yeni');
});

test('invalid payloads are rejected', () => {
  const good = buildModsPayload(livePoll());
  const cases: unknown[] = [
    null,
    'text',
    [],
    { ...good, v: 2 },
    { ...good, pollId: '' },
    { ...good, pollId: 'has space' },
    { ...good, status: 'hacked' },
    { ...good, respondents: -1 },
    { ...good, respondents: 1.5 },
    { ...good, options: Array.from({ length: 51 }, () => ({ label: 'x', count: 0 })) },
    { ...good, options: [{ label: 'x', count: -3 }] },
    { ...good, options: [{ label: 'x', count: '3' }] },
    { ...good, options: 'nope' },
    { ...good, voters: 'nope' },
    { ...good, voters: [{ name: 'a' }] },
  ];
  for (const value of cases) assert.equal(parsePayload(value, 'mods'), null, JSON.stringify(value)?.slice(0, 80));
});

test('text is cleaned and capped; unknown fields are dropped', () => {
  const raw = {
    ...buildModsPayload(livePoll()),
    question: `A‮evil\u0000${'x'.repeat(600)}`,
    options: [{ label: '<img src=x onerror=alert(1)>', count: 1, extra: 'drop' }],
    voters: [{ name: 'N'.repeat(100), answers: [0, 0, 9, -1, 1.5] }],
    html: '<script>',
  };
  const parsed = parsePayload(raw, 'mods')!;
  assert.ok(parsed);
  assert.ok(!parsed.question.includes('‮'));
  assert.ok(!parsed.question.includes('\u0000'));
  assert.equal(Array.from(parsed.question).length, 500);
  assert.equal(parsed.options[0].label, '<img src=x onerror=alert(1)>'); // rendered as text, never as HTML
  assert.equal((parsed.options[0] as Record<string, unknown>).extra, undefined);
  assert.equal((parsed as unknown as Record<string, unknown>).html, undefined);
  assert.equal(parsed.voters![0].name.length, 64);
  assert.deepEqual(parsed.voters![0].answers, [0]);
});

test('voter list is capped and the real total is kept', () => {
  const users = Array.from({ length: 2100 }, (_, i) => ({ user: { name: `Kişi ${i}`, userId: `w_${i}` }, optionDescIds: ['A'] }));
  const payload = buildModsPayload(livePoll({ users }));
  assert.equal(payload.voters!.length, 2000);
  assert.equal(payload.votersTotal, 2100);
});

test('ownEntries keeps the newest entry for the poll and marks the rest stale', () => {
  const p = buildAllPayload(livePoll());
  const entries = [
    entry(p, OWNER, 'a', '2026-12-08T10:00:00Z'),
    entry(p, OWNER, 'b', '2026-12-08T10:00:09Z'),
    entry(buildAllPayload(livePoll({ pollId: 'old' })), OWNER, 'c'),
    entry(p, 'w_someone_else', 'd'),
  ];
  const result = ownEntries(entries, 'all', OWNER, 'poll-1');
  assert.equal(result.current?.entryId, 'b');
  assert.deepEqual(result.stale.sort(), ['a', 'c']);
  assert.deepEqual(ownEntries(entries, 'all', OWNER, null).stale.sort(), ['a', 'b', 'c']);
});

test('audience helpers', () => {
  assert.deepEqual(channelsFor('owner'), { mods: false, all: false });
  assert.deepEqual(channelsFor('moderators'), { mods: true, all: false });
  assert.deepEqual(channelsFor('everyone'), { mods: true, all: true });
  assert.deepEqual(channelsFor('selected'), { mods: true, all: false });
  assert.equal(audienceFrom({ mods: false, all: false }), 'owner');
  assert.equal(audienceFrom({ mods: true, all: false }), 'moderators');
  assert.equal(audienceFrom({ mods: true, all: true }), 'everyone');
});

test('status and percentages', () => {
  assert.equal(statusOf({ ended: false, published: false }), 'live');
  assert.equal(statusOf({ ended: true, published: false }), 'closed');
  assert.equal(statusOf({ ended: true, published: true }), 'published');
  assert.equal(percentOf(1, 3), 33);
  assert.equal(percentOf(5, 0), 0);
});

test('payload key changes only when content changes', () => {
  assert.equal(payloadKey(buildModsPayload(livePoll())), payloadKey(buildModsPayload(livePoll())));
  assert.notEqual(payloadKey(buildModsPayload(livePoll())), payloadKey(buildModsPayload(livePoll({ ended: true }))));
});

test('throttle: 100 quick values give one immediate send and one trailing send with the last value', () => {
  let now = 0;
  const timers: { at: number; fn: () => void }[] = [];
  const clock: Clock = {
    now: () => now,
    setTimeout: (fn, ms) => { const timer = { at: now + ms, fn }; timers.push(timer); return timer; },
    clearTimeout: (handle) => { const i = timers.indexOf(handle as never); if (i >= 0) timers.splice(i, 1); },
  };
  const sent: number[] = [];
  const throttle = createThrottle<number>((v) => sent.push(v), () => 1000, clock);
  for (let i = 1; i <= 100; i += 1) { now += 5; throttle.push(i); }
  assert.deepEqual(sent, [1]);
  now = 1005;
  timers.splice(0).forEach((timer) => timer.fn());
  assert.deepEqual(sent, [1, 100]);

  throttle.push(101);
  throttle.cancel();
  now = 5000;
  timers.splice(0).forEach((timer) => timer.fn());
  assert.deepEqual(sent, [1, 100]);
});

test('ids and text helpers', () => {
  assert.equal(cleanId('w_abc-1', 128), 'w_abc-1');
  assert.equal(cleanId('a b', 128), '');
  assert.equal(cleanId({ $ne: null }, 128), '');
  assert.equal(cleanText(42, 10), '');
  assert.equal(cleanText('  çok   boşluk ', 20), 'çok boşluk');
});
