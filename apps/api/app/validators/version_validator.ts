import vine from '@vinejs/vine';

export const createVersionValidator = vine.compile(
  vine.object({ message: vine.string().trim().maxLength(500).nullable().optional() })
);
