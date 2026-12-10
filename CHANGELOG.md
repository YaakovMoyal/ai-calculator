# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-10

### Added
- Deployment of the production build to GitHub Pages on every push to `main` (#6)
- README: features, validation rules, architecture, API reference, testing, workflow, and the AI-assisted development story (English + Hebrew summary)
- `TRANSCRIPT.md` and `scripts/export-transcript.mjs` (`npm run transcript`): the visible conversation with Claude Code, with private data redacted
- This changelog

### Changed
- GitHub Actions bumped to current major versions (Node 24 runtime) (#7)

## [0.4.0] - 2026-12-10

### Added
- Playwright end-to-end tests against the production build on Desktop Chrome and Pixel 7 (touch) (#5)
- CI job for E2E tests, with the HTML report uploaded on failure

## [0.3.0] - 2026-12-10

### Added
- Keypad calculator UI with mouse, touch and physical keyboard input (#4)
- Pure input state machine: blocks a second decimal point, a 16th digit and leading zeros; supports negative operands, chaining, backspace (including undoing an operator), validated paste, error recovery and explanatory notices
- Light/dark theme (system default, persisted toggle), full-screen layout on phones, copy of the current value
- CI build step

### Fixed
- Sticky hover highlight on touch devices after a tap

## [0.2.1] - 2026-12-10

### Fixed
- The server replied 413/415 before reading the request body, so clients intermittently got `ECONNRESET` instead of the response. The body is now always drained, with a 64 KiB cap that drops abusive connections (#3)

## [0.2.0] - 2026-12-10

### Added
- `handleCalculateRequest()`: framework-agnostic API handler with a strict payload schema (#2)
- Dependency-free `node:http` server: `POST /api/calculate`, `GET /api/health`, size/content-type/method checks, defensive headers

## [0.1.0] - 2026-12-10

### Added
- `parseDecimal()`: strict decimal validation, the single source of truth for operands (#1)
- `calculate()`: four operations on untrusted input, precision rounding, overflow and division-by-zero guards
- CI: type-check and unit tests with coverage thresholds

[1.0.0]: https://github.com/YaakovMoyal/ai-calculator/compare/v0.4.0...v1.0.0
[0.4.0]: https://github.com/YaakovMoyal/ai-calculator/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/YaakovMoyal/ai-calculator/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/YaakovMoyal/ai-calculator/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/YaakovMoyal/ai-calculator/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/YaakovMoyal/ai-calculator/releases/tag/v0.1.0
