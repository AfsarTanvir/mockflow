import vine, { SimpleMessagesProvider } from '@vinejs/vine';
import { msg } from './messages.js';
import { BASE_PATH_RE } from '../services/base_path.js';
import { headersRecord } from './header_rules.js';

export const createProjectValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(100),
    basePath: vine.string().trim().startsWith('/').maxLength(255).regex(BASE_PATH_RE).optional(),
    isPublic: vine.boolean().optional(),
    settings: vine
      .object({
        cors: vine.boolean(),
        log_requests: vine.boolean(),
        global_headers: headersRecord().optional(),
      })
      .optional(),
  })
);

export const updateProjectValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(100).optional(),
    basePath: vine.string().trim().startsWith('/').maxLength(255).regex(BASE_PATH_RE).optional(),
    isPublic: vine.boolean().optional(),
    settings: vine
      .object({
        cors: vine.boolean(),
        log_requests: vine.boolean(),
        global_headers: headersRecord().optional(),
      })
      .optional(),
  })
);

const projectMessages = new SimpleMessagesProvider({
  'name.required': msg.required('Name'),
  'name.minLength': msg.minLength('Name', 2),
  'name.maxLength': msg.maxLength('Name', 100),
  'basePath.startsWith': msg.startsWith('Base path', '/'),
  'basePath.maxLength': msg.maxLength('Base path', 255),
  'basePath.regex': 'Base path may only contain letters, numbers, "-", "_", ".", "~" and "/"',
});

createProjectValidator.messagesProvider = projectMessages;
updateProjectValidator.messagesProvider = projectMessages;
