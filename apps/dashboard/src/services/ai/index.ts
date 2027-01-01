import httpClient, { getTokenFromCookie } from '@/http-client';
import type {
  AiChat,
  AiConnection,
  AiConnections,
  AiConversation,
  AiEvent,
  AiProviderId,
} from '@/types/ai';

export async function getAiConnections(): Promise<AiConnections> {
  const { data } = await httpClient.get<AiConnections>('/api/ai/connections');
  return data;
}

export async function saveAiConnection(body: { provider: AiProviderId; apiKey: string }) {
  const { data } = await httpClient.post<{ connection: AiConnection; models: string[] }>(
    '/api/ai/connections',
    body
  );
  return data;
}

export async function updateAiConnection(
  id: string,
  body: { model?: string; isActive?: true }
): Promise<AiConnection> {
  const { data } = await httpClient.patch<AiConnection>(`/api/ai/connections/${id}`, body);
  return data;
}

export async function deleteAiConnection(id: string): Promise<void> {
  await httpClient.delete(`/api/ai/connections/${id}`);
}

export async function getAiModels(id: string): Promise<string[]> {
  const { data } = await httpClient.get<string[]>(`/api/ai/connections/${id}/models`);
  return data;
}

export async function getAiConversations(): Promise<AiConversation[]> {
  const { data } = await httpClient.get<AiConversation[]>('/api/ai/conversations');
  return data;
}

export async function getAiConversation(id: string): Promise<AiChat> {
  const { data } = await httpClient.get<AiChat>(`/api/ai/conversations/${id}`);
  return data;
}

export async function updateAiConversation(
  id: string,
  body: { title?: string; autoApprove?: boolean }
): Promise<AiConversation> {
  const { data } = await httpClient.patch<AiConversation>(`/api/ai/conversations/${id}`, body);
  return data;
}

export async function deleteAiConversation(id: string): Promise<void> {
  await httpClient.delete(`/api/ai/conversations/${id}`);
}

/**
 * POST to a route that answers with server-sent events and hand over each event.
 * (axios can't stream in the browser, and EventSource can't POST.) Throws with the
 * server's message when the run never started.
 */
export async function streamAi(
  path: string,
  body: unknown,
  onEvent: (event: AiEvent) => void,
  signal: AbortSignal
): Promise<void> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/ai/conversations${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getTokenFromCookie() ?? ''}`,
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message ?? error?.errors?.[0]?.message ?? 'Something went wrong');
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value;
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      if (part.startsWith('data: ')) onEvent(JSON.parse(part.slice(6)) as AiEvent);
    }
  }
}
