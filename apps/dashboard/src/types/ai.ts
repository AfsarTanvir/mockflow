export type AiProviderId = 'anthropic' | 'openai' | 'gemini' | 'openrouter';

export interface AiConnection {
  id: string;
  provider: AiProviderId;
  /** Last 4 characters of the key. The key itself never leaves the server. */
  keyHint: string;
  model: string;
  isActive: boolean;
}

export interface AiConnections {
  providers: { id: AiProviderId; label: string }[];
  connections: AiConnection[];
}

export interface AiConversation {
  id: string;
  title: string;
  /** Edits run without asking in this chat. Deletes always ask. */
  autoApprove: boolean;
  updatedAt: string;
}

export interface AiToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  status: 'pending' | 'running' | 'done' | 'error' | 'rejected';
  access?: 'read' | 'write' | 'destructive';
  /** What the call is about, in names ("GET /users"). */
  target?: string;
  /** What else the change does ("All projects of this team are deleted too"). */
  warning?: string;
  result?: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls: AiToolCall[] | null;
  model: string | null;
  createdAt: string;
}

export interface AiChat {
  conversation: AiConversation;
  messages: AiMessage[];
}

export type AiStopReason = 'done' | 'approval' | 'step_limit' | 'length' | 'refusal' | 'stopped';

export type AiEvent =
  | { type: 'conversation'; conversation: AiConversation }
  | { type: 'message'; message: AiMessage }
  | { type: 'text'; delta: string }
  | { type: 'tool'; messageId: string; call: AiToolCall }
  | { type: 'end'; reason: AiStopReason }
  | { type: 'error'; message: string };
