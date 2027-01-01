import type { QueryClient } from '@tanstack/react-query';
import { settleDeletes } from '@/lib/pending-deletes';
import { streamAi } from '@/services/ai';
import { QueryKey } from '@/types/query-key.enum';
import type { AiChat, AiConversation, AiEvent, AiMessage, AiStopReason } from '@/types/ai';

/**
 * Runs of the assistant that are going on right now. They live outside React so that
 * opening another page doesn't stop the assistant halfway; finished messages go into the
 * query cache, and only what isn't saved yet (the text being typed) is kept here.
 */
export interface AssistantRun {
  running: boolean;
  /** The user's message until the server has saved it. */
  sending: string | null;
  /** The reply so far. */
  text: string;
  error: string | null;
  end: AiStopReason | null;
}

/** Key for a chat that has no id yet. */
export const NEW_CHAT = 'new';

const IDLE: AssistantRun = { running: false, sending: null, text: '', error: null, end: null };
const runs = new Map<string, AssistantRun>();
const aborts = new Map<string, AbortController>();
const listeners = new Set<() => void>();

export function subscribeRuns(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getRun = (chatId: string): AssistantRun => runs.get(chatId) ?? IDLE;
export const getIdleRun = (): AssistantRun => IDLE;

function patch(chatId: string, change: Partial<AssistantRun>) {
  runs.set(chatId, { ...getRun(chatId), ...change });
  listeners.forEach((listener) => listener());
}

export function stopRun(chatId: string) {
  aborts.get(chatId)?.abort();
}

export function stopAllRuns() {
  aborts.forEach((abort) => abort.abort());
}

export function clearRun(chatId: string) {
  if (getRun(chatId).running) return;
  runs.delete(chatId);
  listeners.forEach((listener) => listener());
}

interface StartOptions {
  queryClient: QueryClient;
  chatId: string | null;
  body: { content: string } | { decisions: Record<string, boolean> };
  /** A new chat got its id. */
  onCreated?: (chatId: string) => void;
}

/** Start a run. Resolves to false when it never started, so the text can be kept. */
export async function startRun(options: StartOptions): Promise<boolean> {
  const { queryClient, body, onCreated } = options;
  let chatId = options.chatId ?? NEW_CHAT;
  if (getRun(chatId).running) return false;

  const abort = new AbortController();
  aborts.set(chatId, abort);
  const sending = 'content' in body ? body.content : null;
  patch(chatId, { ...IDLE, running: true, sending });

  let started = false;
  const chatKey = () => [QueryKey.AI_CONVERSATION, chatId];
  const updateMessages = (update: (messages: AiMessage[]) => AiMessage[]) =>
    queryClient.setQueryData<AiChat>(
      chatKey(),
      (chat) => chat && { ...chat, messages: update(chat.messages) }
    );

  const onConversation = (conversation: AiConversation) => {
    started = true;
    if (chatId === NEW_CHAT) {
      const run = getRun(NEW_CHAT);
      runs.delete(NEW_CHAT);
      aborts.delete(NEW_CHAT);
      chatId = conversation.id;
      aborts.set(chatId, abort);
      queryClient.setQueryData<AiChat>(chatKey(), { conversation, messages: [] });
      patch(chatId, run);
      onCreated?.(chatId);
    }
    queryClient.setQueryData<AiConversation[]>(
      [QueryKey.AI_CONVERSATIONS],
      (list) => list && [conversation, ...list.filter((c) => c.id !== conversation.id)]
    );
  };

  const onEvent = (event: AiEvent) => {
    switch (event.type) {
      case 'conversation':
        return onConversation(event.conversation);
      case 'text':
        return patch(chatId, { text: getRun(chatId).text + event.delta });
      case 'message':
        updateMessages((messages) => [...messages, event.message]);
        return patch(chatId, event.message.role === 'user' ? { sending: null } : { text: '' });
      case 'tool':
        updateMessages((messages) =>
          messages.map((m) =>
            m.id === event.messageId
              ? {
                  ...m,
                  toolCalls:
                    m.toolCalls?.map((c) => (c.id === event.call.id ? event.call : c)) ?? null,
                }
              : m
          )
        );
        if (event.call.status === 'done' && event.call.access !== 'read') {
          refreshPages(queryClient);
        }
        return;
      case 'end':
        return patch(chatId, { end: event.reason });
      case 'error':
        return patch(chatId, { error: event.message });
    }
  };

  try {
    await settleDeletes();
    await streamAi(
      options.chatId ? `/${options.chatId}/${'content' in body ? 'messages' : 'approvals'}` : '',
      body,
      onEvent,
      abort.signal
    );
    const { end, error } = getRun(chatId);
    if (!end && !error) patch(chatId, { error: 'The connection was lost. Try again.' });
  } catch (error) {
    if (abort.signal.aborted) patch(chatId, { end: 'stopped' });
    else patch(chatId, { error: error instanceof Error ? error.message : 'Something went wrong' });
  } finally {
    aborts.delete(chatId);
    if (abort.signal.aborted || getRun(chatId).error) {
      await takeServerVersion(queryClient, chatKey(), started);
      // A change can have gone through without its event reaching us.
      if (started) refreshPages(queryClient);
    }
    patch(chatId, { running: false, sending: null, text: '' });
  }
  return started;
}

/**
 * The server saves what was written so far, and finishes a change it has already sent
 * (at most 20 seconds). The chat is busy until then, so wait for it.
 */
async function takeServerVersion(queryClient: QueryClient, queryKey: string[], started: boolean) {
  for (let i = 0; i < 25; i++) {
    await new Promise((resolve) => setTimeout(resolve, i === 0 ? 400 : 1000));
    await queryClient.refetchQueries({ queryKey });
    const calls = queryClient.getQueryData<AiChat>(queryKey)?.messages.at(-1)?.toolCalls;
    // Not started: another tab may be running this chat, and that is not ours to follow.
    if (!started || !calls?.some((call) => call.status === 'running')) return;
  }
}

/**
 * The assistant changed something: pages must not show what they loaded before. Queries
 * on screen refetch; the rest are dropped, because pages don't refetch on mount.
 */
function refreshPages(queryClient: QueryClient) {
  const predicate = ({ queryKey }: { queryKey: readonly unknown[] }) =>
    !String(queryKey[0]).startsWith('AI_');
  queryClient.removeQueries({ predicate, type: 'inactive' });
  void queryClient.invalidateQueries({ predicate, type: 'active' });
}
