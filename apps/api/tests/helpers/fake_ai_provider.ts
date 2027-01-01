import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * A stand-in for the AI providers: Anthropic Messages, OpenAI Responses and Chat
 * Completions (Gemini / OpenRouter), streaming in each one's real event format.
 *
 * It is strict where the real APIs are: a wrong key, a tool call without a result, an
 * edited or missing reasoning block all get an error, so a spec that passes here proves
 * the history we send is one the providers accept.
 */

export interface FakeCall {
  name: string;
  input: Record<string, unknown>;
  /** Send this text as the arguments instead of `input`. */
  rawArguments?: string;
}
export interface FakeTurn {
  text?: string;
  calls?: FakeCall[];
  stop?: 'length' | 'refusal';
  /** Ids for the calls, for providers that make up unusual ones. */
  ids?: string[];
  /** Claude: end the turn without any content. */
  empty?: boolean;
  /** OpenAI: start the reply, then report it as failed. */
  failed?: string;
  /** Answer with this HTTP error instead. */
  error?: { status: number; message: string };
  /** Wait between text pieces, to have time to stop the run. */
  slowMs?: number;
  /** Close the connection halfway through. */
  drop?: boolean;
}
export interface FakeRequest {
  format: 'anthropic' | 'responses' | 'chat' | 'openrouter';
  body: any;
  headers: IncomingMessage['headers'];
}

export const GOOD_KEY = 'sk-test-good-key-1234';
const MODELS: Record<string, string[]> = {
  anthropic: ['claude-opus-5-6', 'claude-haiku-5-5'],
  responses: ['gpt-6.2-sol', 'gpt-6-luna', 'text-embedding-3-small', 'gpt-realtime'],
  chat: ['models/gemini-3.8-flash', 'models/gemini-embedding-2', 'models/gemini-3.5-flash-lite'],
  openrouter: ['openrouter/auto', 'anthropic/claude-opus-5.6'],
};

class BadRequest extends Error {}

export class FakeAiProvider {
  /** Answers, used in order. When empty, `respond` decides. */
  script: FakeTurn[] = [];
  respond: (request: FakeRequest) => FakeTurn | Promise<FakeTurn> = () => ({ text: 'OK.' });
  requests: FakeRequest[] = [];
  private server: Server | null = null;
  private sequence = 0;

