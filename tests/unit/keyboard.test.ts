import { describe, expect, it } from 'vitest';
import { keyToAction } from '../../src/ui/keyboard';

const plain = { ctrlKey: false, metaKey: false, altKey: false };

describe('keyToAction', () => {
  it.each('0123456789'.split(''))('maps digit %s', (key) => {
    expect(keyToAction({ key, ...plain })).toEqual({ type: 'digit', digit: key });
  });

  it.each([
    ['+', '+'],
    ['-', '-'],
    ['*', '*'],
    ['x', '*'],
    ['X', '*'],
    ['/', '/'],
  ])('maps %j to operator %j', (key, operator) => {
    expect(keyToAction({ key, ...plain })).toEqual({ type: 'operator', operator });
  });

  it.each([
    ['.', { type: 'point' }],
    ['Enter', { type: 'equals' }],
    ['=', { type: 'equals' }],
    ['Backspace', { type: 'backspace' }],
    ['Escape', { type: 'clear' }],
    ['Delete', { type: 'clear' }],
  ])('maps %j', (key, action) => {
    expect(keyToAction({ key, ...plain })).toEqual(action);
  });

  it.each(['a', ',', 'e', ' ', 'Tab', 'Shift', 'F5', 'ArrowLeft', '%'])('ignores %j', (key) => {
    expect(keyToAction({ key, ...plain })).toBeNull();
  });

  it('ignores keys combined with Ctrl / Cmd / Alt so browser shortcuts keep working', () => {
    expect(keyToAction({ key: 'v', ctrlKey: true, metaKey: false, altKey: false })).toBeNull();
    expect(keyToAction({ key: '1', ctrlKey: true, metaKey: false, altKey: false })).toBeNull();
    expect(keyToAction({ key: '1', ctrlKey: false, metaKey: true, altKey: false })).toBeNull();
    expect(keyToAction({ key: '1', ctrlKey: false, metaKey: false, altKey: true })).toBeNull();
  });
});
