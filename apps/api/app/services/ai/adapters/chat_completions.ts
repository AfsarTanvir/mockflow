import { randomUUID } from 'node:crypto';
import OpenAI from 'openai';
import {
  MAX_OUTPUT_TOKENS,
  NO_TEXT,
  PROVIDER_TIMEOUT_MS,
  parseArguments,
  type HistoryItem,
  type ProviderAdapter,
  type ProviderConfig,
} from '#services/ai/types';

/** Gemini and OpenRouter, over the Chat Completions format both of them offer. */

type Message = OpenAI.Chat.ChatCompletionMessageParam;

/** OpenRouter: one piece of the model's reasoning. */
interface ReasoningDetail {
  type: string;
  index?: number;
  text?: string | null;
  summary?: string | null;
  [field: string]: unknown;
}

/** A tool call plus the provider extras that must be sent back with it. */
interface RawCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
  /** Gemini: `{ google: { thought_signature } }`. Without it the next step is a 400. */
  extra_content?: unknown;
}

interface Options {
  /** Extra fields for a tool call that another provider made (no signature of its own). */
  foreignCall?: Partial<RawCall>;
  filterModels?: (id: string) => boolean;
  /** Path that fails for a bad key, when GET /models is public. */
  keyCheckPath?: string;
}

function client({ apiKey, baseUrl }: ProviderConfig) {
  return new OpenAI({
    apiKey,
    baseURL: baseUrl,
    organization: null,
    project: null,
    timeout: PROVIDER_TIMEOUT_MS,
  });
}

function toMessages(system: string, history: HistoryItem[], options: Options): Message[] {
  const messages: Message[] = [{ role: 'system', content: system }];
  for (const item of history) {
    if (item.role === 'user') {
      messages.push({ role: 'user', content: item.content });
      continue;
    }
    if (item.raw) {
      messages.push(item.raw as Message);
    } else if (item.toolCalls.length === 0) {
      messages.push({ role: 'assistant', content: item.content || NO_TEXT });
    } else {
      messages.push({
        role: 'assistant',
        content: item.content || null,
        tool_calls: item.toolCalls.map((c) => ({
          id: c.id,
          type: 'function' as const,
          function: { name: c.name, arguments: JSON.stringify(c.input) },
          ...options.foreignCall,
        })),
      });
    }
    for (const c of item.toolCalls) {
      messages.push({ role: 'tool', tool_call_id: c.id, content: c.result ?? '' });
    }
  }
  return messages;
}

export function chatCompletionsAdapter(options: Options = {}): ProviderAdapter {
  return {
    async listModels(config) {
      const api = client(config);
      if (options.keyCheckPath) await api.get(options.keyCheckPath);
      const ids: string[] = [];
      // Gemini prefixes ids with "models/"; it accepts them without.
      for await (const model of api.models.list()) ids.push(model.id.replace(/^models\//, ''));
      return ids.filter(options.filterModels ?? (() => true)).sort();
    },

    async run(config, { model, system, tools, history, signal, onText }) {
      const stream = await client(config).chat.completions.create(
        {
          model,
          messages: toMessages(system, history, options),
          tools: tools.map((t) => ({
            type: 'function' as const,
            function: {
              name: t.name,
              description: t.description,
              parameters: t.inputSchema as Record<string, unknown>,
            },
          })),
          max_tokens: MAX_OUTPUT_TOKENS,
          stream: true,
          stream_options: { include_usage: true },
        },
        { signal }
      );

      let text = '';
      let finish: string | null = null;
      let inputTokens = 0;
      let outputTokens = 0;
      const calls: RawCall[] = [];
      const reasoning: ReasoningDetail[] = [];

      for await (const chunk of stream) {
        if (chunk.usage) {
          inputTokens = chunk.usage.prompt_tokens;
          outputTokens = chunk.usage.completion_tokens;
        }
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        if (choice.finish_reason) finish = choice.finish_reason;
        const details = (choice.delta as { reasoning_details?: ReasoningDetail[] })
          ?.reasoning_details;
        for (const detail of details ?? []) mergeReasoning(reasoning, detail);
        if (choice.delta?.content) {
          text += choice.delta.content;
          onText(choice.delta.content);
        }
        for (const delta of choice.delta?.tool_calls ?? []) mergeCallDelta(calls, delta);
      }

      // A dropped connection ends the loop quietly; never act on half a reply.
      if (!finish) throw new Error('The stream ended before the reply was complete');

      const toolCalls = calls.map((c) => ({
        id: c.id,
        name: c.function.name,
        input: parseArguments(c.function.arguments),
      }));
      // Keep the replayed message valid even when the model's arguments weren't.
      calls.forEach((c, i) => {
        if (!toolCalls[i]!.input || !c.function.arguments) c.function.arguments = '{}';
      });
      return {
        text,
        toolCalls,
        raw: {
          role: 'assistant',
          content: text || (calls.length > 0 ? null : NO_TEXT),
          ...(calls.length > 0 && { tool_calls: calls }),
          // OpenRouter wants these back unchanged, or the next step can fail.
          ...(reasoning.length > 0 && { reasoning_details: reasoning }),
        },
        stop:
          finish === 'length'
            ? 'length'
            : finish === 'content_filter'
              ? 'refusal'
              : // Some models answer "stop" although they made tool calls.
                calls.length > 0
                ? 'tools'
                : 'done',
        inputTokens,
        outputTokens,
      };
    },
  };
}

/** Text and summaries arrive in pieces, the signature last. Other kinds come whole. */
function mergeReasoning(all: ReasoningDetail[], piece: ReasoningDetail): void {
  const last = all.at(-1);
  const field =
    piece.type === 'reasoning.text'
      ? 'text'
      : piece.type === 'reasoning.summary'
        ? 'summary'
        : null;
  if (!field || last?.type !== piece.type || last.index !== piece.index) {
    all.push({ ...piece });
    return;
  }
  const joined = (last[field] ?? '') + (piece[field] ?? '');
  const given = Object.entries(piece).filter(([, value]) => value !== null && value !== undefined);
  Object.assign(last, Object.fromEntries(given), { [field]: joined });
}

type CallDelta = OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall & {
  extra_content?: unknown;
};

/** Tool calls arrive in pieces: same `index` = same call. Some providers leave index out. */
function mergeCallDelta(calls: RawCall[], delta: CallDelta): void {
  let index: number = delta.index ?? -1;
  if (index < 0) {
    const known = delta.id ? calls.findIndex((c) => c.id === delta.id) : calls.length - 1;
    index = known >= 0 ? known : calls.length;
  }
  const call = (calls[index] ??= {
    id: delta.id || `call_${randomUUID()}`,
    type: 'function',
    function: { name: '', arguments: '' },
  });
  if (delta.function?.name) call.function.name += delta.function.name;
  if (delta.function?.arguments) call.function.arguments += delta.function.arguments;
  if (delta.extra_content) call.extra_content = delta.extra_content;
}
