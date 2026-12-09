import * as React from 'react';
import { useMemo, useState } from 'react';
import type { SharedOption, SharedVoter } from '../lib/types';
import type { Translate } from '../i18n';
import { colors, muted } from './styles';

const ROW_HEIGHT = 40;

/** Locale-neutral search key: case and accents ignored, Turkish dotless/dotted i matched to i. */
export function searchKey(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase();
}
const VIEWPORT = 360;
const OVERSCAN = 6;

export interface VoterListProps {
  t: Translate;
  voters: SharedVoter[];
  options: SharedOption[];
  total: number;
}

/** Searchable, windowed list: only the visible rows are rendered, so 2000 names stay cheap. */
export function VoterList({ t, voters, options, total }: VoterListProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [scrollTop, setScrollTop] = useState(0);

  const rows = useMemo(() => {
    const needle = searchKey(query.trim());
    const list = voters.map((voter) => ({
      name: voter.name,
      answer: voter.answers.map((index) => options[index]?.label ?? '').filter(Boolean).join(', '),
    }));
    return needle ? list.filter((row) => searchKey(row.name).includes(needle)) : list;
  }, [voters, options, query]);

  const height = Math.min(VIEWPORT, Math.max(rows.length, 1) * ROW_HEIGHT);
  const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(rows.length, Math.ceil((scrollTop + height) / ROW_HEIGHT) + OVERSCAN);

  return (
    <div>
      <input
        type="search"
        value={query}
        maxLength={64}
        placeholder={t('search')}
        aria-label={t('search')}
        onChange={(event) => { setQuery(event.target.value); setScrollTop(0); }}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          minHeight: 40,
          padding: '6px 10px',
          margin: '0 0 8px',
          border: `1px solid ${colors.border}`,
          borderRadius: 6,
          fontFamily: 'inherit',
          fontSize: 14,
        }}
      />
      {rows.length === 0 ? (
        <p style={muted}>{t('noMatch')}</p>
      ) : (
        <div
          role="list"
          style={{ height, overflowY: 'auto', position: 'relative', border: `1px solid ${colors.border}`, borderRadius: 6 }}
          onScroll={(event) => setScrollTop((event.target as HTMLDivElement).scrollTop)}
        >
          <div style={{ height: rows.length * ROW_HEIGHT, position: 'relative' }}>
            {rows.slice(first, last).map((row, offset) => (
              <div
                role="listitem"
                key={`${first + offset}:${row.name}`}
                style={{
                  position: 'absolute',
                  top: (first + offset) * ROW_HEIGHT,
                  insetInlineStart: 0,
                  insetInlineEnd: 0,
                  height: ROW_HEIGHT,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '0 10px',
                  borderBottom: `1px solid ${colors.subtle}`,
                  boxSizing: 'border-box',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.name}</span>
                <span style={{ color: colors.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '50%' }}>
                  {row.answer}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {total > voters.length ? (
        <p style={{ ...muted, marginTop: 6, fontSize: 12 }}>{t('moreVoters', { count: total - voters.length })}</p>
      ) : null}
    </div>
  );
}
