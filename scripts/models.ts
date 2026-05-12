/**
 * Model registry and provider factory.
 *
 * The registry is a flat JSON dict mapping user-facing model IDs to entries
 * specifying which provider/SDK model to use. We support OpenAI, Anthropic,
 * Google, and xAI via the Vercel AI SDK.
 */

import { readFileSync, existsSync } from 'fs';
import type { LanguageModel } from 'ai';
import { openai } from '@ai-sdk/openai';
import { google } from '@ai-sdk/google';
import { xai } from '@ai-sdk/xai';
import { createAnthropic } from '@ai-sdk/anthropic';

export type Provider = 'openai' | 'anthropic' | 'google' | 'xai';

export interface ModelEntry {
  provider: Provider;
  model_id: string;
  display_name?: string;
  /** Enable extended thinking / reasoning mode where the provider supports it. */
  reasoning?: boolean;
  /** Optional max output tokens override. Defaults to 16k (32k for reasoning models). */
  max_output_tokens?: number;
}

export type Registry = Record<string, ModelEntry>;

const anthropicClient = createAnthropic({ baseURL: 'https://api.anthropic.com/v1' });

/**
 * Load the registry from a JSON file, optionally merging in a local override file.
 */
export function loadRegistry(registryPath: string, overridePath?: string): Registry {
  const base: Registry = JSON.parse(readFileSync(registryPath, 'utf-8'));
  if (overridePath && existsSync(overridePath)) {
    const overrides: Registry = JSON.parse(readFileSync(overridePath, 'utf-8'));
    return { ...base, ...overrides };
  }
  return base;
}

/**
 * Look up a model in the registry. Throws if not found.
 */
export function getEntry(registry: Registry, modelId: string): ModelEntry {
  const entry = registry[modelId];
  if (!entry) {
    const available = Object.keys(registry).join(', ');
    throw new Error(`Unknown model: ${modelId}. Available: ${available}`);
  }
  return entry;
}

/**
 * Build a Vercel-AI-SDK LanguageModel instance for the given registry entry.
 */
export function buildLanguageModel(entry: ModelEntry): LanguageModel {
  switch (entry.provider) {
    case 'openai':
      return openai.responses(entry.model_id);
    case 'anthropic':
      return anthropicClient(entry.model_id);
    case 'google':
      return google(entry.model_id);
    case 'xai':
      return xai.responses(entry.model_id);
  }
}

/**
 * Sensible default max-tokens cap by reasoning mode. Can be overridden per-entry.
 */
export function maxOutputTokensFor(entry: ModelEntry): number {
  return entry.max_output_tokens ?? (entry.reasoning ? 32000 : 16000);
}
