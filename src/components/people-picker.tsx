import * as React from 'react';
import { useMemo, useState } from 'react';
import type { Candidate } from '../lib/selection';
import type { Translate } from '../i18n';
import { searchKey } from './voter-list';
import { colors, muted } from './styles';

export interface PeoplePickerProps {
  t: Translate;
  candidates: Candidate[];
  selected: string[];
  disabled: boolean;
  onChange: (selected: string[]) => void;
}

/** Checkbox list of participants for the "selected" audience. Changes apply at once. */
export function PeoplePicker({
  t, candidates, selected, disabled, onChange,
}: PeoplePickerProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const picked = useMemo(() => new Set(selected), [selected]);
  const rows = useMemo(() => {
    const needle = searchKey(query.trim());
    return needle ? candidates.filter((c) => searchKey(c.name).includes(needle)) : candidates;
  }, [candidates, query]);
  const presentCount = candidates.filter((c) => picked.has(c.key)).length;

  const toggle = (key: string) => {
    const next = new Set(picked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(Array.from(next));
  };
  const selectShown = () => onChange(Array.from(new Set([...selected, ...rows.map((c) => c.key)])));
  // Clearing keeps picks of people who are not in the meeting right now out of the list as well.
  const clear = () => onChange([]);

  if (candidates.length === 0) {
    return <p style={{ ...muted, margin: '12px 0 0' }}>{t('pickerEmpty')}</p>;
  }

  const link: React.CSSProperties = {
    border: 'none',
    background: 'none',
    padding: '8px 0',
    color: colors.primary,
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
  };

  return (
    <div style={{ margin: '12px 0 0' }} data-test="bbbPollResultsPicker">
      {candidates.length > 6 ? (
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value.slice(0, 64))}
          placeholder={t('pickerSearch')}
          aria-label={t('pickerSearch')}
          style={{
            boxSizing: 'border-box',
            width: '100%',
            minHeight: 40,
            padding: '8px 12px',
            border: `1px solid ${colors.border}`,
            borderRadius: 6,
            fontFamily: 'inherit',
            fontSize: 14,
            marginBottom: 8,
          }}
        />
      ) : null}
      <div
        role="group"
        aria-label={t('pickerLabel')}
        style={{
          maxHeight: 264,
          overflowY: 'auto',
          border: `1px solid ${colors.border}`,
          borderRadius: 6,
        }}
      >
        {rows.length === 0 ? (
          <p style={{ ...muted, padding: '10px 12px' }}>{t('noMatch')}</p>
        ) : rows.map((candidate) => (
          <label
            key={candidate.userId}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minHeight: 44,
              padding: '0 12px',
              borderBottom: `1px solid ${colors.border}`,
              cursor: disabled ? 'not-allowed' : 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={picked.has(candidate.key)}
              disabled={disabled}
              onChange={() => toggle(candidate.key)}
              style={{ width: 18, height: 18, margin: 0 }}
            />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{candidate.name}</span>
          </label>
        ))}
      </div>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap',
      }}
      >
        <span style={{ ...muted, fontSize: 13 }} aria-live="polite">
          {t('pickerCount', { count: presentCount })}
        </span>
        <span style={{ display: 'flex', gap: 16 }}>
          <button type="button" style={link} disabled={disabled} onClick={selectShown}>{t('pickerAll')}</button>
          {selected.length > 0 ? (
            <button type="button" style={link} disabled={disabled} onClick={clear}>{t('pickerClear')}</button>
          ) : null}
        </span>
      </div>
    </div>
  );
}
