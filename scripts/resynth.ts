// One-off resynthesis script: reads turns.json from a completed (or partially completed)
// debate run and re-attempts the final moderator synthesis, then patches results.md / results.html.

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as dotenvConfig } from 'dotenv';
dotenvConfig({ override: true });
import { generateText } from 'ai';
import {
  loadRegistry,
  getEntry,
  buildLanguageModel,
  maxOutputTokensFor,
} from './models.js';
import { finalSynthesisPrompt, type DebateContext } from './prompts.js';
import { renderHtml } from './html.js';

const SKILL_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const REGISTRY_PATH = join(SKILL_DIR, 'models.json');
const REGISTRY_OVERRIDE_PATH = join(SKILL_DIR, 'config.json');

function normaliseHeadings(text: string): string {
  return text.replace(/^# /gm, '## ').replace(/^## ## /gm, '## ');
}

function buildTranscript(turns: Array<{ heading: string; body: string }>): string {
  return turns.map((t) => `## ${t.heading}\n\n${t.body}`).join('\n\n---\n\n');
}

async function main() {
  const outputDir = process.argv[2];
  if (!outputDir) {
    console.error('Usage: tsx resynth.ts <output-dir>');
    process.exit(1);
  }

  const turnsPath = join(outputDir, 'turns.json');
  const data = JSON.parse(readFileSync(turnsPath, 'utf-8'));
  const registry = loadRegistry(REGISTRY_PATH, REGISTRY_OVERRIDE_PATH);

  const debaterAEntry = getEntry(registry, data.debaterA);
  const debaterBEntry = getEntry(registry, data.debaterB);
  const moderatorEntry = getEntry(registry, data.moderator);

  const debaterAName = debaterAEntry.display_name || data.debaterA;
  const debaterBName = debaterBEntry.display_name || data.debaterB;
  const moderatorName = moderatorEntry.display_name || data.moderator;

  const ctx: DebateContext = {
    motion: data.motion,
    positionA: data.positionA,
    positionB: data.positionB,
    debaterAName,
    debaterBName,
  };

  const transcript = buildTranscript(data.turns);
  const prompt = finalSynthesisPrompt(ctx, transcript);

  console.log(`Re-running synthesis with ${moderatorName}...`);
  const model = buildLanguageModel(moderatorEntry);
  const maxTokens = maxOutputTokensFor(moderatorEntry);

  const TIMEOUT_MS = 1_500_000; // 25 min — longer than default
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const startTime = Date.now();

  try {
    const result = await generateText({
      model,
      prompt,
      maxOutputTokens: maxTokens,
      abortSignal: controller.signal,
    });
    clearTimeout(timeout);
    const latencyMs = Date.now() - startTime;
    console.log(`✓ synthesis (${(latencyMs / 1000).toFixed(1)}s)`);

    const synthesisBlock = `# Synthesis (${moderatorName})\n\n${normaliseHeadings(result.text)}\n\n---\n\n`;

    // Build metadata block (matches debate.ts format)
    const timestamp = new Date(data.timestamp).toLocaleString();
    const metadata = `# Debate: ${data.motion}\n\n` +
      `- **Debater A (${debaterAName}):** ${data.positionA}\n` +
      `- **Debater B (${debaterBName}):** ${data.positionB}\n` +
      `- **Moderator:** ${moderatorName}\n` +
      `- **Timestamp:** ${timestamp}\n\n---\n\n`;

    const content = metadata + synthesisBlock + `# Transcript\n\n---\n\n` + transcript;
    const mdPath = join(outputDir, 'results.md');
    writeFileSync(mdPath, content);
    console.log(`Wrote ${mdPath}`);

    const htmlPath = join(outputDir, 'results.html');
    writeFileSync(htmlPath, renderHtml(content, mdPath));
    console.log(`Wrote ${htmlPath}`);
  } catch (err) {
    clearTimeout(timeout);
    console.error('synthesis failed:', err);
    process.exit(1);
  }
}

main();
