'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, CircleHelp, FolderOpen, GitBranch, Plus, Square } from 'lucide-react';
import { useAiConversation, useAssistantRun, useUpdateAiConversation } from '@/query/ai';
import { clearRun, startRun, stopRun, NEW_CHAT } from '@/lib/assistant-runs';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AssistantMark } from './assistant-mark';
import { Markdown } from './markdown';
import { ApprovalCard, ToolCallRow } from './tool-calls';
import type { AiMessage, AiStopReason } from '@/types/ai';

const SUGGESTIONS = [
  { icon: CircleHelp, text: 'What can you do?' },
  { icon: FolderOpen, text: 'List my projects and their endpoints' },
  {
    icon: Plus,
    text: 'Create a project for a book store with endpoints for books and authors',
  },
  { icon: GitBranch, text: 'How do I return an error for some requests only?' },
];

const END_NOTES: Partial<Record<AiStopReason, string>> = {
  step_limit: 'Paused after many steps. Write “continue” to go on.',
  length: 'The reply was too long and got cut off. Ask for it in smaller parts.',
  refusal: 'The AI declined to answer this.',
  stopped: 'Stopped.',
};

const MAX_LENGTH = 8000;

export function Chat({
  chatId,
  onCreated,
}: {
  chatId: string | null;
  onCreated: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const { data: chat, isLoading, error: loadError } = useAiConversation(chatId);
  const run = useAssistantRun(chatId);
  const { mutate: updateChat, isPending: updating } = useUpdateAiConversation();
  const [draft, setDraft] = useState('');
  // Until the chat is here there is nothing to add the new messages to.
  const ready = !chatId || !!chat;
  const input = useRef<HTMLTextAreaElement>(null);

  const messages = chat?.messages ?? [];
  const last = messages.at(-1);
  const pending = last?.toolCalls?.filter((c) => c.status === 'pending') ?? [];
  const scroller = useStickToBottom([messages, run]);

  async function send(content: string) {
    const text = content.trim();
    if (!text || run.running || !ready) return;
    setDraft('');
    const started = await startRun({ queryClient, chatId, body: { content: text }, onCreated });
    // Nothing was saved: give the text back instead of losing it.
    if (!started) setDraft((current) => current || text);
  }

  const empty = !chatId && !run.sending;
  const note = !run.running && run.end && END_NOTES[run.end];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6" aria-live="polite">
          {empty && (
            <div className="flex flex-col items-center py-8 text-center sm:py-16">
              <AssistantMark className="mb-5" />
              <h2 className="text-foreground text-2xl font-semibold tracking-tight">
                What should we do in MockFlow?
              </h2>
              <p className="text-muted-foreground mt-2 max-w-sm text-sm">
                Ask about a feature, or tell me what to create, change or test. I ask before I
                change anything.
              </p>
              <div className="stagger mt-8 grid w-full max-w-xl gap-3 text-left sm:grid-cols-2">
                {SUGGESTIONS.map(({ icon: Icon, text }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => send(text)}
                    data-lift
                    className="bg-card focus-visible:ring-ring/50 flex items-start gap-3 rounded-xl border p-3.5 text-left text-sm outline-none focus-visible:ring-3"
                  >
                    <Icon aria-hidden className="text-primary mt-0.5 size-4 shrink-0" />
                    {text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isLoading && (
            <div className="space-y-4">
              <Skeleton className="ml-auto h-10 w-1/2" />
              <Skeleton className="h-20 w-3/4" />
            </div>
          )}
          {loadError && <Alert variant="destructive">{loadError.message}</Alert>}

          {messages.map((message) => (
            <Message key={message.id} message={message} live={run.running && message === last} />
          ))}
          {run.sending && <UserBubble text={run.sending} />}
          {run.text && <Markdown>{run.text}</Markdown>}
          {run.running && !run.text && (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <span aria-hidden className="typing-dots">
                <span />
                <span />
                <span />
              </span>
              Working
            </p>
          )}

          {pending.length > 0 && !run.running && (
            <ApprovalCard
              key={last!.id}
              calls={pending}
              disabled={run.running}
              onDecide={(decisions) => startRun({ queryClient, chatId, body: { decisions } })}
            />
          )}
          {run.error && <Alert variant="destructive">{run.error}</Alert>}
          {note && <p className="text-muted-foreground text-xs">{note}</p>}
        </div>
      </div>

      <form
        className="px-4 pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <div className="mx-auto max-w-3xl">
          <div className="border-input bg-card focus-within:border-ring focus-within:ring-ring/50 flex items-end gap-2 rounded-2xl border p-2 shadow-sm transition-shadow focus-within:ring-3">
            <textarea
              ref={input}
              value={draft}
              rows={1}
              maxLength={MAX_LENGTH}
              aria-label="Message to the assistant"
              placeholder={
                pending.length > 0 ? 'Answer above, or write something else…' : 'Ask or tell…'
              }
              onChange={(e) => {
                setDraft(e.target.value);
                if (run.error) clearRun(chatId ?? NEW_CHAT);
              }}
              onKeyDown={(e) => {
                // isComposing: Enter also confirms a word in Bangla, Japanese… keyboards.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              className="placeholder:text-muted-foreground field-sizing-content max-h-40 min-h-7 flex-1 resize-none bg-transparent px-1.5 py-1 text-base outline-none md:text-sm dark:bg-transparent"
            />
            {run.running ? (
              <Button
                key="stop"
                type="button"
                size="icon"
                variant="outline"
                aria-label="Stop"
                onClick={() => stopRun(chatId ?? NEW_CHAT)}
              >
                <Square className="fill-current" />
              </Button>
            ) : (
              <Button
                key="send"
                type="submit"
                size="icon"
                aria-label="Send"
                disabled={!draft.trim() || !ready}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
          {chat && (
            <label className="text-muted-foreground mt-2 flex w-fit cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={chat.conversation.autoApprove}
                disabled={updating}
                onChange={(e) =>
                  updateChat({ id: chat.conversation.id, autoApprove: e.target.checked })
                }
                className="accent-primary"
              />
              Make edits without asking in this chat. Deletes and access changes always ask.
            </label>
          )}
        </div>
      </form>
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 flex justify-end duration-300">
      <p className="bg-primary text-primary-foreground max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm break-words whitespace-pre-wrap">
        {text}
      </p>
    </div>
  );
}

function Message({ message, live }: { message: AiMessage; live: boolean }) {
  if (message.role === 'user') return <UserBubble text={message.content} />;
  const calls = message.toolCalls?.filter((c) => c.status !== 'pending') ?? [];
  return (
    <div className="animate-in fade-in space-y-2 duration-300">
      {message.content && <Markdown>{message.content}</Markdown>}
      {calls.length > 0 && (
        <div>
          {calls.map((call) => (
            <ToolCallRow key={call.id} call={call} live={live} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Follow new content, unless the user scrolled up to read. Judged from where the view is
 * when content arrives: a scroll event can come too late and the view would jump back.
 */
function useStickToBottom(changes: unknown[]) {
  const ref = useRef<HTMLDivElement>(null);
  const lastHeight = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wasAtBottom = lastHeight.current - el.scrollTop - el.clientHeight < 80;
    lastHeight.current = el.scrollHeight;
    if (wasAtBottom) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, changes);
  return ref;
}
