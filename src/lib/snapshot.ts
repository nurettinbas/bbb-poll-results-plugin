import type {
  ChannelKey, LivePollRow, PollStatus, SharedOption, SharedPayload, SharedVoter,
} from './types';
import {
  MAX_COUNT, MAX_ID, MAX_LABEL, MAX_NAME, MAX_OPTIONS, MAX_QUESTION, MAX_VOTERS, PAYLOAD_VERSION,
} from './limits';
import { cleanCount, cleanId, cleanText } from './text';

export function statusOf(poll: { ended?: boolean | null; published?: boolean | null }): PollStatus {
  if (poll.published) return 'published';
  if (poll.ended) return 'closed';
  return 'live';
}

interface BuiltOptions {
  options: SharedOption[];
  respondents: number;
}

function buildOptions(poll: LivePollRow, withCorrect: boolean): BuiltOptions {
  const rows = [...(poll.responses || [])]
    .filter((row) => row && typeof row === 'object')
    .sort((a, b) => (Number(a.optionId) || 0) - (Number(b.optionId) || 0))
    .slice(0, MAX_OPTIONS);
  let respondents = 0;
  const options = rows.map((row) => {
    const option: SharedOption = {
      label: cleanText(row.optionDesc, MAX_LABEL),
      count: cleanCount(row.optionResponsesCount, MAX_COUNT) ?? 0,
    };
    if (withCorrect && poll.quiz && row.correctOption === true) option.correct = true;
    respondents = Math.max(respondents, cleanCount(row.pollResponsesCount, MAX_COUNT) ?? 0);
    return option;
  });
  return { options, respondents };
}

function buildVoters(poll: LivePollRow, options: SharedOption[]): { voters: SharedVoter[]; total: number } {
  const indexByLabel = new Map<string, number>();
  options.forEach((option, index) => {
    if (!indexByLabel.has(option.label)) indexByLabel.set(option.label, index);
  });
  const all: SharedVoter[] = [];
  for (const row of poll.users || []) {
    if (!row || typeof row !== 'object') continue;
    const answers = Array.from(new Set(
      (Array.isArray(row.optionDescIds) ? row.optionDescIds : [])
        .map((desc) => indexByLabel.get(cleanText(desc, MAX_LABEL)))
        .filter((index): index is number => index !== undefined),
    )).sort((a, b) => a - b);
    if (answers.length === 0) continue;
    const name = cleanText(row.user?.name, MAX_NAME);
    if (!name) continue;
    all.push({ name, answers });
  }
  all.sort((a, b) => a.name.localeCompare(b.name));
  return { voters: all.slice(0, MAX_VOTERS), total: all.length };
}

function base(poll: LivePollRow, audience: ChannelKey, built: BuiltOptions): SharedPayload {
  return {
    v: PAYLOAD_VERSION,
    pollId: cleanId(poll.pollId, MAX_ID),
    audience,
    question: cleanText(poll.questionText, MAX_QUESTION),
    multiple: poll.multipleResponses === true,
    secret: poll.secret === true,
    quiz: poll.quiz === true,
    status: statusOf(poll),
    respondents: built.respondents,
    options: built.options,
  };
}

/**
 * Payload for moderators: counts, quiz answer key and, unless the poll is anonymous, who answered what.
 * BBB itself only hides names of secret polls in its UI, so this is where anonymity is enforced.
 */
export function buildModsPayload(poll: LivePollRow): SharedPayload {
  const built = buildOptions(poll, true);
  const payload = base(poll, 'mods', built);
  if (!payload.secret) {
    const { voters, total } = buildVoters(poll, built.options);
    payload.voters = voters;
    payload.votersTotal = total;
  }
  return payload;
}

/** Payload for everyone: counts only. No names, user ids or quiz answer key. */
export function buildAllPayload(poll: LivePollRow): SharedPayload {
  return base(poll, 'all', buildOptions(poll, false));
}

export function buildPayload(poll: LivePollRow, channel: ChannelKey): SharedPayload {
  return channel === 'mods' ? buildModsPayload(poll) : buildAllPayload(poll);
}

/** Stable comparison key; payloads are built in a fixed field order. */
export function payloadKey(payload: SharedPayload): string {
  return JSON.stringify(payload);
}

/** Percentage of respondents, the way the BBB poll panel shows it. */
export function percentOf(count: number, respondents: number): number {
  if (respondents <= 0) return 0;
  return Math.round((count / respondents) * 100);
}
