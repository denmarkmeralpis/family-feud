import { describe, expect, it } from 'vitest';
import { isCode, isJoinMessage, normalizeCode, randomCode } from './protocol';

describe('codes', () => {
  it('generates valid codes that vary', () => {
    const codes = Array.from({ length: 200 }, randomCode);
    expect(codes.every(isCode)).toBe(true);
    expect(new Set(codes).size).toBeGreaterThan(150);
  });

  it('forgives how a code is typed', () => {
    expect(normalizeCode(' bk-tr ')).toBe('BKTR');
    expect(normalizeCode('bktrx')).toBe('BKTR');
  });

  it.each(['', 'BKT', 'BKTRX', 'bktr', 'BAKT', 'BKT1', null, 4])('rejects %j', (value) => {
    expect(isCode(value)).toBe(false);
  });
});

describe('isJoinMessage', () => {
  const key = 'k'.repeat(32);

  it('accepts boards, and hosts that bring a key', () => {
    expect(isJoinMessage({ type: 'join', role: 'board', code: 'BKTR' })).toBe(true);
    expect(isJoinMessage({ type: 'join', role: 'host', code: 'BKTR', key })).toBe(true);
  });

  it.each([
    null,
    'join',
    { type: 'join', role: 'host', code: 'BKTR' },
    { type: 'join', role: 'host', code: 'BKTR', key: '' },
    { type: 'join', role: 'admin', code: 'BKTR', key },
    { type: 'join', role: 'board', code: 'nope' },
    { type: 'state', role: 'board', code: 'BKTR' },
  ])('rejects %j', (value) => {
    expect(isJoinMessage(value)).toBe(false);
  });
});
