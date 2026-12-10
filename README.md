# AI Calculator

[![CI](https://github.com/YaakovMoyal/ai-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/YaakovMoyal/ai-calculator/actions/workflows/ci.yml)
[![Deploy](https://github.com/YaakovMoyal/ai-calculator/actions/workflows/deploy.yml/badge.svg)](https://github.com/YaakovMoyal/ai-calculator/actions/workflows/deploy.yml)

A minimal calculator (add, subtract, multiply, divide) with strict decimal input validation, built end-to-end with **AI-assisted development (Claude Code)**.

**▶ Live demo: https://yaakovmoyal.github.io/ai-calculator/**

| Light | Dark | Error | Mobile |
|---|---|---|---|
| <img src="docs/screenshots/desktop-light.png" width="230" alt="Calculator, light theme"> | <img src="docs/screenshots/desktop-dark.png" width="230" alt="Calculator, dark theme showing 0.1 + 0.2 = 0.3"> | <img src="docs/screenshots/desktop-error.png" width="230" alt="Division by zero error"> | <img src="docs/screenshots/mobile.png" width="120" alt="Calculator on a phone"> |

> 🇮🇱 [תקציר בעברית למטה](#-תקציר-בעברית)

---

## Contents

- [Features](#features)
- [Input validation rules](#input-validation-rules)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [HTTP API](#http-api)
- [Testing](#testing)
- [Versioning and workflow](#versioning-and-workflow)
- [🤖 How this was built with AI](#-how-this-was-built-with-ai)
- [🇮🇱 תקציר בעברית](#-תקציר-בעברית)

## Features

- **Four operations** with left-to-right chaining (`2 + 3 × 4 = 20`, like a pocket calculator)
- **Three input methods:** on-screen keypad (mouse/touch), physical keyboard, and paste (`Ctrl+V`)
- **Validation at every layer:** invalid input is blocked while typing, rejected on paste, and re-checked before every calculation
- **Precise results:** floating point noise is removed (`0.1 + 0.2 = 0.3`, `1.1 × 3 = 3.3`)
- **Clear errors:** division by zero, overflow, and a short notice explaining any blocked key
- **Minimal, responsive design:** light/dark theme (follows the system, toggle is remembered), full-screen keypad on phones, accessible labels, `prefers-reduced-motion`
- **Server-side validation layer:** the same rules enforced by a framework-agnostic API handler and a small `node:http` server
- **Tiny:** no runtime dependencies, 3.2 KB of JavaScript (gzip)

### Keyboard

| Key | Action |
|---|---|
| `0`–`9`, `.` | digits, decimal point |
| `+` `-` `*` (or `x`) `/` | operators (`-` right after an operator starts a negative number: `5 * -3`) |
| `Enter` or `=` | equals |
| `Backspace` | delete last character (or undo the pending operator) |
| `Esc` or `Delete` | clear |
| `Ctrl+V` / `Ctrl+C` | paste a number / copy the current value |

## Input validation rules

A single module, [`src/core/validation.ts`](src/core/validation.ts), is the source of truth. The UI, the calculator core and the API all use it.

| | Examples |
|---|---|
| ✅ Accepted | `5` `-5` `+5` `3.14` `-0.5` `.5` `5.` and surrounding whitespace (trimmed) |
| ❌ Rejected | empty, `abc`, `1.2.3`, `--5`, `1e5` (scientific), `3,14` / `1,000` (commas), `007` (leading zeros), `0x1A`, `Infinity`, `NaN`, `−5` (unicode minus), non-ASCII digits, more than **15 digits** |
| ❌ Not a string | numbers, `null`, objects… the API takes operands as **strings**, so a value can never lose precision before it is validated |

Results are rounded to at most 15 significant digits and 10 decimal places, always shown in plain notation (never `1e-7`), and must stay below `10^15`. This guarantees that **every result is itself a valid operand** for the next calculation.

## Architecture

```
src/
  core/                    pure logic, no DOM, no I/O
    validation.ts          parseDecimal(): the single source of truth for operands
    calculator.ts          add/subtract/multiply/divide + calculate(): validates untrusted input
    api.ts                 handleCalculateRequest(): payload schema, HTTP status mapping
  ui/
    inputController.ts     input state machine: every key/paste is an action -> next state
    keyboard.ts            physical key -> action mapping
  main.ts                  thin DOM layer: render state, wire events
  styles.css
server/index.ts            dependency-free node:http server around api.ts
tests/
  unit/                    validation, calculator, api, input state machine, keyboard
  server/                  real HTTP requests against an ephemeral port
  e2e/                     Playwright, desktop + mobile, against the production build
scripts/export-transcript.mjs
```

```mermaid
flowchart LR
  K[Keypad / keyboard / paste] --> SM[inputController<br/>blocks invalid input]
  SM --> C[calculate<br/>re-validates everything]
  H[HTTP POST /api/calculate] --> A[api handler<br/>payload schema] --> C
  C --> V[parseDecimal]
```

**Design decisions**

- **Logic is separated from the DOM.** All behaviour lives in pure functions and a reducer, so it is unit tested exhaustively. `main.ts` is only wiring, and the E2E tests cover it.
- **Defense in depth.** The UI prevents bad input, but `calculate()` never trusts its caller: it accepts `unknown` and validates again. The API layer adds a strict payload schema on top (unknown fields, including `__proto__`, are rejected).
- **No deployed server (on purpose).** The app computes in the browser and is hosted on GitHub Pages. The server layer exists so the server-side responsibility is already implemented and tested if the app moves to a client/server split.
- **Number type.** JavaScript doubles plus rounding were chosen over a decimal library: with a 15-digit input limit and 10-decimal results, doubles are exact enough. The tests pin the precision behaviour.

## Getting started

Requires Node.js 20+.

```bash
git clone https://github.com/YaakovMoyal/ai-calculator.git
cd ai-calculator
npm ci

npm run dev             # dev server at http://localhost:5173
npm test                # unit + server tests
npm run test:coverage   # with coverage report (coverage/index.html)
npx playwright install chromium
npm run test:e2e        # end-to-end tests (builds and serves the production bundle)
npm run build           # type-check + production build in dist/
npm run server          # API at http://localhost:3000
```

## HTTP API

```bash
curl -X POST http://localhost:3000/api/calculate \
  -H "Content-Type: application/json" \
  -d '{"a": "0.1", "operator": "+", "b": "0.2"}'
# 200 {"ok":true,"result":"0.3","value":0.3}
```

| Situation | Status | `error.code` |
|---|---|---|
| Success | 200 | – |
| Body is not an object / missing or unknown field | 400 | `INVALID_PAYLOAD` / `MISSING_FIELD` / `UNKNOWN_FIELD` |
| Invalid operand or operator | 400 | `NOT_A_STRING` / `EMPTY` / `INVALID_FORMAT` / `TOO_MANY_DIGITS` / `INVALID_OPERATOR` (+ `field`) |
| Division by zero / result too large | 422 | `DIVISION_BY_ZERO` / `OVERFLOW` |
| Malformed JSON | 400 | `INVALID_JSON` |
| Body over 1 KiB | 413 | `PAYLOAD_TOO_LARGE` |
| Content type is not JSON | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| Not `POST` | 405 | `METHOD_NOT_ALLOWED` |

`GET /api/health` returns `{"ok":true}`.

## Testing

| Suite | Tool | Tests | What it covers |
|---|---|---|---|
| Validation + calculator | Vitest | 116 | accepted/rejected grammar, precision, rounding, overflow, division by zero, chaining safety |
| API handler | Vitest | 22 | payload schema, prototype-pollution attempt, status mapping |
| HTTP server | Vitest + `fetch` | 12 | real requests: 200/400/405/413/415/422, headers, oversized bodies |
| Input state machine + keyboard | Vitest | 97 | every input path, plus a **5,000-step randomized run** asserting the display is never invalid |
| End-to-end | Playwright | 58 (×2 devices) | Desktop Chrome (mouse + keyboard) and Pixel 7 (touch): operations, validation notices, paste, errors, theme, accessibility, touch target size, layout |

Line coverage is **100%** on all logic and server code, and CI enforces thresholds. The few uncovered statements are defensive checks that the public API cannot reach.

CI ([`ci.yml`](.github/workflows/ci.yml)) runs type-check, unit tests with coverage, build and E2E on every PR. [`deploy.yml`](.github/workflows/deploy.yml) publishes `main` to GitHub Pages.

## Versioning and workflow

- One branch per phase, merged through a **pull request** only after CI is green ([all PRs](https://github.com/YaakovMoyal/ai-calculator/pulls?q=is%3Apr))
- [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `test:`, `ci:`, `docs:`)
- **Test-first** where it matters: the `test(...)` commit with failing tests comes before the `feat(...)` commit that makes them pass
- Semantic versioning with annotated tags and [GitHub Releases](https://github.com/YaakovMoyal/ai-calculator/releases). See [CHANGELOG.md](CHANGELOG.md)

| Version | Content |
|---|---|
| v0.1.0 | Core: validation and calculator |
| v0.2.0 | Server-side validation layer and HTTP API |
| v0.2.1 | Fix: flaky `ECONNRESET` on early error replies |
| v0.3.0 | Keypad UI (keyboard, touch, paste, themes) |
| v0.4.0 | End-to-end tests (desktop + mobile) |
| v1.0.0 | GitHub Pages deploy, documentation, transcript |

---

## 🤖 How this was built with AI

The whole project, from planning through code, tests, CI, deployment and these docs, was built in one conversation with **Claude Code** (Claude Opus 5.5) running as a VS Code extension, with direct access to the terminal, `git` and the GitHub CLI. The complete conversation is in **[TRANSCRIPT.md](TRANSCRIPT.md)**.

### The workflow

1. **Plan before code.** The first prompt gave the requirements and said *"don't write anything yet, only planning"*. The AI checked the environment (Node, git, `gh` login), proposed a stack with alternatives, an architecture, validation edge cases (`.5`, `1e5`, `3,14`, `-0`, `0.1+0.2`) and a git workflow, then asked focused questions.
2. **The developer decided.** Stack: Vanilla TS + Vite + Vitest + Playwright. UI: a classic keypad *with* keyboard support, so validation still matters. Validation rules. README in English + Hebrew. When the AI offered three server options, the developer clarified the real intent: *"server responsibility"* means validation that is ready for a server, not a deployed server. The plan was adjusted.
3. **Test-first in small, reviewable steps.** For each phase: write the tests, run them to see them fail, commit, implement, see them pass, check types and coverage, commit, open a PR, wait for CI, merge, tag a release.
4. **Verify like a human would.** Beyond tests, the AI built the app, took **screenshots** (light, dark, error, notice, mobile), looked at them and fixed what it saw. After deploying, it ran a smoke test against the **live site**.
5. **Document as you go.** PR descriptions explain the root cause of every fix, and the transcript is generated by a script rather than written by hand.

### Example prompts (from the transcript, translated from Hebrew)

> *"I need to do an assignment: a calculator, 4 simple operations, and tests… First I'll present the task with its dependencies and together we'll choose the stack… For now don't start writing anything, only planning."*

> *"I choose B. I want keyboard support for the user on computer/phone, so validation matters in B too. Besides, as the developer I need to make sure everything is covered at the server level."*

> *"We'll stay with C. By 'server level' I meant responsibility: if we choose otherwise later, the checks should already be there."*

> *"The transcript should only document what happened here between us, not things that aren't accessible to me."*

### What the AI caught and fixed along the way

AI output is not trusted blindly. These issues came up and were fixed, each documented in a commit or PR:

| Issue | How it was found | Fix |
|---|---|---|
| A test's expected value was wrong (`17636684144.571`, should be `.5714`) | AI re-checked its own arithmetic before running the tests | corrected the test before the first run |
| **Flaky server test** (`ECONNRESET`, 2 of 8 runs) | ran the suite in a loop to reproduce it | root cause: the server replied 413/415 before reading the request body, so TCP reset the socket. Fixed by draining the body with a 64 KiB cap. Shipped as patch **v0.2.1** in its own PR. 25/25 runs green |
| Sticky hover on phones (a key stayed highlighted after a tap) | reviewing a mobile screenshot | hover styles only under `@media (hover: hover)` |
| Keyboard hint wrapped mid-sentence | reviewing a desktop screenshot | split into two lines |
| TypeScript 7 rejected the CSS import | `npm run build` | added `vite/client` types |
| Coverage-ignore comment not honored by Vitest 5 | coverage report | switched to `v8 ignore start/stop` |
| GitHub Actions running on deprecated Node 20 | warning in the deploy log | bumped actions to current majors in a separate PR |
| Commit messages with quotes / emoji got corrupted by Windows PowerShell 5.1 | git and PR output | used message files (`git commit -F`, `--body-file`) and fixed the PR text |
| Private e-mail would have been exposed in public commits | AI noticed git had no identity configured | used the GitHub **no-reply** address for this repo |

### Who did what

| Developer | AI (Claude Code) |
|---|---|
| Requirements and acceptance criteria | Environment check, plan, stack options with trade-offs |
| Stack, UI style, validation rules, server scope, languages | Code, tests, CI/CD, git/PR/release operations |
| Clarified intent when a proposal didn't match it ("server responsibility") | Root-cause analysis of failures, visual review via screenshots |
| Scope of the transcript (only the visible conversation) | Transcript export script, documentation |
| Review and approval of the result | Reported test results and limitations honestly |

### Lessons learned

- **Planning first pays off.** Settling the edge cases (`.5`, `5.`, `-0`, `1e5`, commas, 15 digits) before coding produced a precise spec that turned directly into tests.
- **Tests are the contract with the AI.** Red-then-green commits make it visible that the behaviour was specified before it was implemented.
- **Flaky tests are bugs.** The intermittent failure was a real server bug, not noise. Reproducing it in a loop led to the root cause instead of a retry.
- **Look at the product, not only the tests.** Two UI issues were invisible to tests and obvious in screenshots.
- **Watch for privacy and secrets.** The e-mail in git config and the private parts of the AI session files both needed deliberate handling in a public repo.

### About the transcript

[TRANSCRIPT.md](TRANSCRIPT.md) is generated by [`scripts/export-transcript.mjs`](scripts/export-transcript.mjs) (`npm run transcript`) from Claude Code's local session log. It includes exactly what was visible in the chat: the developer's messages, Claude's replies, and one line per action Claude ran. It excludes the model's internal reasoning, system messages and raw tool output. E-mail addresses are redacted and local paths shortened.

---

## 🇮🇱 תקציר בעברית

<div dir="rtl">

**מחשבון מינימליסטי** עם ארבע פעולות (חיבור, חיסור, כפל וחילוק), ולידציה קפדנית למספרים דצימליים חיוביים ושליליים, ובדיקות מקיפות. הפרויקט כולו פותח בעזרת **Claude Code** (מודל Claude Opus 5.5) כתוסף ל-VS Code.

**🔗 דמו חי:** https://yaakovmoyal.github.io/ai-calculator/

### מה יש בפרויקט
- **שלוש דרכי קלט:** מקשים על המסך (עכבר או מגע), מקלדת פיזית, והדבקה עם `Ctrl+V`.
- **ולידציה בשלוש שכבות:** חסימה בזמן ההקלדה (נקודה כפולה, ספרה 16, אפסים מובילים), דחייה של הדבקה לא תקינה, ובדיקה חוזרת לפני כל חישוב.
- **שכבת "אחריות שרת":** handler ל-API ושרת `node:http` מקומי שאוכפים את אותם כללים. כך אם בעתיד יעברו לארכיטקטורת שרת, הבדיקות כבר קיימות.
- **דיוק:** `0.1 + 0.2 = 0.3`, טיפול בחילוק ב-0 ובתוצאה גדולה מדי.
- **עיצוב:** מצב כהה ובהיר, מותאם לטלפון, ונגיש.
- **בדיקות:** 247 בדיקות יחידה ושרת (כולל ריצה אקראית של 5,000 צעדים), ו-58 בדיקות E2E שרצות גם על מחשב וגם על טלפון מדומה. כיסוי שורות של 100%.

### איך העבודה עם ה-AI התנהלה
1. **תכנון לפני קוד.** הבקשה הראשונה הייתה "רק תכנון". ה-AI בדק את הסביבה, הציע סטאק עם חלופות, מקרי קצה לוולידציה ותהליך עבודה ב-git, ושאל שאלות ממוקדות.
2. **המפתח החליט.** בחירת הסטאק, סוג ה-UI, כללי הוולידציה והיקף השרת. כשהצעה של ה-AI לא תאמה את הכוונה ("ברמת השרת" במובן של אחריות ולא של שרת אמיתי), המפתח הבהיר והתוכנית עודכנה.
3. **טסטים קודם (TDD) בצעדים קטנים.** כל שלב עבר באותה דרך: טסטים שנכשלים, מימוש, ‏CI ירוק, ‏PR, ‏merge וגרסה.
4. **בדיקה כמו של אדם.** צילומי מסך ובדיקה שלהם (נמצאו ותוקנו שתי בעיות UI), ובדיקה של האתר החי אחרי הפרסום.
5. **תיקונים מתועדים.** למשל טסט שנכשל לפעמים, שהתברר כבאג אמיתי בשרת: השרת ענה לפני שקרא את גוף הבקשה. הבאג תוקן בגרסה v0.2.1, ב-PR נפרד שמסביר את שורש הבעיה.

### ניהול גרסאות
כל שלב פותח ב-branch נפרד ומוזג דרך PR רק אחרי ש-CI עבר. ה-commits כתובים לפי Conventional Commits, וכל שלב קיבל tag ו-Release, מ-v0.1.0 ועד v1.0.0. פירוט ב-[CHANGELOG.md](CHANGELOG.md).

### תיעוד השיחה
הקובץ [TRANSCRIPT.md](TRANSCRIPT.md) מתעד את כל השיחה כפי שהופיעה בצ'אט: ההודעות שלי, התשובות של Claude, ושורה לכל פעולה שהוא הריץ. הקובץ לא כולל את ה"מחשבות" הפנימיות של המודל, הודעות מערכת או פרטים אישיים. אפשר להפיק אותו מחדש עם `npm run transcript`.

</div>

---

## License

[MIT](LICENSE)
