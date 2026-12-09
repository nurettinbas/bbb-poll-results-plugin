export const PAYLOAD_VERSION = 1 as const;
export const MAX_OPTIONS = 50;
export const MAX_LABEL = 200;
export const MAX_QUESTION = 500;
export const MAX_NAME = 64;
export const MAX_VOTERS = 2000;
export const MAX_COUNT = 1_000_000;
export const MAX_ID = 128;
/** Base write interval while votes stream in. */
export const WRITE_INTERVAL_MS = 1000;
/** Slower writes for large voter lists, so moderators are not flooded with big payloads. */
export const WRITE_INTERVAL_LARGE_MS = 3000;
export const LARGE_VOTER_COUNT = 500;
/** A push that has not shown up in the channel after this long may be retried. */
export const PENDING_PUSH_TIMEOUT_MS = 10000;
/** Most people the owner can pick for the "selected" audience. */
export const MAX_SELECTED = 300;
