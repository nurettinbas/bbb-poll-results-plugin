/** Who the owner shares the live results with. */
export type Audience = 'owner' | 'moderators' | 'selected' | 'everyone';

/**
 * Data channel sub-channels. "mods" entries are pushed with receivers [MODERATOR, owner] plus, for the
 * "selected" audience, the chosen users; "all" entries have no receivers.
 */
export type ChannelKey = 'mods' | 'all';

export type PollStatus = 'live' | 'closed' | 'published';

/**
 * Current poll as every meeting member can read it (BBB 3.0 view v_poll, Hasura role bbb_client).
 * No counts or answers here: those are owner-only until the poll is published.
 */
export interface PollRow {
  pollId: string;
  ownerId: string;
  published: boolean;
  ended: boolean;
  secret: boolean;
  questionText?: string | null;
  type?: string | null;
  quiz?: boolean | null;
}

export interface LiveResponseRow {
  optionId?: number | null;
  optionDesc?: string | null;
  optionResponsesCount?: number | null;
  pollResponsesCount?: number | null;
  correctOption?: boolean | null;
}

export interface LiveUserRow {
  user?: { name?: string | null; userId?: string | null } | null;
  optionDescIds?: string[] | null;
}

/** Live poll as only the owner can read it (same shape as the BBB client's getCurrentPollData). */
export interface LivePollRow extends PollRow {
  multipleResponses?: boolean | null;
  responses?: LiveResponseRow[] | null;
  users?: LiveUserRow[] | null;
}

export interface SharedOption {
  label: string;
  count: number;
  /** Quiz answer key. Only ever present in the moderators payload. */
  correct?: boolean;
}

export interface SharedVoter {
  name: string;
  /** Indexes into options. */
  answers: number[];
}

/** What is written to the data channel. Version 1. */
export interface SharedPayload {
  v: 1;
  pollId: string;
  audience: ChannelKey;
  question: string;
  multiple: boolean;
  secret: boolean;
  quiz: boolean;
  status: PollStatus;
  respondents: number;
  options: SharedOption[];
  /** Moderators payload only, never for secret polls. */
  voters?: SharedVoter[];
  /** Number of voters before the cap was applied. */
  votersTotal?: number;
  /**
   * "mods" payload only: short hash of the extra receivers the entry was pushed to (empty or absent
   * = moderators only). Lets the owner see that the receivers changed and push a new entry.
   */
  rk?: string;
}

/** Row returned by the SDK data channel hook (only the fields this plugin reads). */
export interface ChannelEntry {
  entryId: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
  payloadJson: unknown;
}
