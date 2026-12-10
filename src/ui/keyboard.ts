/**
 * Physical keyboard -> calculator action mapping (pure, DOM-free).
 */
import type { Operator } from '../core/calculator';
import type { Action } from './inputController';

export interface KeyInput {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const OPERATOR_KEYS: Record<string, Operator> = {
  '+': '+',
  '-': '-',
  '*': '*',
  x: '*',
  X: '*',
  '/': '/',
};

const SPECIAL_KEYS: Record<string, Action> = {
  '.': { type: 'point' },
  Enter: { type: 'equals' },
  '=': { type: 'equals' },
  Backspace: { type: 'backspace' },
  Escape: { type: 'clear' },
  Delete: { type: 'clear' },
};

export function keyToAction(input: KeyInput): Action | null {
  // Leave Ctrl/Cmd/Alt combinations to the browser (copy, paste, reload...).
  if (input.ctrlKey || input.metaKey || input.altKey) return null;

  const { key } = input;
  if (/^[0-9]$/.test(key)) return { type: 'digit', digit: key };

  const operator = OPERATOR_KEYS[key];
  if (operator !== undefined) return { type: 'operator', operator };

  return SPECIAL_KEYS[key] ?? null;
}