  async start(port = 0): Promise<this> {
    this.server = createServer((req, res) => {
      this.handle(req, res).catch((error) => {
        const status = error instanceof BadRequest ? 400 : 500;
        if (!res.headersSent) sendJson(res, status, { error: { message: String(error.message) } });
        else res.destroy();
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(port, '127.0.0.1', resolve));
    return this;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise<void>((resolve) => this.server?.close(() => resolve()) ?? resolve());
    this.server = null;
  }

  reset(): void {
    this.script = [];
    this.requests = [];
    this.respond = () => ({ text: 'OK.' });
  }

  /** Base URL per provider, as the AI_*_BASE_URL variables take it. */
  url(format: FakeRequest['format']): string {
    const { port } = this.server!.address() as AddressInfo;
    return `http://127.0.0.1:${port}/${format}`;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://fake');
    const format = url.pathname.split('/')[1] as FakeRequest['format'];
    const key =
      (req.headers['x-api-key'] as string) ?? req.headers.authorization?.replace('Bearer ', '');
    if (key !== GOOD_KEY) {
      const error = { type: 'authentication_error', message: `Incorrect API key: ${key}` };
      return sendJson(res, 401, { type: 'error', error });
    }
    if (url.pathname.endsWith('/models')) {
      const data = MODELS[format]!.map((id) => ({ id, type: 'model', object: 'model' }));
      return sendJson(res, 200, { object: 'list', data, has_more: false });
    }
    if (url.pathname.endsWith('/key')) return sendJson(res, 200, { data: {} });

    const text = await readBody(req);
    // JSON.stringify writes half an emoji as an escape, which the real APIs refuse.
    if (/\\ud[89a-f][0-9a-f]{2}/i.test(text)) throw new BadRequest('no low surrogate in string');
    const body = JSON.parse(text);
    const request = { format, body, headers: req.headers };
    this.requests.push(request);
    CHECKS[format](body);

    const turn = this.script.shift() ?? (await this.respond(request));
    if (turn.error) {
      return sendJson(res, turn.error.status, {
        type: 'error',
        error: { type: 'error', message: turn.error.message },
      });
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const n = ++this.sequence;
    if (format === 'anthropic') await this.anthropic(res, turn, n);
    if (format === 'responses') await this.responses(res, turn, n);
    if (format === 'chat' || format === 'openrouter') await this.chat(res, turn, n, format);
    res.end();
  }

  private async pieces(turn: FakeTurn, res: ServerResponse, send: (piece: string) => void) {
    const parts = (turn.text ?? '').match(/.{1,12}/gs) ?? [];
    for (const [i, part] of parts.entries()) {
      if (res.destroyed) return;
      send(part);
      if (turn.drop && i >= parts.length / 2) {
        // Let the first half reach the client, or its SDK just retries the request.
        await new Promise((r) => setTimeout(r, 50));
        res.destroy();
        return;
      }
      if (turn.slowMs) await new Promise((r) => setTimeout(r, turn.slowMs));
    }
  }

  private async anthropic(res: ServerResponse, turn: FakeTurn, n: number) {
    const send = (type: string, data: object) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    let index = 0;
    const block = (content_block: object, deltas: object[]) => {
      send('content_block_start', { index, content_block });
      for (const delta of deltas) send('content_block_delta', { index, delta });
      send('content_block_stop', { index: index++ });
    };
    send('message_start', {
      message: {
        id: `msg_${n}`,
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-6',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 1, cache_read_input_tokens: 90 },
      },
    });
    if (!turn.empty) {
      block({ type: 'thinking', thinking: '', signature: '' }, [
        { type: 'signature_delta', signature: `sig_${n}` },
      ]);
    }
    if (turn.text) {
      send('content_block_start', { index, content_block: { type: 'text', text: '' } });
      await this.pieces(turn, res, (text) =>
        send('content_block_delta', { index, delta: { type: 'text_delta', text } })
      );
      if (res.destroyed) return;
      send('content_block_stop', { index: index++ });
    }
    for (const [i, call] of (turn.calls ?? []).entries()) {
      const json = call.rawArguments ?? JSON.stringify(call.input);
      const half = Math.ceil(json.length / 2);
      block({ type: 'tool_use', id: `toolu_${n}_${i}`, name: call.name, input: {} }, [
        { type: 'input_json_delta', partial_json: json.slice(0, half) },
        { type: 'input_json_delta', partial_json: json.slice(half) },
      ]);
    }
    const stop_reason =
      turn.stop === 'length'
        ? 'max_tokens'
        : (turn.stop ?? (turn.calls?.length ? 'tool_use' : 'end_turn'));
    send('message_delta', {
      delta: { stop_reason, stop_sequence: null },
      usage: { output_tokens: 20 },
    });
    send('message_stop', {});
  }

  private async responses(res: ServerResponse, turn: FakeTurn, n: number) {
    let sequence_number = 0;
    const send = (type: string, data: object) =>
      res.write(
        `event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: sequence_number++, ...data })}\n\n`
      );
    const base = {
      id: `resp_${n}`,
      object: 'response',
      created_at: 1,
      model: 'gpt-6.2-sol',
      error: null,
      incomplete_details: null,
      instructions: null,
      metadata: {},
      parallel_tool_calls: true,
      tool_choice: 'auto',
      tools: [],
      temperature: 1,
      top_p: 1,
    };
    send('response.created', { response: { ...base, status: 'in_progress', output: [] } });
    if (turn.failed) {
      const error = { code: turn.failed, message: 'The model failed.' };
      send('response.failed', { response: { ...base, status: 'failed', output: [], error } });
      return;
    }
    const output: any[] = [];
    const add = (item: any, during?: () => void) => {
      const output_index = output.length;
      send('response.output_item.added', { output_index, item: { ...item, content: [] } });
      during?.();
      send('response.output_item.done', { output_index, item });
      output.push(item);
    };
    add({ id: `rs_${n}`, type: 'reasoning', summary: [], encrypted_content: `enc_${n}` });
    if (turn.text) {
      const output_index = output.length;
      const item_id = `m_${n}`;
      const part = { type: 'output_text', text: '', annotations: [] };
      const message = { id: item_id, type: 'message', role: 'assistant' };
      send('response.output_item.added', {
        output_index,
        item: { ...message, status: 'in_progress', content: [] },
      });
      send('response.content_part.added', { output_index, item_id, content_index: 0, part });
      await this.pieces(turn, res, (delta) =>
        send('response.output_text.delta', { output_index, item_id, content_index: 0, delta })
      );
      if (res.destroyed) return;
      const content = [{ ...part, text: turn.text }];
      const item = { ...message, status: 'completed', content };
      send('response.output_item.done', { output_index, item });
      output.push(item);
    }
    for (const [i, call] of (turn.calls ?? []).entries()) {
      add({
        id: `fc_${n}_${i}`,
        type: 'function_call',
        call_id: `call_${n}_${i}`,
        name: call.name,
        arguments: call.rawArguments ?? JSON.stringify(call.input),
        status: 'completed',
      });
    }
    const incomplete = turn.stop === 'length';
    send(incomplete ? 'response.incomplete' : 'response.completed', {
      response: {
        ...base,
        status: incomplete ? 'incomplete' : 'completed',
        incomplete_details: incomplete ? { reason: 'max_output_tokens' } : null,
        output,
        usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120 },
      },
    });
  }

  private async chat(
    res: ServerResponse,
    turn: FakeTurn,
    n: number,
    format: 'chat' | 'openrouter'
  ) {
    const send = (data: object) =>
      res.write(
        `data: ${JSON.stringify({ id: `c_${n}`, object: 'chat.completion.chunk', created: 1, model: 'm', ...data })}\n\n`
      );
    const delta = (d: object, finish_reason: string | null = null) =>
      send({ choices: [{ index: 0, delta: d, finish_reason }] });
    if (format === 'openrouter') {
      // Text in pieces, its signature last, as OpenRouter streams it for Claude.
      const detail = { type: 'reasoning.text', index: 0 };
      delta({ reasoning_details: [{ ...detail, text: 'Let me ' }] });
      delta({ reasoning_details: [{ ...detail, text: 'think.' }] });
      delta({ reasoning_details: [{ ...detail, signature: `sig_${n}` }] });
    }
    await this.pieces(turn, res, (content) => delta({ role: 'assistant', content }));
    if (res.destroyed) return;
    for (const [index, call] of (turn.calls ?? []).entries()) {
      const json = call.rawArguments ?? JSON.stringify(call.input);
      const half = Math.ceil(json.length / 2);
      delta({
        tool_calls: [
          {
            index,
            id: turn.ids?.[index] ?? `${format}_${n}_${index}`,
            type: 'function',
            function: { name: call.name, arguments: json.slice(0, half) },
            // Like Gemini: only the first call of a step carries the signature.
            ...(format === 'chat' &&
              index === 0 && { extra_content: { google: { thought_signature: `sig_${n}` } } }),
          },
        ],
      });
      delta({ tool_calls: [{ index, function: { arguments: json.slice(half) } }] });
    }
    const finish =
      turn.stop === 'length'
        ? 'length'
        : turn.stop === 'refusal'
          ? 'content_filter'
          : turn.calls?.length
            ? 'tool_calls'
            : 'stop';
    delta({}, finish);
    send({
      choices: [],
      usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
    });
    res.write('data: [DONE]\n\n');
  }
}

function assertPaired(open: Set<string>, where: string) {
  if (open.size > 0) throw new BadRequest(`${where}: no result for ${[...open].join(', ')}`);
}

function checkAnthropic(body: any) {
  if (!body.max_tokens || !body.model) throw new BadRequest('max_tokens and model are required');
  if (body.messages[0]?.role !== 'user') throw new BadRequest('first message must be user');
  let open = new Set<string>();
  for (const message of body.messages) {
    const blocks =
      typeof message.content === 'string'
        ? [{ type: 'text', text: message.content }]
        : message.content;
    if (blocks.length === 0) throw new BadRequest('empty content');
    if (message.role === 'assistant') {
      assertPaired(open, 'tool_use');
      open = new Set(blocks.filter((b: any) => b.type === 'tool_use').map((b: any) => b.id));
    }
    for (const b of blocks) {
      if (b.type === 'text' && !b.text) throw new BadRequest('text blocks must be non-empty');
      if (b.type === 'thinking' && !/^sig_\d+$/.test(b.signature)) {
        throw new BadRequest('thinking block was edited');
      }
      if (b.type === 'tool_use' && !/^[a-zA-Z0-9_-]+$/.test(b.id)) {
        throw new BadRequest('tool_use.id must match ^[a-zA-Z0-9_-]+$');
      }
      if (b.type === 'tool_result' && !open.delete(b.tool_use_id)) {
        throw new BadRequest(`unexpected tool_result ${b.tool_use_id}`);
      }
    }
    if (message.role === 'user') assertPaired(open, 'tool_use');
  }
  assertPaired(open, 'tool_use');
}

function checkResponses(body: any) {
  if (body.store !== false) throw new BadRequest('expected store: false');
  const open = new Set<string>();
  for (const [i, item] of body.input.entries()) {
    if ('parsed_arguments' in item) throw new BadRequest('unknown field parsed_arguments');
    if (item.type === 'reasoning') {
      if (!item.encrypted_content) throw new BadRequest('reasoning without encrypted_content');
      if (!body.input[i + 1]) throw new BadRequest('reasoning without its following item');
    }
    if (item.type === 'function_call') open.add(item.call_id);
    else if (item.type === 'function_call_output') {
      if (!open.delete(item.call_id)) throw new BadRequest('output for an unknown call');
    } else if (item.role === 'user') assertPaired(open, 'function_call');
  }
  assertPaired(open, 'function_call');
}

function checkChat(body: any, checkMessage = checkGeminiMessage) {
  const open = new Set<string>();
  for (const message of body.messages) {
    if (message.role === 'tool') {
      if (!open.delete(message.tool_call_id)) throw new BadRequest('unknown tool_call_id');
      continue;
    }
    assertPaired(open, 'tool_calls');
    for (const call of message.tool_calls ?? []) {
      JSON.parse(call.function.arguments);
      open.add(call.id);
    }
    checkMessage(message);
  }
  assertPaired(open, 'tool_calls');
}

function checkGeminiMessage(message: any) {
  const first = message.tool_calls?.[0];
  if (first && !first.extra_content?.google?.thought_signature) {
    throw new BadRequest('Function call is missing a thought_signature');
  }
}

/** A reply that OpenRouter made must come back with its reasoning, whole and unchanged. */
function checkOpenRouterMessage(message: any) {
  const made = /^openrouter_(\d+)_/.exec(message.tool_calls?.[0]?.id ?? '');
  if (!made) return;
  const [detail, ...more] = message.reasoning_details ?? [];
  if (more.length || detail?.text !== 'Let me think.' || detail.signature !== `sig_${made[1]}`) {
    throw new BadRequest('reasoning_details must be sent back unmodified');
  }
}

const CHECKS: Record<FakeRequest['format'], (body: any) => void> = {
  anthropic: checkAnthropic,
  responses: checkResponses,
  chat: (body) => checkChat(body),
  openrouter: (body) => checkChat(body, checkOpenRouterMessage),
};

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}
