#!/usr/bin/env npx tsx
/**
 * Run a structured crux-finding debate between two AI models with a third as moderator.
 *
 * Usage:
 *   yarn debate \
 *     --debater-a claude-4.6-opus-thinking \
 *     --debater-b gpt-5.4-thinking \
 *     --moderator gemini-3.1-pro \
 *     --motion "Should we expect transformative AI before 2030?" \
 *     --position-a "Yes — TAI by 2030 is more likely than not" \
 *     --position-b "No — TAI by 2030 is less likely than not"
 */

import { config as dotenvConfig } from 'dotenv';
dotenvConfig({ override: true });
import { program } from 'commander';
import { generateText } from 'ai';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import {
  loadRegistry,
  getEntry,
  buildLanguageModel,
  maxOutputTokensFor,
  type Registry,
} from './models.js';
import { renderHtml } from './html.js';
import { notifyDebateComplete, notifyDebateError } from './notify.js';
import {
  debaterSystemPrompt,
  openingPrompt,
  rebuttalPrompt,
  cruxNominationPrompt,
  moderatorCruxIdentificationPrompt,
  cruxDebatePrompt,
  closingPrompt,
  finalSynthesisPrompt,
  type DebateContext,
} from './prompts.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = join(__dirname, '..');
const REGISTRY_PATH = join(SKILL_DIR, 'models.json');
const REGISTRY_OVERRIDE_PATH = join(SKILL_DIR, 'config.json');

function generateSlug(motion: string): string {
  return motion
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}

function generateOutputDir(motion: string): string {
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace(/[T:]/g, '-');
  const slug = generateSlug(motion);
  return join(SKILL_DIR, 'data', 'debate-outputs', `${timestamp}-${slug}`);
}

// ---------------------------------------------------------------------------
// Single model call
// ---------------------------------------------------------------------------

