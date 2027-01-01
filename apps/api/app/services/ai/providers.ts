import env from '#start/env';
import type { ProviderAdapter } from '#services/ai/types';
import { anthropicAdapter } from '#services/ai/adapters/anthropic';
import { openaiResponsesAdapter } from '#services/ai/adapters/openai_responses';
import { chatCompletionsAdapter } from '#services/ai/adapters/chat_completions';

/**
 * The AI services a user can connect. Hosts are fixed here (or set by the operator
 * through env), never taken from a request: a user-supplied URL would let anyone make
 * this server call internal addresses.
 */

export const PROVIDER_IDS = ['anthropic', 'openai', 'gemini', 'openrouter'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface Provider {
  id: ProviderId;
  label: string;
  /** Used when the user hasn't picked a model, if their key offers it. */
  defaultModel: string;
  baseUrl: () => string;
  adapter: ProviderAdapter;
}

export const PROVIDERS: Record<ProviderId, Provider> = {
  anthropic: {
    id: 'anthropic',
    label: 'Claude',
    defaultModel: 'claude-opus-5-6',
    baseUrl: () => env.get('AI_ANTHROPIC_BASE_URL') || 'https://api.anthropic.com',
    adapter: anthropicAdapter,
  },
  openai: {
    id: 'openai',
    label: 'ChatGPT',
    defaultModel: 'gpt-6.2-sol',
    baseUrl: () => env.get('AI_OPENAI_BASE_URL') || 'https://api.openai.com/v1',
    adapter: openaiResponsesAdapter,
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    defaultModel: 'gemini-3.8-flash',
    baseUrl: () =>
      env.get('AI_GEMINI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta/openai',
    adapter: chatCompletionsAdapter({
      filterModels: (id) =>
        id.startsWith('gemini-') && !/embedding|image|tts|audio|live|robotics|computer/.test(id),
      // Google's documented stand-in for calls that carry no Gemini signature.
      foreignCall: {
        extra_content: { google: { thought_signature: 'skip_thought_signature_validator' } },
      },
    }),
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'openrouter/auto',
    baseUrl: () => env.get('AI_OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1',
    adapter: chatCompletionsAdapter({ keyCheckPath: '/key' }),
  },
};
