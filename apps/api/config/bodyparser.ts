import { defineConfig } from '@adonisjs/core/bodyparser';

const bodyParserConfig = defineConfig({
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],

  form: {
    convertEmptyStringsToNull: true,
    types: ['application/x-www-form-urlencoded'],
  },

  json: {
    convertEmptyStringsToNull: true,
    // Cap JSON bodies so a single request can't store/serve a huge mock payload
    // (the public mock endpoint re-emits responseBody and walks it for faker).
    limit: '1mb',
    types: [
      'application/json',
      'application/json-patch+json',
      'application/vnd.api+json',
      'application/csp-report',
    ],
  },

  multipart: {
    // Routes that take files use the `upload` middleware, after `auth`.
    autoProcess: false,
    convertEmptyStringsToNull: true,
    processManually: [],
    limit: '20mb',
    types: ['multipart/form-data'],
  },
});

export default bodyParserConfig;
