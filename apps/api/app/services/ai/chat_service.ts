import { createHash } from 'node:crypto';
import { Exception } from '@adonisjs/core/exceptions';
import logger from '@adonisjs/core/services/logger';
import AiConversation from '#models/ai_conversation';
import AiMessage, { type ToolCall } from '#models/ai_message';
import type AiConnection from '#models/ai_connection';
import * as AiQueries from '#queries/ai_queries';
import { configFor, describeProviderError } from '#services/ai/connection_service';
import { SYSTEM_PROMPT } from '#services/ai/knowledge';
import { PROVIDERS } from '#services/ai/providers';
import { describeTarget, executeTool, type ToolContext } from '#services/ai/tool_executor';
import { TOOLS, accessOf, findTool } from '#services/ai/tools';
import type { HistoryItem, ProviderConfig, RequestedCall } from '#services/ai/types';

/**
 * The agent loop: ask the model, run the tools it wants, repeat until it answers.
 *
 * Nothing lives in memory between requests. A change that needs approval ends the run
 * with the call stored as `pending`; the user's answer starts a new run from there. So a
 * restart, a second tab or a closed laptop never loses or repeats a change.
 */

/** Model calls per run. Stops a confused model from spending the user's money. */
const MAX_STEPS = 12;
/** About 100k tokens. Beyond this a chat gets slow and expensive: start a new one. */
const MAX_HISTORY_CHARS = 400_000;
const MAX_RUNS_PER_USER = 3;
const PARALLEL_READS = 5;
const LOCK_SECONDS = 60;
const LOCK_REFRESH_MS = 20_000;
const CONVERSATION_LIST_LIMIT = 50;

export type StopReason = 'done' | 'approval' | 'step_limit' | 'length' | 'refusal' | 'stopped';

export type ChatEvent =
  | { type: 'conversation'; conversation: AiConversation }
  | { type: 'message'; message: AiMessage }
  | { type: 'text'; delta: string }
  | { type: 'tool'; messageId: string; call: ToolCall }
  | { type: 'end'; reason: StopReason }
  | { type: 'error'; message: string };

export type Emit = (event: ChatEvent) => void;
/** A run that passed every check and holds the chat's lock. Call it exactly once. */
export type Run = (emit: Emit, signal: AbortSignal) => Promise<void>;

const fail = (message: string, status: number, code: string) =>
  new Exception(message, { status, code });

/* ------------------------------------------------------------------ */
/* Conversations                                                       */
/* ------------------------------------------------------------------ */

export async function getConversation(userId: string, id: string): Promise<AiConversation> {
  const conversation = await AiQueries.findConversation(userId, id);
  if (!conversation) throw fail('Chat not found', 404, 'E_AI_CONVERSATION_NOT_FOUND');
  return conversation;
}

export function listConversations(userId: string) {
  return AiQueries.listConversations(userId, CONVERSATION_LIST_LIMIT);
}

export async function showConversation(userId: string, id: string) {
  const conversation = await getConversation(userId, id);
  return { conversation, messages: await AiQueries.listMessages(conversation.id) };
}

export async function updateConversation(
  userId: string,
  id: string,
  input: { title?: string; autoApprove?: boolean }
) {
  const conversation = await getConversation(userId, id);
  conversation.merge(input);
  await conversation.save();
  return conversation;
}

export async function deleteConversation(userId: string, id: string): Promise<void> {
  await (await getConversation(userId, id)).delete();
}

/* ------------------------------------------------------------------ */
/* Starting a run                                                      */
/* ------------------------------------------------------------------ */

/** Send a message: in a new chat when `conversationId` is null. */
export async function startMessage(
  userId: string,
  conversationId: string | null,
  content: string,
  authorization: string
): Promise<Run> {
  const { connection, config } = await activeConnection(userId);
  const conversation = conversationId
    ? await getConversation(userId, conversationId)
    : await AiConversation.create({ userId, title: titleFrom(content), autoApprove: false });

  const prepare = async (): Promise<Run> => {
    const messages = await AiQueries.listMessages(conversation.id);
    if (historySize(messages) > MAX_HISTORY_CHARS) {
      throw fail('This chat is too long. Start a new one.', 422, 'E_AI_CHAT_TOO_LONG');
    }
    return async (emit, signal) => {
      await closeOpenCalls(messages, emit);
      const message = await AiMessage.create({
        conversationId: conversation.id,
        role: 'user',
        content: clean(content),
      });
      messages.push(message);
      emit({ type: 'message', message });
      await loop({ conversation, messages, connection, config, authorization, emit, signal });
    };
  };
  try {
    return await lockedRun(conversation, prepare);
  } catch (error) {
    // Refused before it started: don't leave an empty chat in the list.
    if (!conversationId) await conversation.delete();
    throw error;
  }
}

