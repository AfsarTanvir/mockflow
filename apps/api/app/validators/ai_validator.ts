import vine, { SimpleMessagesProvider } from '@vinejs/vine';
import { PROVIDER_IDS } from '#services/ai/providers';
import { msg } from './messages.js';

/** Printable ASCII without spaces: anything else can't be sent in an HTTP header. */
const API_KEY_RE = /^[\x21-\x7e]+$/;

export const saveConnectionValidator = vine.compile(
  vine.object({
    provider: vine.enum(PROVIDER_IDS),
    apiKey: vine.string().trim().minLength(8).maxLength(500).regex(API_KEY_RE),
  })
);

export const updateConnectionValidator = vine.compile(
  vine.object({
    model: vine.string().trim().minLength(1).maxLength(200).optional(),
    isActive: vine.literal(true).optional(),
  })
);

export const sendMessageValidator = vine.compile(
  vine.object({
    content: vine.string().trim().minLength(1).maxLength(8000),
  })
);

export const approvalsValidator = vine.compile(
  vine.object({
    /** Tool call id → approved? Every waiting call needs an answer. */
    decisions: vine.record(vine.boolean()),
  })
);

export const updateConversationValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(1).maxLength(120).optional(),
    autoApprove: vine.boolean().optional(),
  })
);

saveConnectionValidator.messagesProvider = new SimpleMessagesProvider({
  'apiKey.required': msg.required('API key'),
  'apiKey.minLength': 'That does not look like an API key',
  'apiKey.regex': 'The API key contains characters that API keys do not have',
});
sendMessageValidator.messagesProvider = new SimpleMessagesProvider({
  'content.required': msg.required('Message'),
  'content.maxLength': msg.maxLength('Message', 8000),
});
