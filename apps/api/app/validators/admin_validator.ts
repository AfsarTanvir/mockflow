import vine from '@vinejs/vine';
import { CACHE_SCOPES, CACHE_SECTIONS } from '#services/cache_keys';
import { cursorList } from '#validators/pagination_validator';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** Fresh base list/pagination params (factory avoids sharing schema nodes). */
const baseList = () => ({
  page: vine.number().withoutDecimals().min(1).optional(),
  perPage: vine.number().withoutDecimals().min(1).max(100).optional(),
  search: vine.string().trim().maxLength(120).optional(),
  sort: vine.string().trim().maxLength(40).optional(),
  dir: vine.enum(['asc', 'desc'] as const).optional(),
});

export const adminListValidator = vine.compile(vine.object(baseList()));

/** Always newest first, so no `sort`. */
export const adminImpersonationListValidator = vine.compile(
  vine.object({
    page: baseList().page,
    perPage: baseList().perPage,
    search: baseList().search,
  })
);

export const adminProfileListValidator = vine.compile(
  vine.object({
    ...baseList(),
    companyId: vine.string().uuid().optional(),
    status: vine.enum(['active', 'suspended', 'inactive'] as const).optional(),
    role: vine.enum(['owner', 'admin', 'member', 'viewer'] as const).optional(),
  })
);

export const adminEndpointListValidator = vine.compile(
  vine.object({
    ...baseList(),
    projectId: vine.string().uuid().optional(),
    method: vine.enum(HTTP_METHODS).optional(),
  })
);

/**
 * Logs are keyset-paginated, so no `page`/`perPage` — and no `search`/`sort`
 * either: the feed is always newest-first (a different sort key would need its
 * own composite index to stay a keyset).
 */
export const adminRequestLogListValidator = vine.compile(
  vine.object({
    ...cursorList(),
    projectId: vine.string().uuid().optional(),
    method: vine.enum(HTTP_METHODS).optional(),
    statusCode: vine.number().withoutDecimals().min(100).max(599).optional(),
  })
);

export const adminChangeRoleValidator = vine.compile(
  vine.object({ role: vine.enum(['admin', 'member', 'viewer'] as const) })
);

/* ----------------------------------------------------------------- */
/* Cache console                                                     */
/* ----------------------------------------------------------------- */

export const cacheKeyListValidator = vine.compile(
  vine.object({
    section: vine.enum(CACHE_SECTIONS).optional(),
    search: vine.string().trim().maxLength(200).optional(),
    page: vine.number().withoutDecimals().min(1).optional(),
    perPage: vine.number().withoutDecimals().min(1).max(100).optional(),
  })
);

export const cacheScopeValidator = vine.compile(
  vine.object({
    scope: vine.enum(CACHE_SCOPES),
    id: vine.string().trim().uuid(),
  })
);

export const cacheKeyValidator = vine.compile(
  vine.object({ key: vine.string().trim().minLength(1).maxLength(512) })
);
