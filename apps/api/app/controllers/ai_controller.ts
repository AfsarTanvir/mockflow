import { PassThrough } from 'node:stream';
import type { HttpContext } from '@adonisjs/core/http';
import { respondError } from '#app/exceptions/respond_error';
import * as ChatService from '#services/ai/chat_service';
import * as ConnectionService from '#services/ai/connection_service';
import {
  approvalsValidator,
  saveConnectionValidator,
  sendMessageValidator,
  updateConnectionValidator,
  updateConversationValidator,
} from '#validators/ai_validator';

/** Comment lines that keep proxies from closing a quiet stream while the model thinks. */
const KEEP_ALIVE_MS = 15_000;

export default class AiController {
  /** GET /api/ai/connections — supported providers and the user's own connections. */
  async connections({ auth, response }: HttpContext) {
    return response.ok(await ConnectionService.list(auth.user!.id));
  }

  /** POST /api/ai/connections — check a key with its provider, then store it encrypted. */
  async saveConnection({ auth, request, response }: HttpContext) {
    const data = await request.validateUsing(saveConnectionValidator);
    try {
      return response.ok(await ConnectionService.save(auth.user!.id, data));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** PATCH /api/ai/connections/:id — change the model, or make it the active one. */
  async updateConnection({ auth, params, request, response }: HttpContext) {
    const data = await request.validateUsing(updateConnectionValidator);
    try {
      return response.ok(await ConnectionService.update(auth.user!.id, params.id, data));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** DELETE /api/ai/connections/:id — forget the key. */
  async deleteConnection({ auth, params, response }: HttpContext) {
    try {
      await ConnectionService.remove(auth.user!.id, params.id);
      return response.ok({ message: 'Provider disconnected' });
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** GET /api/ai/connections/:id/models — model ids the key can use. */
  async models({ auth, params, response }: HttpContext) {
    try {
      return response.ok(await ConnectionService.models(auth.user!.id, params.id));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** GET /api/ai/conversations — the user's latest chats. */
  async conversations({ auth, response }: HttpContext) {
    return response.ok(await ChatService.listConversations(auth.user!.id));
  }

  /** GET /api/ai/conversations/:id — a chat with its messages. */
  async showConversation({ auth, params, response }: HttpContext) {
    try {
      return response.ok(await ChatService.showConversation(auth.user!.id, params.id));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** PATCH /api/ai/conversations/:id — rename, or switch auto-approve. */
  async updateConversation({ auth, params, request, response }: HttpContext) {
    const data = await request.validateUsing(updateConversationValidator);
    try {
      return response.ok(await ChatService.updateConversation(auth.user!.id, params.id, data));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** DELETE /api/ai/conversations/:id */
  async deleteConversation({ auth, params, response }: HttpContext) {
    try {
      await ChatService.deleteConversation(auth.user!.id, params.id);
      return response.ok({ message: 'Chat deleted' });
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** POST /api/ai/conversations — first message of a new chat (event stream). */
  async startConversation(ctx: HttpContext) {
    const { content } = await ctx.request.validateUsing(sendMessageValidator);
    return this.stream(ctx, (auth) =>
      ChatService.startMessage(ctx.auth.user!.id, null, content, auth)
    );
  }

  /** POST /api/ai/conversations/:id/messages (event stream). */
  async sendMessage(ctx: HttpContext) {
    const { content } = await ctx.request.validateUsing(sendMessageValidator);
    return this.stream(ctx, (auth) =>
      ChatService.startMessage(ctx.auth.user!.id, ctx.params.id, content, auth)
    );
  }

  /** POST /api/ai/conversations/:id/approvals — answer waiting changes (event stream). */
  async approve(ctx: HttpContext) {
    const { decisions } = await ctx.request.validateUsing(approvalsValidator);
    return this.stream(ctx, (auth) =>
      ChatService.startApprovals(ctx.auth.user!.id, ctx.params.id, decisions, auth)
    );
  }

  /**
   * Problems found before the run starts are normal JSON errors. After that, everything
   * is an event. Closing the connection (Stop, closed tab) stops the run.
   */
  private async stream(
    { request, response }: HttpContext,
    start: (authorization: string) => Promise<ChatService.Run>
  ) {
    // Listen before the work starts, or a quick Stop is missed.
    const abort = new AbortController();
    response.response.on('close', () => abort.abort());
    if (request.request.socket.destroyed) abort.abort();

    let run: ChatService.Run;
    try {
      run = await start(request.header('authorization')!);
    } catch (error) {
      return respondError(error, response);
    }

    const body = new PassThrough();
    const write = (text: string) => {
      if (body.writable) body.write(text);
    };
    const keepAlive = setInterval(() => write(': keep-alive\n\n'), KEEP_ALIVE_MS);

    response.header('Content-Type', 'text/event-stream');
    response.header('Cache-Control', 'no-cache, no-transform');
    response.header('X-Accel-Buffering', 'no');
    response.stream(body);

    void run((event) => write(`data: ${JSON.stringify(event)}\n\n`), abort.signal).finally(() => {
      clearInterval(keepAlive);
      body.end();
    });
  }
}
