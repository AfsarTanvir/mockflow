import Anthropic from '@anthropic-ai/sdk';
import {
  MAX_OUTPUT_TOKENS,
  NO_TEXT,
  PROVIDER_TIMEOUT_MS,
  type HistoryItem,
  type ProviderAdapter,
  type ProviderConfig,
} from '#services/ai/types';

/** Claude, over the Messages API. */

function client({ apiKey, baseUrl }: ProviderConfig) {
  // authToken: null keeps an ANTHROPIC_AUTH_TOKEN on the server out of users' requests.
  return new Anthropic({
    apiKey,
    authToken: null,
    baseURL: baseUrl,
    timeout: PROVIDER_TIMEOUT_MS,
  });
}

function toMessages(history: HistoryItem[]): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [];
  for (const item of history) {
    if (item.role === 'user') {
      messages.push({ role: 'user', content: item.content });
      continue;
    }
    // Thinking blocks must go back exactly as they came, so prefer the raw content.
    const content: Anthropic.ContentBlockParam[] = item.raw
      ? (item.raw as Anthropic.ContentBlockParam[])
      : [
          ...(item.content || item.toolCalls.length === 0
            ? [{ type: 'text' as const, text: item.content || NO_TEXT }]
            : []),
          ...item.toolCalls.map((c) => ({
            type: 'tool_use' as const,
            id: c.id,
            name: c.name,
            input: c.input,
          })),
        ];
    messages.push({ role: 'assistant', content });
    if (item.toolCalls.length > 0) {
      messages.push({
        role: 'user',
        content: item.toolCalls.map((c) => ({
          type: 'tool_result' as const,
          tool_use_id: c.id,
          content: c.result ?? '',
          is_error: c.status !== 'done',
        })),
      });
    }
  }
  return messages;
}

export const anthropicAdapter: ProviderAdapter = {
  async listModels(config) {
    const ids: string[] = [];
    for await (const model of client(config).models.list({ limit: 100 })) ids.push(model.id);
    return ids;
  },

  async run(config, { model, system, tools, history, signal, onText }) {
    const stream = client(config).messages.stream(
      {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Caches the tools + system prompt + history so far: follow-up steps re-read
        // them at a fraction of the price.
        cache_control: { type: 'ephemeral' },
        system,
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
        })),
        messages: toMessages(history),
      },
      { signal }
    );
    stream.on('text', onText);
    const message = await stream.finalMessage();

    const calls = message.content.filter((b) => b.type === 'tool_use');
    const usage = message.usage;
    return {
      text: message.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join(''),
      toolCalls: calls.map((b) => ({
        id: b.id,
        name: b.name,
        input: (b.input ?? {}) as Record<string, unknown>,
      })),
      // Claude may end a turn with no content, and refuses to get an empty one back.
      raw: message.content.length > 0 ? message.content : null,
      stop:
        message.stop_reason === 'tool_use'
          ? 'tools'
          : message.stop_reason === 'refusal'
            ? 'refusal'
            : message.stop_reason === 'end_turn'
              ? 'done'
              : 'length',
      inputTokens:
        usage.input_tokens +
        (usage.cache_read_input_tokens ?? 0) +
        (usage.cache_creation_input_tokens ?? 0),
      outputTokens: usage.output_tokens,
    };
  },
};
