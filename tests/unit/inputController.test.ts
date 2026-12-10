import { describe, expect, it } from 'vitest';
import {
  type Action,
  type CalcState,
  displayValue,
  initialState,
  reduce,
} from '../../src/ui/inputController';

/** Feeds a compact key sequence into the reducer, e.g. "12+3=" or "5*n3=" (n = toggle sign). */
function press(sequence: string, start: CalcState = initialState): CalcState {
  const map = (ch: string): Action => {
    if (/[0-9]/.test(ch)) return { type: 'digit', digit: ch };
    if (ch === '.') return { type: 'point' };
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') return { type: 'operator', operator: ch };
    if (ch === '=') return { type: 'equals' };
    if (ch === '<') return { type: 'backspace' };
    if (ch === 'C') return { type: 'clear' };
    if (ch === 'n') return { type: 'toggleSign' };
    throw new Error(`unknown key ${ch}`);
  };
  return [...sequence].reduce((state, ch) => reduce(state, map(ch)), start);
}

const show = (sequence: string) => displayValue(press(sequence));

describe('initial state', () => {
  it('displays 0', () => {
    expect(displayValue(initialState)).toBe('0');
    expect(initialState.expression).toBe('');
  });
});

describe('digit entry', () => {
  it('builds a number', () => expect(show('123')).toBe('123'));
  it('replaces the initial 0 (no leading zeros)', () => expect(show('0007')).toBe('7'));
  it('keeps a single 0', () => expect(show('000')).toBe('0'));
  it('allows zeros after the decimal point', () => expect(show('0.0005')).toBe('0.0005'));

  it('limits input to 15 digits and shows a notice', () => {
    const state = press('1234567890123456');
    expect(displayValue(state)).toBe('123456789012345');
    expect(state.notice).toMatch(/15 digits/);
  });

  it('clears the notice on the next valid key', () => {
    const state = press('1234567890123456C');
    expect(state.notice).toBeNull();
  });

  it('rejects a non-digit passed as digit (defensive)', () => {
    const state = reduce(press('5'), { type: 'digit', digit: 'x' });
    expect(displayValue(state)).toBe('5');
    expect(state.notice).not.toBeNull();
  });
});

describe('decimal point', () => {
  it('starts with 0. when nothing is typed', () => expect(show('.5')).toBe('0.5'));
  it('appends to a number', () => expect(show('3.14')).toBe('3.14'));

  it('blocks a second decimal point with a notice', () => {
    const state = press('1.2.3');
    expect(displayValue(state)).toBe('1.23');
    expect(press('1.2.').notice).toMatch(/decimal point/i);
  });

  it('after an operator starts a new operand with 0.', () => {
    expect(show('5+.5')).toBe('0.5');
    expect(show('5+.5=')).toBe('5.5');
  });
});

describe('operations', () => {
  it.each([
    ['12+3=', '15'],
    ['12-3=', '9'],
    ['12*3=', '36'],
    ['12/3=', '4'],
    ['0.1+0.2=', '0.3'],
    ['1/3=', '0.3333333333'],
    ['2.5*4=', '10'],
  ])('%s -> %s', (seq, expected) => expect(show(seq)).toBe(expected));

  it('shows the pending expression', () => {
    expect(press('12*').expression).toBe('12 ×');
    expect(press('12*3=').expression).toBe('12 × 3 =');
  });

  it('keeps showing the left operand while waiting for the right one', () => {
    expect(show('12*')).toBe('12');
  });

  it('replaces the operator when two are pressed in a row', () => {
    expect(press('12*+').expression).toBe('12 +');
    expect(show('12*+3=')).toBe('15');
  });

  it('chains operations left to right', () => {
    expect(show('2+3*4=')).toBe('20');
    expect(press('2+3*').expression).toBe('5 ×');
  });

  it('normalizes a dangling point in the left operand', () => {
    expect(press('5.+').expression).toBe('5 +');
  });

  it('equals with no operator does nothing', () => {
    expect(show('42=')).toBe('42');
  });

  it('equals without a second operand shows a notice', () => {
    const state = press('42+=');
    expect(displayValue(state)).toBe('42');
    expect(state.notice).toMatch(/second number/i);
  });

  it('typing after a result starts a new number', () => {
    expect(show('2+3=7')).toBe('7');
    expect(press('2+3=7').expression).toBe('');
  });

  it('an operator after a result continues from the result', () => {
    expect(show('2+3=*2=')).toBe('10');
  });

  it('a point after a result starts a new decimal', () => {
    expect(show('2+3=.5')).toBe('0.5');
  });

  it('ignores an invalid operator (defensive)', () => {
    const state = reduce(press('5'), { type: 'operator', operator: '%' as never });
    expect(state.operator).toBeNull();
    expect(state.notice).not.toBeNull();
  });
});

