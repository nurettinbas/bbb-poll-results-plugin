import type * as React from 'react';

/** Neutral palette close to the BBB 3.0 client; text uses the client's font. */
export const colors = {
  text: '#1f2937',
  muted: '#6b7280',
  border: '#e5e7eb',
  surface: '#ffffff',
  subtle: '#f3f4f6',
  track: '#eef2f7',
  primary: '#0f70d7',
  primaryText: '#ffffff',
  success: '#047857',
  warning: '#92400e',
  warningBg: '#fef3c7',
};

export const panel: React.CSSProperties = {
  boxSizing: 'border-box',
  padding: 16,
  fontFamily: 'inherit',
  fontSize: 14,
  lineHeight: 1.45,
  color: colors.text,
  height: '100%',
  overflowY: 'auto',
};

export const heading: React.CSSProperties = {
  margin: '0 0 12px',
  fontSize: 16,
  fontWeight: 600,
};

export const muted: React.CSSProperties = { color: colors.muted, margin: 0 };

export const notice: React.CSSProperties = {
  margin: '0 0 12px',
  padding: '8px 12px',
  borderRadius: 6,
  background: colors.warningBg,
  color: colors.warning,
};

export const chip: React.CSSProperties = {
  display: 'inline-block',
  padding: '2px 8px',
  borderRadius: 999,
  background: colors.subtle,
  color: colors.muted,
  fontSize: 12,
  marginInlineEnd: 6,
};

export function button(primary: boolean, disabled = false): React.CSSProperties {
  return {
    minHeight: 44,
    padding: '8px 14px',
    borderRadius: 6,
    border: primary ? 'none' : `1px solid ${colors.border}`,
    background: primary ? colors.primary : colors.surface,
    color: primary ? colors.primaryText : colors.text,
    fontFamily: 'inherit',
    fontSize: 14,
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1,
  };
}
