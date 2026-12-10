/**
 * DOM wiring. All behaviour lives in the pure, unit-tested modules
 * (ui/inputController, ui/keyboard, core/*); this file only translates
 * browser events into actions and renders state. It is covered by the
 * Playwright end-to-end tests.
 */
import './styles.css';
import { isOperator } from './core/calculator';
import { type Action, type CalcState, displayValue, initialState, reduce } from './ui/inputController';
import { keyToAction } from './ui/keyboard';

function element<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

const valueEl = element<HTMLOutputElement>('#value');
const expressionEl = element('#expression');
const noticeEl = element('#notice');
const keypadEl = element('#keypad');
const themeToggle = element<HTMLButtonElement>('#theme-toggle');

let state: CalcState = initialState;
let noticeTimer: number | undefined;

function sizeFor(text: string): string {
  if (text.length <= 8) return 'xl';
  if (text.length <= 11) return 'l';
  if (text.length <= 14) return 'm';
  return 's';
}

function render(): void {
  const text = displayValue(state);
  valueEl.textContent = text;
  valueEl.dataset.size = state.error !== null ? 'error' : sizeFor(text);
  expressionEl.textContent = state.expression;
  noticeEl.textContent = state.notice ?? '';

  const waitingFor = state.current === '' || state.current === '-' ? state.operator : null;
  for (const key of keypadEl.querySelectorAll<HTMLButtonElement>('[data-operator]')) {
    key.setAttribute('aria-pressed', String(key.dataset.operator === waitingFor));
  }

  window.clearTimeout(noticeTimer);
  if (state.notice !== null) {
    noticeTimer = window.setTimeout(() => {
      state = { ...state, notice: null };
      noticeEl.textContent = '';
    }, 2500);
  }
}

function dispatch(action: Action): void {
  state = reduce(state, action);
  render();
}

function actionFromButton(button: HTMLButtonElement): Action | null {
  const { action, digit, operator } = button.dataset;
  switch (action) {
    case 'digit':
      return digit === undefined ? null : { type: 'digit', digit };
    case 'operator':
      return isOperator(operator) ? { type: 'operator', operator } : null;
    case 'point':
    case 'equals':
    case 'backspace':
    case 'clear':
    case 'toggleSign':
      return { type: action };
    default:
      return null;
  }
}

function buttonFor(action: Action): HTMLButtonElement | null {
  const selector =
    action.type === 'digit'
      ? `[data-digit="${action.digit}"]`
      : action.type === 'operator'
        ? `[data-operator="${CSS.escape(action.operator)}"]`
        : `[data-action="${action.type}"]`;
  return keypadEl.querySelector<HTMLButtonElement>(selector);
}

function flash(button: HTMLButtonElement | null): void {
  if (!button) return;
  button.classList.add('is-pressed');
  window.setTimeout(() => button.classList.remove('is-pressed'), 120);
}

// On-screen keys (mouse and touch).
keypadEl.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button[data-action]');
  if (!button) return;
  const action = actionFromButton(button);
  if (action) dispatch(action);
});

// Physical keyboard.
document.addEventListener('keydown', (event) => {
  // Let Enter activate other focused controls (e.g. the theme toggle).
  if (event.key === 'Enter' && event.target instanceof HTMLButtonElement && !keypadEl.contains(event.target)) return;
  const action = keyToAction(event);
  if (!action) return;
  event.preventDefault(); // also stops Enter from "clicking" a focused button twice
  dispatch(action);
  flash(buttonFor(action));
});

// Paste a number (validated by the state machine).
document.addEventListener('paste', (event) => {
  const text = event.clipboardData?.getData('text') ?? '';
  event.preventDefault();
  dispatch({ type: 'paste', text });
});

// Copy the current value when nothing is selected.
document.addEventListener('copy', (event) => {
  if (state.error !== null || (window.getSelection()?.toString() ?? '') !== '') return;
  event.clipboardData?.setData('text/plain', displayValue(state));
  event.preventDefault();
});

// Light / dark theme.
function currentTheme(): 'light' | 'dark' {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

themeToggle.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    /* storage unavailable (private mode): theme still applies for this visit */
  }
});

render();
