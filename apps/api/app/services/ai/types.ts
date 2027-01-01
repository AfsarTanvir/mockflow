import type { ToolCall } from '#models/ai_message';
import type { ToolDefinition } from '#services/ai/tools';

/** What every provider adapter speaks. Nothing outside `adapters/` knows a wire format. */

export interface ProviderConfig {
  apiKey: string;
  baseUrl: string;
}

export type HistoryItem =
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string;
      /** All finished: each one has a `result`. */
      toolCalls: ToolCall[];
      /** The provider's own message, or null to rebuild it from the fields above. */
      raw: unknown;
    };

export interface ModelRequest {
  model: string;
  system: string;
  tools: readonly ToolDefinition[];
  history: HistoryItem[];
  signal: AbortSignal;
  onText: (delta: string) => void;
}

export interface RequestedCall {
  id: string;
  name: string;
  /** null = the model wrote arguments that aren't a JSON object. */
  input: Record<string, unknown> | null;
}

export interface ModelTurn {
  text: string;
  toolCalls: RequestedCall[];
  raw: unknown;
  /** `tools`: run toolCalls and continue. Anything else ends the run. */
  stop: 'done' | 'tools' | 'length' | 'refusal';
  inputTokens: number;
  outputTokens: number;
}

export interface ProviderAdapter {
  /** Model ids this key can use. Throws the SDK's error when the key is rejected. */
  listModels(config: ProviderConfig): Promise<string[]>;
  run(config: ProviderConfig, request: ModelRequest): Promise<ModelTurn>;
}

/** Output cap per model step. Large enough for a big mock body, small enough to bound cost. */
export const MAX_OUTPUT_TOKENS = 16_000;
export const PROVIDER_TIMEOUT_MS = 120_000;

/** Stand-in for a turn without text: providers reject empty messages. */
export const NO_TEXT = '(no reply)';

export function parseArguments(json: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(json || '{}');
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