/** Answer the calls that wait for approval, then let the model continue. */
export async function startApprovals(
  userId: string,
  conversationId: string,
  decisions: Record<string, boolean>,
  authorization: string
): Promise<Run> {
  const { connection, config } = await activeConnection(userId);
  const conversation = await getConversation(userId, conversationId);

  return lockedRun(conversation, async () => {
    const messages = await AiQueries.listMessages(conversation.id);
    const last = messages.at(-1);
    const pending = last?.toolCalls?.filter((c) => c.status === 'pending') ?? [];
    if (!last || pending.length === 0) {
      throw fail('Nothing is waiting for approval', 409, 'E_AI_NOTHING_PENDING');
    }
    if (pending.some((c) => !Object.hasOwn(decisions, c.id))) {
      throw fail('Answer every waiting change', 422, 'E_AI_DECISION_MISSING');
    }
    return async (emit, signal) => {
      const run = { conversation, messages, connection, config, authorization, emit, signal };
      for (const call of pending) {
        if (decisions[call.id]) continue;
        finish(call, 'rejected', 'The user declined this change.');
        emit({ type: 'tool', messageId: last.id, call });
      }
      await saveCalls(last);
      await runCalls(
        run,
        last,
        pending.filter((c) => decisions[c.id])
      );
      await loop(run);
    };
  });
}

async function activeConnection(userId: string) {
  const connection = await AiQueries.findActiveConnection(userId);
  if (!connection) throw fail('Connect an AI provider first', 422, 'E_AI_NOT_CONNECTED');
  return { connection, config: configFor(connection) };
}

const activeRuns = new Map<string, number>();

/**
 * Take the chat's lock, let `prepare` do the checks that need it, and return the run.
 * The lock is refreshed while the run goes on and always released after it.
 */
async function lockedRun(conversation: AiConversation, prepare: () => Promise<Run>): Promise<Run> {
  const { userId } = conversation;
  const running = activeRuns.get(userId) ?? 0;
  if (running >= MAX_RUNS_PER_USER) {
    throw fail('Too many chats are running. Wait for one to finish.', 429, 'E_AI_TOO_MANY_RUNS');
  }
  activeRuns.set(userId, running + 1);
  let locked = false;

  const release = async () => {
    const left = (activeRuns.get(userId) ?? 1) - 1;
    if (left > 0) activeRuns.set(userId, left);
    else activeRuns.delete(userId);
    if (locked) await AiQueries.releaseLock(conversation.id);
  };

  let run: Run;
  try {
    locked = await AiQueries.acquireLock(conversation.id, LOCK_SECONDS);
    if (!locked) {
      throw fail('The assistant is still working in this chat', 409, 'E_AI_CHAT_BUSY');
    }
    run = await prepare();
  } catch (error) {
    await release();
    throw error;
  }

  return async (emit, signal) => {
    const refresh = setInterval(() => {
      AiQueries.extendLock(conversation.id, LOCK_SECONDS).catch(() => {});
    }, LOCK_REFRESH_MS);
    try {
      emit({ type: 'conversation', conversation });
      await run(emit, signal);
    } catch (error) {
      if (error instanceof ChatDeletedError) return emit({ type: 'end', reason: 'stopped' });
      logger.error({ err: error, conversationId: conversation.id }, 'AI run failed');
      emit({ type: 'error', message: 'Something went wrong. Try again.' });
    } finally {
      clearInterval(refresh);
      await release().catch((error) => logger.error({ err: error }, 'AI lock release failed'));
    }
  };
}

/* ------------------------------------------------------------------ */
/* The loop                                                            */
/* ------------------------------------------------------------------ */

/** The user deleted the chat while it was running: there is nothing left to save to. */
class ChatDeletedError extends Error {}

interface RunState {
  conversation: AiConversation;
  messages: AiMessage[];
  connection: AiConnection;
  config: ProviderConfig;
  authorization: string;
  emit: Emit;
  signal: AbortSignal;
}