describe('negative numbers', () => {
  it('toggle sign on the current entry', () => {
    expect(show('5n')).toBe('-5');
    expect(show('5nn')).toBe('5');
    expect(show('5n+3=')).toBe('-2');
  });

  it('does not produce negative zero', () => {
    expect(show('n')).toBe('0');
  });

  it('typing minus right after an operator starts a negative operand', () => {
    expect(show('5*-')).toBe('-');
    expect(show('5*-3=')).toBe('-15');
  });

  it('toggle sign while waiting for an operand starts / cancels a negative operand', () => {
    expect(show('5*n')).toBe('-');
    expect(show('5*nn3=')).toBe('15');
  });

  it('a second operator after a lone minus replaces the operator', () => {
    const state = press('5*-+');
    expect(state.expression).toBe('5 +');
    expect(displayValue(state)).toBe('5');
  });

  it('toggle sign on a result negates it', () => {
    expect(show('2+3=n')).toBe('-5');
  });

  it('-0 followed by a digit becomes a negative number', () => {
    expect(show('5*-07=')).toBe('-35');
  });
});

describe('errors', () => {
  it('division by zero shows an error message', () => {
    const state = press('5/0=');
    expect(state.error).toMatch(/divide by zero/i);
    expect(displayValue(state)).toMatch(/divide by zero/i);
  });

  it('division by zero inside a chain shows the error', () => {
    expect(press('5/0+').error).toMatch(/divide by zero/i);
  });

  it('overflow shows an error', () => {
    expect(press('99999999*99999999=').error).toMatch(/too large/i);
  });

  it('a digit after an error starts fresh', () => {
    expect(show('5/0=7')).toBe('7');
    expect(press('5/0=7').error).toBeNull();
  });

  it('a point after an error starts fresh', () => {
    expect(show('5/0=.')).toBe('0.');
  });

  it('operators, equals and toggle sign are ignored while an error is shown', () => {
    for (const key of ['+', '=', 'n']) {
      expect(press(`5/0=${key}`).error).toMatch(/divide by zero/i);
    }
  });

  it('backspace clears an error', () => {
    expect(press('5/0=<')).toEqual(initialState);
  });
});

describe('backspace', () => {
  it('removes the last character', () => expect(show('123<')).toBe('12'));
  it('falls back to 0', () => expect(show('5<')).toBe('0'));
  it('falls back to 0 from a lone minus', () => expect(show('5n<<')).toBe('0'));
  it('removes the decimal point', () => expect(show('1.<')).toBe('1'));

  it('undoes a pending operator', () => {
    const state = press('12+<');
    expect(state.operator).toBeNull();
    expect(state.expression).toBe('');
    expect(displayValue(state)).toBe('12');
  });

  it('within the right operand, empties back to waiting state', () => {
    const state = press('12+3<');
    expect(state.operator).toBe('+');
    expect(displayValue(state)).toBe('12');
  });

  it('does not edit a computed result', () => {
    expect(show('2+3=<')).toBe('5');
  });
});

describe('clear', () => {
  it('resets everything', () => {
    expect(press('12+3C')).toEqual(initialState);
  });
});

describe('paste', () => {
  const paste = (text: string, start = initialState) => reduce(start, { type: 'paste', text });

  it('accepts a valid number and normalizes it', () => {
    expect(displayValue(paste(' -.5 '))).toBe('-0.5');
    expect(displayValue(paste('+12.75'))).toBe('12.75');
  });

  it('pastes into the right operand', () => {
    expect(displayValue(reduce(paste('2.5', press('4*')), { type: 'equals' }))).toBe('10');
  });

  it.each(['abc', '1e5', '3,14', '1.2.3', '', '1234567890123456'])('rejects %j with a notice', (text) => {
    const before = press('7');
    const after = paste(text, before);
    expect(displayValue(after)).toBe('7');
    expect(after.notice).toMatch(/paste/i);
  });

  it('pasting after a result replaces it', () => {
    const state = paste('9', press('2+3='));
    expect(displayValue(state)).toBe('9');
    expect(state.expression).toBe('');
  });

  it('pasting after an error recovers', () => {
    const state = paste('9', press('5/0='));
    expect(state.error).toBeNull();
    expect(displayValue(state)).toBe('9');
  });
});

describe('robustness', () => {
  it('ignores unknown actions', () => {
    const state = press('5');
    expect(reduce(state, { type: 'explode' } as never)).toBe(state);
  });

  it('never leaves the display in an invalid state under random input', () => {
    const keys = '0123456789.+-*/=<Cn';
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    let state = initialState;
    for (let i = 0; i < 5000; i++) {
      state = press(keys[Math.floor(random() * keys.length)]!, state);
      const shown = displayValue(state);
      if (state.error === null) {
        // Either a valid number, or a transient "-" / "0." style partial entry.
        expect(shown).toMatch(/^-?(?:\d+\.?\d*)?$/);
        expect(shown.replace(/\D/g, '').length).toBeLessThanOrEqual(15);
      }
    }
  });
});
