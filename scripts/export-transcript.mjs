#!/usr/bin/env node
/**
 * Exports the Claude Code conversation(s) of this project to TRANSCRIPT.md.
 *
 * What is exported, and nothing else: what the user saw in the chat.
 *   - the user's messages
 *   - Claude's visible replies
 *   - one line per action Claude ran (tool name + its short description)
 *
 * What is left out: Claude's internal reasoning, system / harness messages,
 * tool outputs, and all non-message records of the session files.
 * E-mail addresses (other than no-reply ones) are redacted, and local
 * absolute paths are shortened.
 *
 * Usage: npm run transcript [-- <sessions-dir>]
 *   default sessions dir: ~/.claude/projects/<this project's folder key>
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const projectRoot = resolve(import.meta.dirname, '..');
// Claude Code names a project's folder after its path: "C:\a\b c" -> "c--a-b-c".
const projectKey = projectRoot.replace(/^([A-Za-z]):/, (_, d) => d.toLowerCase() + '-').replace(/[\\/:. ]/g, '-');
const sessionsDir = process.argv[2] ?? join(homedir(), '.claude', 'projects', projectKey);
const outFile = join(projectRoot, 'TRANSCRIPT.md');

if (!existsSync(sessionsDir)) {
  console.error(`Sessions folder not found: ${sessionsDir}`);
  process.exit(1);
}

// ---------- sanitizing ----------
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pathVariants = (p) => [p, p.replace(/\\/g, '/'), p.replace(/^([A-Z]):/, (_, d) => d.toLowerCase() + ':')];
const projectPaths = [...pathVariants(projectRoot), ...pathVariants(projectRoot).map((p) => p.replace(/\\/g, '/'))];
const homePaths = pathVariants(homedir());

function sanitize(text) {
  let out = text
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<ide_[a-z_]+>[\s\S]*?<\/ide_[a-z_]+>/g, '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (email) =>
      /noreply/i.test(email) ? email : '[email redacted]',
    );
  for (const p of projectPaths) out = out.replace(new RegExp(escapeRegExp(p) + '[\\\\/]?', 'gi'), './');
  for (const p of homePaths) out = out.replace(new RegExp(escapeRegExp(p), 'gi'), '~');
  out = out.replace(/~[\\/]AppData[\\/]Local[\\/]Temp[\\/]claude[\\/][^\s"'`)]*/gi, '<scratchpad>');
  out = out.replace(/~[\\/]\.claude[\\/]projects[\\/][^\\/\s`]+/gi, '<claude-project-data>');
  return out.trim();
}

// ---------- tool call summary ----------
function describeTool(name, input = {}) {
  const short = (v) => sanitize(String(v)).split('\n')[0].slice(0, 120);
  if (input.description) return short(input.description);
  if (input.file_path) return `\`${short(input.file_path)}\``;
  if (input.pattern) return `\`${short(input.pattern)}\``;
  if (input.query) return short(input.query);
  return '';
}

// ---------- read sessions ----------
const sessions = readdirSync(sessionsDir)
  .filter((f) => f.endsWith('.jsonl'))
  .map((file) => {
    const records = readFileSync(join(sessionsDir, file), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      // Only conversation messages; every other record type is ignored.
      .filter((r) => r && (r.type === 'user' || r.type === 'assistant') && r.message)
      .filter((r) => !r.isMeta && !r.isSidechain && !r.isCompactSummary && !r.isVisibleInTranscriptOnly);
    return { file, records, start: records[0]?.timestamp ?? '' };
  })
  .filter((s) => s.records.length > 0)
  .sort((a, b) => a.start.localeCompare(b.start));

// ---------- render ----------
const time = (ts) => (ts ? new Date(ts).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : '');
const lines = [];
let prompts = 0;
let actions = 0;

lines.push('# Transcript: building the calculator with Claude Code');
lines.push('');
lines.push(
  'The full conversation between the developer and Claude Code (Claude Opus 5.5, VS Code extension), exported with `npm run transcript` ([scripts/export-transcript.mjs](scripts/export-transcript.mjs)).',
);
lines.push('');
lines.push(
  '**Included:** the developer\'s messages, Claude\'s visible replies, and one line per action Claude ran (🔧 tool + short description).  ',
);
lines.push(
  '**Not included:** Claude\'s internal reasoning, system messages, and raw tool output. E-mail addresses are redacted and local paths shortened.',
);
lines.push('');

for (const [index, session] of sessions.entries()) {
  lines.push('---', '', `## Session ${index + 1} (${time(session.start)})`, '');
  let lastRole = null;

  for (const record of session.records) {
    const content = record.message.content;
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : [];

    if (record.type === 'user') {
      const text = sanitize(
        blocks
          .filter((b) => b.type === 'text')
          .map((b) => b.text)
          .join('\n\n'),
      );
      if (!text || text.startsWith('[Request interrupted')) continue;
      prompts++;
      const withBreaks = text.replace(/([^\n])\n(?!\n)/g, '$1  \n'); // keep the author's line breaks
      lines.push(`### 🧑 Developer (${time(record.timestamp)})`, '', '<div dir="auto">', '', withBreaks, '', '</div>', '');
      lastRole = 'user';
      continue;
    }

    // Errors shown by the Claude Code client are not Claude's words: render them as notices.
    const firstText = blocks.find((b) => b.type === 'text')?.text ?? '';
    if (record.isApiErrorMessage || firstText.startsWith('API Error')) {
      const summary = sanitize(firstText).split(/\n\s*\n/).slice(0, 2).join(' ');
      lines.push(`> ⚠️ **Client notice shown to the developer:** ${summary}`, '');
      lastRole = 'notice';
      continue;
    }

    for (const block of blocks) {
      if (block.type === 'text') {
        const text = sanitize(block.text);
        if (!text) continue;
        if (lastRole !== 'assistant') lines.push('### 🤖 Claude', '');
        lines.push('<div dir="auto">', '', text, '', '</div>', '');
        lastRole = 'assistant';
      } else if (block.type === 'tool_use') {
        actions++;
        if (lastRole !== 'assistant') lines.push('### 🤖 Claude', '');
        const name = String(block.name).replace(/^mcp__[^_]+(?:_[^_]+)*__/, '');
        const what = describeTool(block.name, block.input);
        lines.push(`> 🔧 **${name}**${what ? ` · ${what}` : ''}`, '');
        lastRole = 'assistant';
      }
      // "thinking" blocks (internal reasoning) are intentionally skipped.
    }
  }
}

lines.push('---', '', `*${sessions.length} session(s), ${prompts} developer messages, ${actions} actions.*`, '');
writeFileSync(outFile, lines.join('\n'), 'utf8');
console.log(`Wrote ${outFile}: ${sessions.length} session(s), ${prompts} messages, ${actions} actions.`);