async function loop(run: RunState): Promise<void> {
  const { connection, config, messages, emit, signal } = run;
  const provider = PROVIDERS[connection.provider];
  const print = fingerprint(connection);

  for (let step = 0; step < MAX_STEPS; step++) {
    if (signal.aborted) return emit({ type: 'end', reason: 'stopped' });

    let streamed = '';
    let turn;
    try {
      turn = await provider.adapter.run(config, {
        model: connection.model,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        history: toHistory(messages, print),
        signal,
        onText: (delta) => {
          streamed += delta;
          emit({ type: 'text', delta });
        },
      });
    } catch (error) {
      // Keep what the user already saw. Without the provider's own message, it is
      // replayed as plain text next time.
      if (streamed) await addAssistant(run, { content: streamed });
      if (signal.aborted) return emit({ type: 'end', reason: 'stopped' });
      logger.warn(
        { provider: provider.id, status: (error as { status?: number })?.status },
        'AI provider call failed'
      );
      const message = describeProviderError(error, provider, config.apiKey);
      return emit({ type: 'error', message });
    }

    const complete = turn.stop === 'done' || turn.stop === 'tools';
    // The user can turn automatic edits off while the assistant works.
    run.conversation.autoApprove = (await currentChat(run)).autoApprove;
    const message = await addAssistant(run, {
      content: turn.text,
      // A reply that was cut off can hold half a tool call: never run or replay it.
      toolCalls: turn.stop === 'tools' ? toToolCalls(run, turn.toolCalls) : null,
      providerData: complete ? turn.raw : null,
      fingerprint: complete ? print : null,
      inputTokens: turn.inputTokens,
      outputTokens: turn.outputTokens,
    });
    if (turn.stop !== 'tools') return emit({ type: 'end', reason: turn.stop });

    await runCalls(
      run,
      message,
      message.toolCalls!.filter((c) => c.status === 'running')
    );
    if (message.toolCalls!.some((c) => c.status === 'pending')) {
      await addTargets(run, message);
      return emit({ type: 'end', reason: 'approval' });
    }
  }
  emit({ type: 'end', reason: 'step_limit' });
}

/** Once one call has to wait, so do the changes after it: they may depend on it. */
function toToolCalls(run: RunState, requested: RequestedCall[]): ToolCall[] {
  let waiting = false;
  return requested.map((request) => {
    const call = toToolCall(run, request);
    if (waiting && call.status === 'running' && call.access !== 'read') call.status = 'pending';
    waiting ||= call.status === 'pending';
    return call;
  });
}

/** Decide what happens to a requested call: run it, ask first, or refuse it. */
function toToolCall(run: RunState, { id, name, input }: RequestedCall): ToolCall {
  const tool = findTool(name);
  if (!tool) {
    return { id, name, input: input ?? {}, status: 'error', result: `No tool named "${name}".` };
  }
  if (!input) {
    return { id, name, input: {}, status: 'error', result: 'The arguments were not valid JSON.' };
  }
  const access = accessOf(tool, input);
  const runsNow = access === 'read' || (access === 'write' && run.conversation.autoApprove);
  return {
    id,
    name,
    input,
    access,
    status: runsNow ? 'running' : 'pending',
    ...(tool.warning && { warning: tool.warning }),
  };
}

/**
 * Run approved calls and store each result. Reads go in parallel; as soon as one call
 * changes something, everything runs in order. `running` is saved before a change is
 * sent, so after a crash it is never sent a second time.
 */
async function runCalls(run: RunState, message: AiMessage, calls: ToolCall[]): Promise<void> {
  if (calls.length === 0) return;
  for (const call of calls) call.status = 'running';
  await saveCalls(message);

  const allReads = calls.every((c) => findTool(c.name)?.access === 'read');
  const size = allReads ? PARALLEL_READS : 1;
  for (let i = 0; i < calls.length; i += size) {
    await Promise.all(
      calls.slice(i, i + size).map(async (call) => {
        if (run.signal.aborted) {
          finish(call, 'rejected', 'The user stopped the assistant before this ran.');
        } else {
          // Changes made without asking: look up the name before it changes or is gone.
          if (!allReads && call.access !== 'read') {
            call.target ??= await describeTarget(call.name, call.input, {
              authorization: run.authorization,
            });
          }
          run.emit({ type: 'tool', messageId: message.id, call });
          const result = await executeTool(call.name, call.input, {
            authorization: run.authorization,
            // Never abandon a change halfway: its result would be unknown.
            signal: allReads ? run.signal : undefined,
          });
          finish(call, result.ok ? 'done' : 'error', result.content);
        }
        run.emit({ type: 'tool', messageId: message.id, call });
      })
    );
    await saveCalls(message);
  }
}

