import vine from '@vinejs/vine';

/** `tz` is the viewer's IANA time zone, so a "day" in the chart is their day. */
export const overviewValidator = vine.compile(
  vine.object({
    tz: vine.string().trim().maxLength(64).optional(),
  })
);
