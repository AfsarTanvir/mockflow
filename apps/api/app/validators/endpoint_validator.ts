import vine, { SimpleMessagesProvider } from '@vinejs/vine';
import { msg } from './messages.js';
import { headersRecord } from './header_rules.js';
import { endpointPath } from './path_rules.js';
import { cursorList } from './pagination_validator.js';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** GET /api/endpoints: one page, optionally only some of them. */
export const listMyEndpointsValidator = vine.compile(
  vine.object({
    ...cursorList(),
    search: vine.string().trim().maxLength(200).optional(),
    method: vine.enum(HTTP_METHODS).optional(),
  })
);

export const createEndpointValidator = vine.compile(
  vine.object({
    method: vine.enum(HTTP_METHODS),
    path: endpointPath(),
    statusCode: vine.number().withoutDecimals().min(100).max(599).optional(),
    responseBody: vine.any().optional(),
    responseHeaders: headersRecord().optional(),
    delayMs: vine.number().withoutDecimals().min(0).max(5000).optional(),
    delayMaxMs: vine.number().withoutDecimals().min(0).max(5000).nullable().optional(),
    isActive: vine.boolean().optional(),
  })
);

export const updateEndpointValidator = vine.compile(
  vine.object({
    method: vine.enum(HTTP_METHODS).optional(),
    path: endpointPath().optional(),
    statusCode: vine.number().withoutDecimals().min(100).max(599).optional(),
    responseBody: vine.any().optional(),
    responseHeaders: headersRecord().optional(),
    delayMs: vine.number().withoutDecimals().min(0).max(5000).optional(),
    delayMaxMs: vine.number().withoutDecimals().min(0).max(5000).nullable().optional(),
    isActive: vine.boolean().optional(),
  })
);

export function validateEndpointDelayRange(
  delayMs: number | null | undefined,
  delayMaxMs: number | null | undefined
): string | null {
  if (delayMs != null && delayMaxMs != null && delayMaxMs < delayMs) {
    return 'delayMaxMs must be greater than or equal to delayMs';
  }
  return null;
}

const endpointMessages = new SimpleMessagesProvider({
  'method.required': msg.required('Method'),
  'method.enum': msg.enum('Method', HTTP_METHODS),
  'path.required': msg.required('Path'),
  'path.startsWith': msg.startsWith('Path', '/'),
  'path.maxLength': msg.maxLength('Path', 500),
  'statusCode.min': msg.min('Status code', 100),
  'statusCode.max': msg.max('Status code', 599),
  'delayMs.min': msg.min('Delay', 0),
  'delayMs.max': msg.max('Delay', 5000),
});

createEndpointValidator.messagesProvider = endpointMessages;
updateEndpointValidator.messagesProvider = endpointMessages;
