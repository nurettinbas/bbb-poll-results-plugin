import * as React from 'react';
import { useState } from 'react';
import type { SharedPayload } from '../lib/types';
import { percentOf } from '../lib/snapshot';
import type { MessageKey, Translate } from '../i18n';
import { VoterList } from './voter-list';
import { button, chip, colors, muted } from './styles';

const STATUS_KEY: Record<SharedPayload['status'], MessageKey> = {
  live: 'statusLive',
  closed: 'statusClosed',
  published: 'statusPublished',
};

export interface ResultCardProps {
  t: Translate;
  payload: SharedPayload;
  /** Show the "who answered what" section (moderators and the owner; never for "all" payloads). */
  showVoters: boolean;
}

/** Results as plain text and CSS bars. No HTML from the payload is ever rendered. */
export function ResultCard({ t, payload, showVoters }: ResultCardProps): React.ReactElement {
  const [votersOpen, setVotersOpen] = useState(false);
  const voters = showVoters && !payload.secret ? payload.voters : undefined;
  const live = payload.status === 'live';

  return (
    <section aria-label={payload.question || t('untitled')}>
      <div style={{ margin: '0 0 8px' }}>
        <span
          style={{
            ...chip,
            background: live ? '#dcfce7' : colors.subtle,
            color: live ? colors.success : colors.muted,
            fontWeight: 600,
          }}
        >
          {t(STATUS_KEY[payload.status])}
        </span>
        {payload.secret ? <span style={chip}>{t('anonymous')}</span> : null}
        {payload.multiple ? <span style={chip}>{t('multiple')}</span> : null}
      </div>

      <p style={{ margin: '0 0 4px', fontWeight: 600, fontSize: 15, overflowWrap: 'anywhere' }}>
        {payload.question || t('untitled')}
      </p>
      <p style={{ ...muted, margin: '0 0 12px' }} aria-live="polite" aria-atomic="true">
        {t('respondents', { count: payload.respondents })}
      </p>

      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {payload.options.map((option, index) => {
          const percent = percentOf(option.count, payload.respondents);
          return (
            <li key={index} style={{ margin: '0 0 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, margin: '0 0 4px' }}>
                <span style={{ overflowWrap: 'anywhere', fontWeight: option.correct ? 600 : 400 }}>
                  {option.label}
                  {option.correct ? (
                    <span style={{ color: colors.success, marginInlineStart: 6 }}>✓ {t('correct')}</span>
                  ) : null}
                </span>
                <span style={{ whiteSpace: 'nowrap', color: colors.muted }}>
                  {t('votes', { count: option.count })} · {percent}%
                </span>
              </div>
              <div
                role="meter"
                aria-label={option.label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={`${percent}%`}
                style={{ height: 10, borderRadius: 999, background: colors.track, overflow: 'hidden' }}
              >
                <div
                  style={{
                    width: `${Math.min(percent, 100)}%`,
                    height: '100%',
                    background: option.correct ? colors.success : colors.primary,
                    transition: 'width 300ms ease',
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      {voters && voters.length > 0 ? (
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            aria-expanded={votersOpen}
            onClick={() => setVotersOpen((open) => !open)}
            style={{ ...button(false), width: '100%', margin: '0 0 8px' }}
          >
            {votersOpen ? t('votersHide') : t('votersShow', { count: payload.votersTotal ?? voters.length })}
          </button>
          {votersOpen ? (
            <VoterList t={t} voters={voters} options={payload.options} total={payload.votersTotal ?? voters.length} />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