/** Tell the user what each waiting change is about, in names instead of ids. */
async function addTargets(run: RunState, message: AiMessage): Promise<void> {
  const context: ToolContext = { authorization: run.authorization };
  for (const call of message.toolCalls!.filter((c) => c.status === 'pending')) {
    call.target = await describeTarget(call.name, call.input, context);
    run.emit({ type: 'tool', messageId: message.id, call });
  }
  await saveCalls(message);
}

/**
 * Every tool call needs a result before the chat can go on. Left open are changes the
 * user ignored by writing something else, and calls cut off by a crash.
 */
async function closeOpenCalls(messages: AiMessage[], emit: Emit): Promise<void> {
  const last = messages.at(-1);
  const open = last?.toolCalls?.filter((c) => ['pending', 'running'].includes(c.status)) ?? [];
  if (!last || open.length === 0) return;
  for (const call of open) {
    if (call.status === 'pending') {
      finish(call, 'rejected', 'Not approved: the user wrote a new message instead.');
    } else {
      finish(call, 'error', 'Interrupted. It may or may not have run: check before repeating it.');
    }
    emit({ type: 'tool', messageId: last.id, call });
  }
  await saveCalls(last);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function finish(call: ToolCall, status: 'done' | 'error' | 'rejected', result: string): void {
  call.status = status;
  call.result = result;
}

/** Lucid doesn't notice changes inside the array, so hand it a new one. */
async function saveCalls(message: AiMessage): Promise<void> {
  message.toolCalls = [...message.toolCalls!];
  await message.save();
}

async function currentChat({ conversation }: RunState): Promise<AiConversation> {
  const chat = await AiQueries.findConversation(conversation.userId, conversation.id);
  if (!chat) throw new ChatDeletedError();
  return chat;
}

async function addAssistant(
  run: RunState,
  data: Partial<
    Pick<
      AiMessage,
      'content' | 'toolCalls' | 'providerData' | 'fingerprint' | 'inputTokens' | 'outputTokens'
    >
  >
): Promise<AiMessage> {
  const message = await AiMessage.create({
    conversationId: (await currentChat(run)).id,
    role: 'assistant',
    model: run.connection.model,
    ...data,
    content: clean(data.content ?? ''),
  });
  run.messages.push(message);
  run.emit({ type: 'message', message });
  return message;
}

/**
 * Identifies the exact setup a provider message was made with. Reasoning is only valid
 * for the same key, model, prompt and tools; after any change (also a deploy that edits
 * them) older turns are replayed as plain text and tool calls instead.
 */
function fingerprint(connection: AiConnection): string {
  return createHash('sha256')
    .update(
      JSON.stringify([connection.id, connection.apiKey, connection.model, SYSTEM_PROMPT, TOOLS])
    )
    .digest('hex');
}

function toHistory(messages: AiMessage[], print: string): HistoryItem[] {
  return messages.map((m) => {
    if (m.role === 'user') return { role: 'user', content: m.content };
    const raw = m.fingerprint === print ? m.providerData : null;
    const calls = m.toolCalls ?? [];
    return {
      role: 'assistant',
      content: m.content,
      // Each provider has its own rules for call ids: give rebuilt calls ids all accept.
      toolCalls: raw ? calls : calls.map((c, i) => ({ ...c, id: `call_${m.id}_${i}` })),
      raw,
    };
  });
}

function historySize(messages: AiMessage[]): number {
  let size = 0;
  for (const m of messages) {
    size += m.content.length + (m.toolCalls ? JSON.stringify(m.toolCalls).length : 0);
  }
  return size;
}

function titleFrom(content: string): string {
  const line = clean(content).replace(/\s+/g, ' ').trim();
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
}

/** Postgres text can't hold NUL. */
function clean(text: string): string {
  return text.replaceAll('\u0000', '');
}
