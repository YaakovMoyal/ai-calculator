/**
 * Calculator input state machine (pure, DOM-free).
 *
 * Every key press, keyboard shortcut or paste becomes an `Action`, and
 * `reduce()` returns the next state. Invalid input is blocked at the source
 * (double decimal point, more than 15 digits, leading zeros, non-numeric
 * paste...) and explained through a transient `notice`. Calculations go through
 * the validated core (`calculate`), so the UI can never compute on bad data.
 */
import { calculate, isOperator, type Operator } from '../core/calculator';
import { MAX_DIGITS, countDigits, parseDecimal } from '../core/validation';

export interface CalcState {
  /** Operand being typed. '' = waiting for the right operand, '-' = negative operand started. */
  current: string;
  /** Left operand (normalized) once an operator was chosen. */
  previous: string | null;
  operator: Operator | null;
  /** `current` holds a computed result: the next digit starts a new number. */
  fresh: boolean;
  /** Secondary display line, e.g. "12 ×" or "12 × 3 =". */
  expression: string;
  /** Calculation error shown instead of a number (e.g. division by zero). */
  error: string | null;
  /** Transient message explaining why the last input was rejected. */
  notice: string | null;
}

export type Action =
  | { type: 'digit'; digit: string }
  | { type: 'point' }
  | { type: 'operator'; operator: Operator }
  | { type: 'equals' }
  | { type: 'backspace' }
  | { type: 'clear' }
  | { type: 'toggleSign' }
  | { type: 'paste'; text: string };

export const OPERATOR_SYMBOLS: Record<Operator, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

export const initialState: CalcState = Object.freeze({
  current: '0',
  previous: null,
  operator: null,
  fresh: false,
  expression: '',
  error: null,
  notice: null,
});

const NOTICES = {
  maxDigits: `Maximum ${MAX_DIGITS} digits.`,
  onePoint: 'A number has only one decimal point.',
  needOperand: 'Enter a second number first.',
  invalidKey: 'Invalid input.',
} as const;

/** The value shown on the main display. */
export function displayValue(state: CalcState): string {
  if (state.error !== null) return state.error;
  if (state.current === '' && state.previous !== null) return state.previous;
  return state.current;
}

/** Start from a clean slate after an error, otherwise just drop the last notice. */
function ready(state: CalcState): CalcState {
  return state.error !== null ? initialState : { ...state, notice: null };
}

/** Begin a new number when the display holds a finished result. */
function editable(state: CalcState): CalcState {
  return state.fresh ? { ...state, current: '', fresh: false, expression: '' } : state;
}

function withNotice(state: CalcState, notice: string): CalcState {
  return { ...state, notice };
}

function errorState(message: string, expression: string): CalcState {
  return { ...initialState, error: message, expression };
}

const isPartial = (text: string) => text === '' || text === '-';

function inputDigit(state: CalcState, digit: string): CalcState {
  if (!/^[0-9]$/.test(digit)) return withNotice(state, NOTICES.invalidKey);
  const s = editable(ready(state));
  const cur = s.current;

  if (cur === '0') return { ...s, current: digit };
  if (cur === '-0') return { ...s, current: `-${digit}` };
  if (countDigits(cur) >= MAX_DIGITS) return withNotice(s, NOTICES.maxDigits);
  return { ...s, current: cur + digit };
}

function inputPoint(state: CalcState): CalcState {
  const s = editable(ready(state));
  if (s.current.includes('.')) return withNotice(s, NOTICES.onePoint);
  return { ...s, current: isPartial(s.current) ? `${s.current}0.` : `${s.current}.` };
}

function inputOperator(state: CalcState, operator: Operator): CalcState {
  if (!isOperator(operator)) return withNotice(state, NOTICES.invalidKey);
  if (state.error !== null) return state;
  const s = ready(state);
  const symbol = OPERATOR_SYMBOLS[operator];

  // Waiting for the right operand: "-" starts a negative number, anything else swaps the operator.
  if (isPartial(s.current) && s.previous !== null) {
    if (operator === '-' && s.current === '') return { ...s, current: '-' };
    return { ...s, current: '', operator, expression: `${s.previous} ${symbol}` };
  }

  let left: string;
  if (s.previous !== null && s.operator !== null) {
    // Chained operation: evaluate what we have so far (left to right).
    const result = calculate(s.previous, s.operator, s.current);
    if (!result.ok) return errorState(result.message, s.expression);
    left = result.display;
  } else {
    const parsed = parseDecimal(s.current);
    /* v8 ignore next -- the state machine never stores an invalid operand */
    if (!parsed.ok) return errorState(parsed.message, '');
    left = parsed.normalized;
  }

  return { ...s, previous: left, operator, current: '', fresh: false, expression: `${left} ${symbol}` };
}

function inputEquals(state: CalcState): CalcState {
  if (state.error !== null) return state;
  const s = ready(state);
  if (s.previous === null || s.operator === null) return s;
  if (isPartial(s.current)) return withNotice(s, NOTICES.needOperand);

  const right = parseDecimal(s.current);
  const rightText = right.ok ? right.normalized : s.current;
  const expression = `${s.previous} ${OPERATOR_SYMBOLS[s.operator]} ${rightText} =`;

  const result = calculate(s.previous, s.operator, s.current);
  if (!result.ok) return errorState(result.message, expression);

  return { ...initialState, current: result.display, fresh: true, expression };
}

function inputBackspace(state: CalcState): CalcState {
  if (state.error !== null) return initialState;
  const s = ready(state);
  if (s.fresh) return s;

  // Nothing typed after the operator: undo the operator.
  if (s.current === '' && s.previous !== null) {
    return { ...s, current: s.previous, previous: null, operator: null, expression: '' };
  }

  let next = s.current.slice(0, -1);
  if (isPartial(next) && s.operator === null) next = '0';
  return { ...s, current: next };
}

function inputToggleSign(state: CalcState): CalcState {
  if (state.error !== null) return state;
  const s = ready(state);
  const cur = s.current;

  if (cur === '' && s.previous !== null) return { ...s, current: '-' };
  if (cur === '-') return { ...s, current: '' };
  if (cur.startsWith('-')) return { ...s, current: cur.slice(1) };
  if (Number(cur) === 0) return s; // never create negative zero
  return { ...s, current: `-${cur}` };
}

function inputPaste(state: CalcState, text: string): CalcState {
  const parsed = parseDecimal(text);
  if (!parsed.ok) return withNotice(state, `Paste rejected: ${parsed.message}`);
  const s = editable(ready(state));
  return { ...s, current: parsed.normalized };
}

export function reduce(state: CalcState, action: Action): CalcState {
  switch (action.type) {
    case 'digit':
      return inputDigit(state, action.digit);
    case 'point':
      return inputPoint(state);
    case 'operator':
      return inputOperator(state, action.operator);
    case 'equals':
      return inputEquals(state);
    case 'backspace':
      return inputBackspace(state);
    case 'clear':
      return initialState;
    case 'toggleSign':
      return inputToggleSign(state);
    case 'paste':
      return inputPaste(state, action.text);
    default:
      return state;
  }
}
