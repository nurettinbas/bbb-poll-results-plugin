import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  candidatesOf, memberKey, parseStoredChoice, receiversKey, receiversOf,
} from '../src/lib/selection.ts';
import { parsePayload } from '../src/lib/validate.ts';
import { buildAllPayload, buildModsPayload } from '../src/lib/snapshot.ts';
import type { LivePollRow } from '../src/lib/types.ts';

const OWNER = 'w_owner1';

const members = [
  { userId: OWNER, extId: 'ext-owner', name: 'Owner', isModerator: true },
  { userId: 'w_mod2', extId: 'ext-mod', name: 'Mod', isModerator: true },
  { userId: 'w_bea', extId: 'ext-bea', name: 'Beyza', isModerator: false },
  { userId: 'w_can', extId: '', name: 'Can', isModerator: false },
  { userId: 'w_bot', extId: 'ext-bot', name: 'Bot', bot: true },
  { userId: 'w_old', extId: 'ext-old', name: 'Old role', role: 'MODERATOR' },
];

test('candidates exclude the owner, moderators and bots', () => {
  const list = candidatesOf(members, OWNER);
  assert.deepEqual(list.map((c) => c.userId), ['w_bea', 'w_can']);
  assert.equal(list[0].key, 'e:ext-bea');
  assert.equal(list[1].key, 'u:w_can');
  assert.deepEqual(candidatesOf(undefined, OWNER), []);
});

test('memberKey prefers the extId so a rejoin keeps the pick', () => {
  assert.equal(memberKey({ userId: 'w_new', extId: 'ext-bea' }), 'e:ext-bea');
  assert.equal(memberKey({ userId: 'w_x', extId: null }), 'u:w_x');
  assert.equal(memberKey({ userId: { $ne: null } as unknown }), '');
});

test('receivers follow the picked people who are in the meeting now', () => {
  const list = candidatesOf(members, OWNER);
  assert.deepEqual(receiversOf(list, ['e:ext-bea', 'e:ext-gone']), ['w_bea']);
  // Rejoin: same extId, new userId.
  const rejoined = candidatesOf([{ userId: 'w_bea2', extId: 'ext-bea', name: 'Beyza' }], OWNER);
  assert.deepEqual(receiversOf(rejoined, ['e:ext-bea']), ['w_bea2']);
  assert.deepEqual(receiversOf(list, []), []);
});

test('receiversKey is order independent, empty for none, and changes with the set', () => {
  assert.equal(receiversKey([]), '');
  assert.equal(receiversKey(['a', 'b']), receiversKey(['b', 'a']));
  assert.notEqual(receiversKey(['a']), receiversKey(['a', 'b']));
  assert.match(receiversKey(['w_bea']), /^[a-z0-9]{1,16}$/);
});

test('stored choice is validated', () => {
  assert.deepEqual(
    parseStoredChoice(JSON.stringify({ audience: 'selected', selected: ['e:x', 'bad', 5, 'u:w_1'] })),
    { audience: 'selected', selected: ['e:x', 'u:w_1'] },
  );
  assert.equal(parseStoredChoice(JSON.stringify({ audience: 'root', selected: [] })), null);
  assert.equal(parseStoredChoice('{not json'), null);
  assert.equal(parseStoredChoice(null), null);
});

test('rk is kept only on the moderators channel and only in a safe shape', () => {
  const poll: LivePollRow = {
    pollId: 'poll-1', ownerId: OWNER, published: false, ended: false, secret: false,
    questionText: 'Q', responses: [{ optionDesc: 'A', optionResponsesCount: 1, pollResponsesCount: 1 }], users: [],
  };
  const mods = { ...buildModsPayload(poll), rk: 'abc123' };
  assert.equal(parsePayload(mods, 'mods')?.rk, 'abc123');
  assert.equal(parsePayload({ ...mods, rk: '<script>' }, 'mods')?.rk, undefined);
  assert.equal(parsePayload({ ...buildAllPayload(poll), rk: 'abc123' }, 'all')?.rk, undefined);
});
