'use client';

import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { MessagesSquare, Settings2, Sparkles } from 'lucide-react';
import { useAiConnections, useUpdateAiConnection } from '@/query/ai';
import { Chat } from '@/components/assistant/chat';
import { ChatList } from '@/components/assistant/chat-list';
import { ProviderSettings, selectClass } from '@/components/assistant/provider-settings';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export default function AssistantClient() {
  const pathname = usePathname();
  const chatId = useSearchParams().get('chat');
  const { data, isLoading, error } = useAiConnections();
  const { mutate: update, isPending } = useUpdateAiConnection();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  function selectChat(id: string | null) {
    window.history.pushState(null, '', id ? `${pathname}?chat=${id}` : pathname);
    setListOpen(false);
  }
  // A new chat got its id. Not when the user has already gone to another chat or page.
  function onCreated(id: string) {
    if (window.location.pathname !== pathname || window.location.search) return;
    window.history.replaceState(null, '', `${pathname}?chat=${id}`);
  }

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-md space-y-3 px-4 py-10">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </main>
    );
  }
  if (error || !data) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-10">
        <Alert variant="destructive">{error?.message ?? 'Could not load the assistant'}</Alert>
      </main>
    );
  }

  if (data.connections.length === 0) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
        <div className="mb-5 text-center">
          <div className="bg-primary/10 text-primary mx-auto mb-3 flex size-10 items-center justify-center rounded-full">
            <Sparkles className="size-5" />
          </div>
          <h1 className="text-foreground text-lg font-semibold">AI assistant</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Ask about MockFlow, or have it build and change your mocks. Connect your own AI account
            to start.
          </p>
        </div>
        <Card className="p-5">
          <ProviderSettings data={data} />
        </Card>
      </main>
    );
  }

  const active = data.connections.find((c) => c.isActive);
  const label = (id: string) => data.providers.find((p) => p.id === id)?.label ?? id;

  return (
    <main className="flex h-[calc(100dvh-var(--app-header-h))] min-h-0 min-w-0">
      <aside className="bg-background hidden w-64 shrink-0 flex-col border-r lg:flex">
        <ChatList chatId={chatId} onSelect={selectChat} />
      </aside>
      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent side="left" className="gap-0">
          <SheetTitle className="px-4 pt-4 text-sm font-semibold">Chats</SheetTitle>
          <ChatList chatId={chatId} onSelect={selectChat} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="bg-background flex items-center gap-2 border-b px-4 py-2">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Chats"
            onClick={() => setListOpen(true)}
          >
            <MessagesSquare />
          </Button>
          <h1 className="text-foreground hidden text-sm font-semibold sm:block">AI assistant</h1>
          <select
            aria-label="AI in use"
            className={cn(selectClass, 'ml-auto max-w-64 truncate')}
            value={active?.id ?? ''}
            disabled={isPending}
            onChange={(e) => update({ id: e.target.value, isActive: true })}
          >
            {data.connections.map((c) => (
              <option key={c.id} value={c.id}>
                {label(c.provider)} · {c.model}
              </option>
            ))}
          </select>
          <Button
            variant="ghost"
            size="icon"
            aria-label="AI settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 />
          </Button>
        </div>
        <Chat key={chatId ?? 'new'} chatId={chatId} onCreated={onCreated} />
      </div>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>AI settings</DialogTitle>
            <DialogDescription>Your own keys. Nobody else can use them.</DialogDescription>
          </DialogHeader>
          <ProviderSettings data={data} />
        </DialogContent>
      </Dialog>
    </main>
  );
}
