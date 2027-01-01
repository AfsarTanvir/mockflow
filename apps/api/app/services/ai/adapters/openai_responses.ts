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

/** ChatGPT models, over the Responses API (stateless: nothing is stored at OpenAI). */

type InputItem = OpenAI.Responses.ResponseInputItem;

function client({ apiKey, baseUrl }: ProviderConfig) {
  return new OpenAI({
    apiKey,
    baseURL: baseUrl,
    // Keep the server's own OPENAI_ORG_ID / OPENAI_PROJECT_ID out of users' requests.
    organization: null,
    project: null,
    timeout: PROVIDER_TIMEOUT_MS,
  });
}

function toInput(history: HistoryItem[]): InputItem[] {
  const input: InputItem[] = [];
  for (const item of history) {
    if (item.role === 'user') {
      input.push({ role: 'user', content: item.content });
      continue;
    }
    if (item.raw) {
      // Includes the encrypted reasoning items, which the next step needs.
      input.push(...(item.raw as InputItem[]));
    } else {
      if (item.content || item.toolCalls.length === 0) {
        input.push({ role: 'assistant', content: item.content || NO_TEXT });
      }
      for (const c of item.toolCalls) {
        input.push({
          type: 'function_call',
          call_id: c.id,
          name: c.name,
          arguments: JSON.stringify(c.input),
        });
      }
    }
    for (const c of item.toolCalls) {
      input.push({ type: 'function_call_output', call_id: c.id, output: c.result ?? '' });
    }
  }
  return input;
}

export const openaiResponsesAdapter: ProviderAdapter = {
  async listModels(config) {
    const ids: string[] = [];
    for await (const model of client(config).models.list()) ids.push(model.id);
    // The list also holds embedding, audio, image and moderation models.
    return ids
      .filter((id) => /^(gpt-|o\d|chatgpt-)/.test(id))
      .filter((id) => !/audio|realtime|image|transcribe|tts|search|instruct/.test(id))
      .sort()
      .reverse();
  },

  async run(config, { model, system, tools, history, signal, onText }) {
    const stream = client(config).responses.stream(
      {
        model,
        instructions: system,
        input: toInput(history),
        tools: tools.map((t) => ({
          type: 'function' as const,
          name: t.name,
          description: t.description,
          parameters: t.inputSchema as Record<string, unknown>,
          strict: false,
        })),
        max_output_tokens: MAX_OUTPUT_TOKENS,
        store: false,
      },
      { signal }
    );
    stream.on('response.output_text.delta', (event) => onText(event.delta));
    const response = await stream.finalResponse();
    if (response.status === 'failed') {
      const { code, message } = response.error ?? {};
      const status = code === 'rate_limit_exceeded' ? 429 : code === 'server_error' ? 500 : 400;
      throw Object.assign(new Error(message ?? 'The reply failed'), { status });
    }

    const calls = response.output.filter((o) => o.type === 'function_call');
    const refused =
      response.incomplete_details?.reason === 'content_filter' ||
      response.output.some(
        (o) => o.type === 'message' && o.content.some((c) => c.type === 'refusal')
      );
    const finished = response.status === 'completed';
    return {
      text: response.output
        .flatMap((o) => (o.type === 'message' ? o.content : []))
        .map((c) => (c.type === 'output_text' ? c.text : c.refusal))
        .join(''),
      toolCalls: calls.map((c) => ({
        id: c.call_id,
        name: c.name,
        input: parseArguments(c.arguments),
      })),
      // `parsed_arguments` / `parsed` are added by the SDK; the API rejects them.
      raw: response.output.length > 0 ? stripParsed(response.output) : null,
      stop: refused ? 'refusal' : !finished ? 'length' : calls.length > 0 ? 'tools' : 'done',
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };
  },
};

function stripParsed(output: unknown): unknown {
  return JSON.parse(
    JSON.stringify(output, (key, value) =>
      key === 'parsed_arguments' || key === 'parsed' ? undefined : value
    )
  );
}
