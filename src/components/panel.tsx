import * as React from 'react';
import { useEffect, useState } from 'react';
import type { Audience, SharedPayload } from '../lib/types';
import { AUDIENCES } from '../lib/audience';
import type { MessageKey, Translate } from '../i18n';
import type { Candidate } from '../lib/selection';
import { ResultCard } from './result-card';
import { PeoplePicker } from './people-picker';
import { button, colors, heading, muted, notice, panel } from './styles';

const AUDIENCE_LABEL: Record<Audience, MessageKey> = {
  owner: 'audienceOwner',
  moderators: 'audienceModerators',
  selected: 'audienceSelected',
  everyone: 'audienceEveryone',
};

export interface OwnerState {
  /** Live results as the owner sees them (built locally, never read back from the channel). */
  payload: SharedPayload | null;
  audience: Audience;
  /** The chosen audience is not yet reflected in the data channel. */
  pending: boolean;
  /** Live results or the data channel cannot be used. */
  unavailable: boolean;
  onChange: (audience: Audience) => void;
  /** People the owner can pick for the "selected" audience (moderators always see). */
  candidates: Candidate[];
  /** Picked people (stable keys, may include people not in the meeting right now). */
  selected: string[];
  onSelect: (selected: string[]) => void;
}

export interface PanelContentProps {
  t: Translate;
  dir: 'ltr' | 'rtl';
  /** Present only for the owner of the current poll. */
  owner: OwnerState | null;
  /** What this user may see from the channel (moderators: mods payload first; viewers: all payload). */
  shared: SharedPayload | null;
  isModerator: boolean;
  hasPoll: boolean;
  /** The current poll could not be read at all (unsupported BBB schema). */
  queryFailed: boolean;
  revoked: boolean;
  ownerLeft: boolean;
  /** Tells the app the panel is on screen (badge handling, viewer button lifetime). */
  onVisible: (visible: boolean) => void;
}

function describe(t: Translate, audience: Audience, secret: boolean, pickedCount: number): string {
  if (audience === 'moderators') return t(secret ? 'describeModeratorsSecret' : 'describeModerators');
  if (audience === 'selected') {
    if (pickedCount === 0) return t('describeSelectedNone');
    return t(secret ? 'describeSelectedSecret' : 'describeSelected', { count: pickedCount });
  }
  if (audience === 'everyone') return t(secret ? 'describeEveryoneSecret' : 'describeEveryone');
  return t('describeOwner');
}

function OwnerControls({ t, owner }: { t: Translate; owner: OwnerState }): React.ReactElement {
  const [confirming, setConfirming] = useState(false);
  const secret = owner.payload?.secret === true;
  const quiz = owner.payload?.quiz === true;
  const disabled = owner.unavailable;
  const pickedKeys = new Set(owner.selected);
  const pickedCount = owner.candidates.filter((c) => pickedKeys.has(c.key)).length;

  const choose = (audience: Audience) => {
    if (disabled || audience === owner.audience) {
      setConfirming(false);
      return;
    }
    // Widening to everyone needs a second, explicit click; narrowing never does.
    if (audience === 'everyone') {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    owner.onChange(audience);
  };

  return (
    <div style={{ margin: '0 0 16px', paddingBottom: 16, borderBottom: `1px solid ${colors.border}` }}>
      <p id="bbb-poll-results-who" style={{ margin: '0 0 8px', fontWeight: 600 }}>{t('whoSees')}</p>
      <div
        role="radiogroup"
        aria-labelledby="bbb-poll-results-who"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 1,
          background: colors.border,
          border: `1px solid ${colors.border}`,
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        {AUDIENCES.map((audience) => {
          const selected = owner.audience === audience;
          return (
            <button
              key={audience}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => choose(audience)}
              data-test={`bbbPollResultsAudience-${audience}`}
              style={{
                minHeight: 44,
                padding: '0 6px',
                border: 'none',
                background: selected ? colors.primary : colors.surface,
                color: selected ? colors.primaryText : colors.text,
                fontFamily: 'inherit',
                fontSize: 14,
                fontWeight: selected ? 600 : 500,
                cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.6 : 1,
              }}
            >
              {t(AUDIENCE_LABEL[audience])}
            </button>
          );
        })}
      </div>

      {confirming ? (
        <div role="alertdialog" aria-live="assertive" style={{ ...notice, margin: '12px 0 0' }}>
          <p style={{ margin: '0 0 8px' }}>{t(quiz ? 'confirmEveryoneQuiz' : 'confirmEveryone')}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              style={button(true)}
              data-test="bbbPollResultsConfirmEveryone"
              onClick={() => { setConfirming(false); owner.onChange('everyone'); }}
            >
              {t('confirmYes')}
            </button>
            <button type="button" style={button(false)} onClick={() => setConfirming(false)}>
              {t('confirmNo')}
            </button>
          </div>
        </div>
      ) : (
        <p style={{ ...muted, margin: '8px 0 0' }} aria-live="polite">
          {owner.unavailable ? t('shareUnavailable') : owner.pending ? t('sharing') : describe(t, owner.audience, secret, pickedCount)}
        </p>
      )}

      {owner.audience === 'selected' && !confirming ? (
        <PeoplePicker
          t={t}
          candidates={owner.candidates}
          selected={owner.selected}
          disabled={disabled}
          onChange={owner.onSelect}
        />
      ) : null}
    </div>
  );
}

/** Content of the "Poll Results" sidekick panel. It only renders while the user has the panel open. */
export function PanelContent(props: PanelContentProps): React.ReactElement {
  const {
    t, dir, owner, shared, isModerator, hasPoll, queryFailed, revoked, ownerLeft, onVisible,
  } = props;

  useEffect(() => {
    onVisible(true);
    return () => onVisible(false);
  }, []);

  let body: React.ReactNode;
  if (owner) {
    body = (
      <>
        <OwnerControls t={t} owner={owner} />
        {owner.payload ? <ResultCard t={t} payload={owner.payload} showVoters /> : null}
      </>
    );
  } else if (shared) {
    body = (
      <>
        {ownerLeft && shared.status === 'live' ? <p role="status" style={notice}>{t('ownerLeft')}</p> : null}
        <p style={{ ...muted, margin: '0 0 12px', fontSize: 12 }}>
          {shared.audience === 'mods'
            ? t(isModerator ? 'sharedWithModerators' : 'sharedWithYou')
            : t('sharedWithEveryone')}
        </p>
        <ResultCard t={t} payload={shared} showVoters={shared.audience === 'mods'} />
      </>
    );
  } else if (revoked) {
    body = <p role="status" style={muted}>{t('revoked')}</p>;
  } else if (queryFailed) {
    body = <p role="status" style={muted}>{t('shareUnavailable')}</p>;
  } else if (!hasPoll) {
    body = <p style={muted}>{isModerator ? t('emptyOwnerHint') : t('emptyNoPoll')}</p>;
  } else {
    body = <p style={muted}>{t('emptyModerator')}</p>;
  }

  return (
    <div dir={dir} style={panel} data-test="bbbPollResultsPanel">
      <h2 style={heading}>{t('panelName')}</h2>
      {body}
    </div>
  );
}