async function callModel(
  modelName: string,
  systemPrompt: string | undefined,
  userPrompt: string,
  registry: Registry,
  timeoutMs: number = 600_000,
): Promise<{ text: string; latencyMs: number; tokensUsed?: number }> {
  const entry = getEntry(registry, modelName);
  const model = buildLanguageModel(entry);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const startTime = Date.now();

  const options: Parameters<typeof generateText>[0] = {
    model,
    ...(systemPrompt ? { system: systemPrompt } : {}),
    prompt: userPrompt,
    maxOutputTokens: maxOutputTokensFor(entry),
    abortSignal: controller.signal,
  };

  if (entry.provider === 'anthropic' && entry.reasoning) {
    options.providerOptions = {
      anthropic: {
        thinking: { type: 'enabled', budgetTokens: 10000 },
      },
    };
  }

  try {
    const result = await generateText(options);
    clearTimeout(timeout);
    return {
      text: result.text,
      latencyMs: Date.now() - startTime,
      tokensUsed: result.usage?.totalTokens,
    };
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Transcript building & live-file management
// ---------------------------------------------------------------------------

interface TurnEntry {
  heading: string; // The H1 heading text (e.g. "Round 1: Opening — Debater A (claude-4.6-opus-thinking)")
  body: string;
  latencyMs?: number;
}

// Normalise any H1 headings inside model output so they don't collide with the H1 we use as section anchors.
function normaliseHeadings(text: string): string {
  return text.replace(/^# /gm, '## ');
}

function turnToMarkdown(turn: TurnEntry): string {
  const latencyLine = turn.latencyMs !== undefined
    ? `\n\n_Latency: ${(turn.latencyMs / 1000).toFixed(1)}s_`
    : '';
  return `# ${turn.heading}\n\n${normaliseHeadings(turn.body)}${latencyLine}\n\n---\n\n`;
}

// Build a transcript string from a list of turns. Used to feed context back to subsequent calls.
function buildTranscript(turns: TurnEntry[]): string {
  return turns.map(turnToMarkdown).join('');
}

function writeLiveFile(
  filePath: string,
  metadata: string,
  synthesisBlock: string,
  transcript: string,
): void {
  const content = metadata + (synthesisBlock ? synthesisBlock : '') + `# Transcript\n\n---\n\n` + transcript;
  writeFileSync(filePath, content);
}

function htmlPathFor(mdPath: string): string {
  return mdPath.replace(/\.md$/, '.html');
}

function syncHtml(mdPath: string): void {
  try {
    const md = readFileSync(mdPath, 'utf-8');
    writeFileSync(htmlPathFor(mdPath), renderHtml(md, mdPath));
  } catch {
    // skip silently
  }
}

// ---------------------------------------------------------------------------
// Logger
// ---------------------------------------------------------------------------

function log(msg: string): void {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`\x1b[2m[${ts}]\x1b[0m ${msg}`);
}

function logSuccess(msg: string, latencyMs: number): void {
  log(`\x1b[32m✓\x1b[0m ${msg} \x1b[2m(${(latencyMs / 1000).toFixed(1)}s)\x1b[0m`);
}

function logError(msg: string, err: unknown): void {
  const errMsg = err instanceof Error ? err.message : String(err);
  log(`\x1b[31m✗\x1b[0m ${msg}: ${errMsg}`);
}

// ---------------------------------------------------------------------------
// Main debate runner
// ---------------------------------------------------------------------------

interface RunOptions {
  debaterA: string;
  debaterB: string;
  moderator: string;
  motion: string;
  positionA: string;
  positionB: string;
  outputDir?: string;
}

async function runDebate(opts: RunOptions): Promise<void> {
  const registry = loadRegistry(REGISTRY_PATH, REGISTRY_OVERRIDE_PATH);

  // Validate all three model IDs are known (throws with a clear message if not)
  for (const [role, name] of [['debater A', opts.debaterA], ['debater B', opts.debaterB], ['moderator', opts.moderator]]) {
    try {
      getEntry(registry, name);
    } catch {
      throw new Error(`Unknown model for ${role}: ${name}. Check models.json for valid IDs.`);
    }
  }

  const debaterADisplay = getEntry(registry, opts.debaterA).display_name || opts.debaterA;
  const debaterBDisplay = getEntry(registry, opts.debaterB).display_name || opts.debaterB;
  const moderatorDisplay = getEntry(registry, opts.moderator).display_name || opts.moderator;

  const ctx: DebateContext = {
    motion: opts.motion,
    positionA: opts.positionA,
    positionB: opts.positionB,
    debaterAName: debaterADisplay,
    debaterBName: debaterBDisplay,
  };

  const outputDir = opts.outputDir || generateOutputDir(opts.motion);
  mkdirSync(outputDir, { recursive: true });
  const liveFile = join(outputDir, 'results.md');

  const metadata = [
    `# Debate\n`,
    `**Motion:** ${opts.motion}`,
    `**Debater A (${debaterADisplay}):** ${opts.positionA}`,
    `**Debater B (${debaterBDisplay}):** ${opts.positionB}`,
    `**Moderator:** ${moderatorDisplay}`,
    `**Time:** ${new Date().toLocaleString('en-GB', { timeZone: 'Europe/London' })}`,
    `\n---\n\n`,
  ].join('\n');

  const turns: TurnEntry[] = [];

  // Helper: persist current state to disk
  const flush = (synthesisBlock = ''): void => {
    writeLiveFile(liveFile, metadata, synthesisBlock, buildTranscript(turns));
    syncHtml(liveFile);
  };

  flush();

  log(`Starting debate. Output: ${liveFile}`);
  log(`Motion: ${opts.motion}`);
  log(`A (${debaterADisplay}): ${opts.positionA}`);
  log(`B (${debaterBDisplay}): ${opts.positionB}`);
  log(`Moderator: ${moderatorDisplay}`);
  console.log('');

  let hadFailures = false;

  // -----------------------------------------------------------------------
  // Round 1: Openings (parallel)
  // -----------------------------------------------------------------------
  log('Round 1: openings (parallel)...');
  const [openA, openB] = await Promise.allSettled([
    callModel(opts.debaterA, debaterSystemPrompt(ctx, 'A'), openingPrompt(), registry),
    callModel(opts.debaterB, debaterSystemPrompt(ctx, 'B'), openingPrompt(), registry),
  ]);

  if (openA.status === 'fulfilled') {
    turns.push({
      heading: `Round 1: Opening — Debater A (${debaterADisplay})`,
      body: openA.value.text,
      latencyMs: openA.value.latencyMs,
    });
    logSuccess(`A opening`, openA.value.latencyMs);
  } else {
    hadFailures = true;
    logError(`A opening failed`, openA.reason);
    turns.push({
      heading: `Round 1: Opening — Debater A (${debaterADisplay})`,
      body: `**Error:** ${openA.reason instanceof Error ? openA.reason.message : String(openA.reason)}`,
    });
  }

  if (openB.status === 'fulfilled') {
    turns.push({
      heading: `Round 1: Opening — Debater B (${debaterBDisplay})`,
      body: openB.value.text,
      latencyMs: openB.value.latencyMs,
    });
    logSuccess(`B opening`, openB.value.latencyMs);
  } else {
    hadFailures = true;
    logError(`B opening failed`, openB.reason);
    turns.push({
      heading: `Round 1: Opening — Debater B (${debaterBDisplay})`,
      body: `**Error:** ${openB.reason instanceof Error ? openB.reason.message : String(openB.reason)}`,
    });
  }
  flush();

  // -----------------------------------------------------------------------
  // Round 2: Rebuttal (parallel; each sees both openings)
  // -----------------------------------------------------------------------
  log('Round 2: rebuttals (parallel)...');
  const transcript2 = buildTranscript(turns);
  const [rebutA, rebutB] = await Promise.allSettled([
    callModel(opts.debaterA, debaterSystemPrompt(ctx, 'A'), rebuttalPrompt(transcript2), registry),
    callModel(opts.debaterB, debaterSystemPrompt(ctx, 'B'), rebuttalPrompt(transcript2), registry),
  ]);

  if (rebutA.status === 'fulfilled') {
    turns.push({
      heading: `Round 2: Rebuttal — Debater A (${debaterADisplay})`,
      body: rebutA.value.text,
      latencyMs: rebutA.value.latencyMs,
    });
    logSuccess('A rebuttal', rebutA.value.latencyMs);
  } else {
    hadFailures = true;
    logError('A rebuttal failed', rebutA.reason);
    turns.push({
      heading: `Round 2: Rebuttal — Debater A (${debaterADisplay})`,
      body: `**Error:** ${rebutA.reason instanceof Error ? rebutA.reason.message : String(rebutA.reason)}`,
    });
  }

  if (rebutB.status === 'fulfilled') {
    turns.push({
      heading: `Round 2: Rebuttal — Debater B (${debaterBDisplay})`,
      body: rebutB.value.text,
      latencyMs: rebutB.value.latencyMs,
    });
    logSuccess('B rebuttal', rebutB.value.latencyMs);
  } else {
    hadFailures = true;
    logError('B rebuttal failed', rebutB.reason);
    turns.push({
      heading: `Round 2: Rebuttal — Debater B (${debaterBDisplay})`,
      body: `**Error:** ${rebutB.reason instanceof Error ? rebutB.reason.message : String(rebutB.reason)}`,
    });
  }
  flush();

  // -----------------------------------------------------------------------
  // Round 3: Crux nomination (parallel; each sees openings + rebuttals)
  // -----------------------------------------------------------------------
  log('Round 3: crux nomination (parallel)...');
  const transcript3 = buildTranscript(turns);
  const [cruxA, cruxB] = await Promise.allSettled([
    callModel(opts.debaterA, debaterSystemPrompt(ctx, 'A'), cruxNominationPrompt(transcript3), registry),
    callModel(opts.debaterB, debaterSystemPrompt(ctx, 'B'), cruxNominationPrompt(transcript3), registry),
  ]);

  if (cruxA.status === 'fulfilled') {
    turns.push({
      heading: `Round 3: Crux nomination — Debater A (${debaterADisplay})`,
      body: cruxA.value.text,
      latencyMs: cruxA.value.latencyMs,
    });
    logSuccess('A cruxes', cruxA.value.latencyMs);
  } else {
    hadFailures = true;
    logError('A cruxes failed', cruxA.reason);
    turns.push({
      heading: `Round 3: Crux nomination — Debater A (${debaterADisplay})`,
      body: `**Error:** ${cruxA.reason instanceof Error ? cruxA.reason.message : String(cruxA.reason)}`,
    });
  }

  if (cruxB.status === 'fulfilled') {
    turns.push({
      heading: `Round 3: Crux nomination — Debater B (${debaterBDisplay})`,
      body: cruxB.value.text,
      latencyMs: cruxB.value.latencyMs,
    });
    logSuccess('B cruxes', cruxB.value.latencyMs);
  } else {
    hadFailures = true;
    logError('B cruxes failed', cruxB.reason);
    turns.push({
      heading: `Round 3: Crux nomination — Debater B (${debaterBDisplay})`,
      body: `**Error:** ${cruxB.reason instanceof Error ? cruxB.reason.message : String(cruxB.reason)}`,
    });
  }
  flush();

  // -----------------------------------------------------------------------
  // Round 4: Moderator identifies the major cruxes
  // -----------------------------------------------------------------------
  log('Round 4: moderator identifies major cruxes...');
  try {
    const r4 = await callModel(
      opts.moderator,
      undefined,
      moderatorCruxIdentificationPrompt(ctx, buildTranscript(turns)),
      registry,
    );
    turns.push({
      heading: `Round 4: Major cruxes — Moderator (${moderatorDisplay})`,
      body: r4.text,
      latencyMs: r4.latencyMs,
    });
    logSuccess('round 4', r4.latencyMs);
  } catch (err) {
    hadFailures = true;
    logError('round 4 failed', err);
    turns.push({
      heading: `Round 4: Major cruxes — Moderator (${moderatorDisplay})`,
      body: `**Error:** ${err instanceof Error ? err.message : String(err)}`,
    });
  }
  flush();

  // -----------------------------------------------------------------------
  // Round 5: Crux debate (parallel)
  // -----------------------------------------------------------------------
  log('Round 5: crux debate (parallel)...');
  const transcript5 = buildTranscript(turns);
  const [debateA, debateB] = await Promise.allSettled([
    callModel(opts.debaterA, debaterSystemPrompt(ctx, 'A'), cruxDebatePrompt(transcript5), registry),
    callModel(opts.debaterB, debaterSystemPrompt(ctx, 'B'), cruxDebatePrompt(transcript5), registry),
  ]);

  if (debateA.status === 'fulfilled') {
    turns.push({
      heading: `Round 5: Crux debate — Debater A (${debaterADisplay})`,
      body: debateA.value.text,
      latencyMs: debateA.value.latencyMs,
    });
    logSuccess('A crux debate', debateA.value.latencyMs);
  } else {
    hadFailures = true;
    logError('A crux debate failed', debateA.reason);
    turns.push({
      heading: `Round 5: Crux debate — Debater A (${debaterADisplay})`,
      body: `**Error:** ${debateA.reason instanceof Error ? debateA.reason.message : String(debateA.reason)}`,
    });
  }

  if (debateB.status === 'fulfilled') {
    turns.push({
      heading: `Round 5: Crux debate — Debater B (${debaterBDisplay})`,
      body: debateB.value.text,
      latencyMs: debateB.value.latencyMs,
    });
    logSuccess('B crux debate', debateB.value.latencyMs);
  } else {
    hadFailures = true;
    logError('B crux debate failed', debateB.reason);
    turns.push({
      heading: `Round 5: Crux debate — Debater B (${debaterBDisplay})`,
      body: `**Error:** ${debateB.reason instanceof Error ? debateB.reason.message : String(debateB.reason)}`,
    });
  }
  flush();

  // -----------------------------------------------------------------------
  // Round 6: Closing (parallel)
  // -----------------------------------------------------------------------
  log('Round 6: closings (parallel)...');
  const transcript6 = buildTranscript(turns);
  const [closeA, closeB] = await Promise.allSettled([
    callModel(opts.debaterA, debaterSystemPrompt(ctx, 'A'), closingPrompt(transcript6), registry),
    callModel(opts.debaterB, debaterSystemPrompt(ctx, 'B'), closingPrompt(transcript6), registry),
  ]);

  if (closeA.status === 'fulfilled') {
    turns.push({
      heading: `Round 6: Closing — Debater A (${debaterADisplay})`,
      body: closeA.value.text,
      latencyMs: closeA.value.latencyMs,
    });
    logSuccess('A closing', closeA.value.latencyMs);
  } else {
    hadFailures = true;
    logError('A closing failed', closeA.reason);
    turns.push({
      heading: `Round 6: Closing — Debater A (${debaterADisplay})`,
      body: `**Error:** ${closeA.reason instanceof Error ? closeA.reason.message : String(closeA.reason)}`,
    });
  }

  if (closeB.status === 'fulfilled') {
    turns.push({
      heading: `Round 6: Closing — Debater B (${debaterBDisplay})`,
      body: closeB.value.text,
      latencyMs: closeB.value.latencyMs,
    });
    logSuccess('B closing', closeB.value.latencyMs);
  } else {
    hadFailures = true;
    logError('B closing failed', closeB.reason);
    turns.push({
      heading: `Round 6: Closing — Debater B (${debaterBDisplay})`,
      body: `**Error:** ${closeB.reason instanceof Error ? closeB.reason.message : String(closeB.reason)}`,
    });
  }
  flush();

  // -----------------------------------------------------------------------
  // Final synthesis
  // -----------------------------------------------------------------------
  log('Final synthesis (adversarial collaboration artefact)...');
  let synthesisBlock = '';
  try {
    const syn = await callModel(
      opts.moderator,
      undefined,
      finalSynthesisPrompt(ctx, buildTranscript(turns)),
      registry,
    );
    synthesisBlock = `# Synthesis (${moderatorDisplay})\n\n${normaliseHeadings(syn.text)}\n\n---\n\n`;
    logSuccess('synthesis', syn.latencyMs);
  } catch (err) {
    hadFailures = true;
    logError('synthesis failed', err);
    synthesisBlock = `# Synthesis (${moderatorDisplay})\n\n**Error:** ${err instanceof Error ? err.message : String(err)}\n\n---\n\n`;
  }
  flush(synthesisBlock);

  // Save the raw turns as JSON for reproducibility
  writeFileSync(join(outputDir, 'turns.json'), JSON.stringify({
    motion: opts.motion,
    positionA: opts.positionA,
    positionB: opts.positionB,
    debaterA: opts.debaterA,
    debaterB: opts.debaterB,
    moderator: opts.moderator,
    timestamp: new Date().toISOString(),
    turns,
  }, null, 2));

  console.log('');
  log(`\x1b[1m\x1b[32m✅ Debate complete.\x1b[0m`);
  log(`Markdown: ${liveFile}`);
  log(`HTML:     ${htmlPathFor(liveFile)}`);

  notifyDebateComplete(opts.motion, liveFile, hadFailures);
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

program
  .name('debate')
  .description('Run a structured crux-finding debate between two AI models with a third as moderator')
  .version('0.1.0')
  .requiredOption('--motion <text>', 'The debate motion / question')
  .requiredOption('--position-a <text>', 'Debater A\'s position statement')
  .requiredOption('--position-b <text>', 'Debater B\'s position statement')
  .requiredOption('--debater-a <model>', 'Model ID for debater A (must exist in models.json)')
  .requiredOption('--debater-b <model>', 'Model ID for debater B')
  .requiredOption('--moderator <model>', 'Model ID for the moderator')
  .option('-o, --output <dir>', 'Output directory (default: auto-generated)')
  .action(async (options: {
    motion: string;
    positionA: string;
    positionB: string;
    debaterA: string;
    debaterB: string;
    moderator: string;
    output?: string;
  }) => {
    try {
      await runDebate({
        motion: options.motion,
        positionA: options.positionA,
        positionB: options.positionB,
        debaterA: options.debaterA,
        debaterB: options.debaterB,
        moderator: options.moderator,
        outputDir: options.output,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`\n\x1b[31mError:\x1b[0m ${msg}`);
      notifyDebateError(msg);
      process.exit(1);
    }
  });

program.parse();
