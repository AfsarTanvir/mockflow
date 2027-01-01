/**
 * Theme constants shared by the server layout (its inline no-flash script) and the
 * client ThemeProvider. Must stay a plain module: a value imported from a
 * 'use client' file is only a client reference on the server, not the value.
 */
export const THEME_STORAGE_KEY = 'mockflow-theme';

/** Like macOS "Auto": follow the OS appearance until the user picks a theme. */
export const DEFAULT_THEME = 'system';

/**
 * The CSS color-scheme per theme. `only` keeps browsers that darken light pages by themselves
 * (Chrome's auto dark mode) from undoing a choice for light.
 */
export const COLOR_SCHEME = { light: 'only light', dark: 'dark' } as const;
