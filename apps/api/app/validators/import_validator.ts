import vine from '@vinejs/vine';
import { MAX_IMPORT } from '#services/import_service';
import { headersRecord } from './header_rules.js';
import { endpointPath } from './path_rules.js';

const parsedEndpointSchema = vine.object({
  method: vine.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const),
  path: endpointPath(),
  statusCode: vine.number().withoutDecimals().min(100).max(599),
  responseBody: vine.any().nullable().optional(),
  responseHeaders: headersRecord().optional(),
  delayMs: vine.number().withoutDecimals().min(0).max(5000).optional(),
  delayMaxMs: vine.number().withoutDecimals().min(0).max(5000).nullable().optional(),
  isActive: vine.boolean().optional(),
});

export const applyImportValidator = vine.compile(
  vine.object({
    endpoints: vine.array(parsedEndpointSchema).maxLength(MAX_IMPORT).distinct(['method', 'path']),
    resolutions: vine.record(vine.enum(['skip', 'overwrite'] as const)).optional(),
  })
);
