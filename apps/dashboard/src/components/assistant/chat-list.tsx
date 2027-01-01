'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '@/providers/ConfirmProvider';
import { useAiConversations, useDeleteAiConversation } from '@/query/ai';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatRelative } from '@/lib/format';
import { stopRun } from '@/lib/assistant-runs';
import { cn } from '@/lib/utils';

export function ChatList({
  chatId,
  onSelect,
}: {
  chatId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const confirm = useConfirm();
  const { data: chats, isLoading, error } = useAiConversations();
  const { mutate: remove } = useDeleteAiConversation();

  async function onDelete(id: string, title: string) {
    const ok = await confirm({
      title: 'Delete this chat?',
      description: `“${title}” will be deleted. What the assistant changed in MockFlow stays.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    stopRun(id);
    remove(id, { onSuccess: () => id === chatId && onSelect(null) });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <Button variant="outline" onClick={() => onSelect(null)}>
        <Plus /> New chat
      </Button>
      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : error ? (
        <p className="text-destructive px-1 text-xs">{error.message}</p>
      ) : chats?.length === 0 ? (
        <p className="text-muted-foreground px-1 text-xs">Your chats appear here.</p>
      ) : (
        <ul className="-mx-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1">
          {chats?.map((chat) => (
            <li key={chat.id} className="group relative">
              <button
                type="button"
                aria-current={chat.id === chatId}
                onClick={() => onSelect(chat.id)}
                className={cn(
                  'hover:bg-muted transition-colors focus-visible:ring-ring/50 w-full rounded-lg py-1.5 pr-8 pl-2 text-left outline-none focus-visible:ring-3',
                  chat.id === chatId && 'bg-primary/10 hover:bg-primary/15'
                )}
              >
                <span className="text-foreground block truncate text-sm">{chat.title}</span>
                <span className="text-muted-foreground block text-[11px]">
                  {formatRelative(chat.updatedAt)}
                </span>
              </button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Delete chat ${chat.title}`}
                onClick={() => onDelete(chat.id, chat.title)}
                className="absolute top-2 right-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
