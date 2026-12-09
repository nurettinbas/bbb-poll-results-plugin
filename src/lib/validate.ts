import type {
  ChannelEntry, ChannelKey, PollStatus, SharedOption, SharedPayload, SharedVoter,
} from './types';
import {
  MAX_COUNT, MAX_ID, MAX_LABEL, MAX_NAME, MAX_OPTIONS, MAX_QUESTION, MAX_VOTERS, PAYLOAD_VERSION,
} from './limits';
import { cleanCount, cleanId, cleanText } from './text';

const STATUSES: PollStatus[] = ['live', 'closed', 'published'];

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseOptions(value: unknown, withCorrect: boolean): SharedOption[] | null {
  if (!Array.isArray(value) || value.length > MAX_OPTIONS) return null;
  const options: SharedOption[] = [];
  for (const raw of value) {
    if (!isObject(raw)) return null;
    const count = cleanCount(raw.count, MAX_COUNT);
    if (count === null) return null;
    const option: SharedOption = { label: cleanText(raw.label, MAX_LABEL), count };
    if (withCorrect && raw.correct === true) option.correct = true;
    options.push(option);
  }
  return options;
}

function parseVoters(value: unknown, optionCount: number): SharedVoter[] | null {
  if (!Array.isArray(value)) return null;
  const voters: SharedVoter[] = [];
  for (const raw of value.slice(0, MAX_VOTERS)) {
    if (!isObject(raw) || !Array.isArray(raw.answers)) return null;
    const name = cleanText(raw.name, MAX_NAME);
    const answers = raw.answers.filter(
      (index): index is number => Number.isInteger(index) && (index as number) >= 0 && (index as number) < optionCount,
    );
    if (!name || answers.length === 0) continue;
    voters.push({ name, answers: Array.from(new Set(answers)).slice(0, optionCount) });
  }
  return voters;
}

/**
 * Strict reader for a payload that came from the data channel. Anything unexpected makes the
 * whole payload invalid (null); unknown fields are dropped. The channel decides what may be kept:
 * the "all" payload never keeps names or the quiz answer key, whatever the sender put in it.
 */
export function parsePayload(raw: unknown, channel: ChannelKey): SharedPayload | null {
  if (!isObject(raw) || raw.v !== PAYLOAD_VERSION || raw.audience !== channel) return null;
  const pollId = cleanId(raw.pollId, MAX_ID);
  if (!pollId) return null;
  if (!STATUSES.includes(raw.status as PollStatus)) return null;
  const respondents = cleanCount(raw.respondents, MAX_COUNT);
  if (respondents === null) return null;
  const isMods = channel === 'mods';
  const options = parseOptions(raw.options, isMods);
  if (!options) return null;
  const payload: SharedPayload = {
    v: PAYLOAD_VERSION,
    pollId,
    audience: channel,
    question: cleanText(raw.question, MAX_QUESTION),
    multiple: raw.multiple === true,
    secret: raw.secret === true,
    quiz: raw.quiz === true,
    status: raw.status as PollStatus,
    respondents,
    options,
  };
  if (isMods && typeof raw.rk === 'string' && /^[a-z0-9]{1,16}$/.test(raw.rk)) payload.rk = raw.rk;
  if (isMods && !payload.secret && raw.voters !== undefined) {
    const voters = parseVoters(raw.voters, options.length);
    if (!voters) return null;
    payload.voters = voters;
    const total = cleanCount(raw.votersTotal, MAX_COUNT);
    payload.votersTotal = Math.max(total ?? voters.length, voters.length);
  }
  return payload;
}

export interface PickContext {
  /** Owner of the current poll, from v_poll (readable by every member). */
  ownerId: string;
  pollId: string;
  /** Current poll is anonymous according to v_poll; names are dropped even if a payload has them. */
  secret: boolean;
}

function timeOf(entry: ChannelEntry): number {
  const value = Date.parse(entry.updatedAt || entry.createdAt || '');
  return Number.isFinite(value) ? value : 0;
}

/**
 * The newest valid entry for the current poll written by the poll owner. Entries by anyone else
 * (another moderator, a presenter who is not the owner) are ignored, so results cannot be faked.
 */
export function pickShared(
  entries: ChannelEntry[] | undefined | null,
  channel: ChannelKey,
  context: PickContext,
): SharedPayload | null {
  if (!Array.isArray(entries) || !context.ownerId || !context.pollId) return null;
  let best: { payload: SharedPayload; time: number } | null = null;
  for (const entry of entries) {
    if (!entry || entry.createdBy !== context.ownerId) continue;
    const payload = parsePayload(entry.payloadJson, channel);
    if (!payload || payload.pollId !== context.pollId) continue;
    const time = timeOf(entry);
    if (!best || time >= best.time) best = { payload, time };
  }
  if (!best) return null;
  if (context.secret || best.payload.secret) {
    const { voters: _voters, votersTotal: _total, ...rest } = best.payload;
    return { ...rest, secret: true };
  }
  return best.payload;
}

export interface OwnEntries {
  /** The entry for the current poll that should be kept and updated. */
  current: ChannelEntry | null;
  /** Own entries of older polls and duplicates; safe to delete. */
  stale: string[];
}

/** Sorts the current user's own entries in one sub-channel into keep / delete. */
export function ownEntries(
  entries: ChannelEntry[] | undefined | null,
  channel: ChannelKey,
  userId: string,
  pollId: string | null,
): OwnEntries {
  const mine = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && entry.createdBy === userId && typeof entry.entryId === 'string')
    .sort((a, b) => timeOf(b) - timeOf(a));
  let current: ChannelEntry | null = null;
  const stale: string[] = [];
  for (const entry of mine) {
    const payload = parsePayload(entry.payloadJson, channel);
    if (!current && pollId && payload && payload.pollId === pollId) {
      current = entry;
    } else {
      stale.push(entry.entryId);
    }
  }
  return { current, stale };
}
