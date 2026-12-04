import type { ITheme } from '@xterm/xterm';

const style = getComputedStyle(document.documentElement);
const cssVar = (token: string) => style.getPropertyValue(token) || undefined;

export function getTerminalTheme(overrides?: ITheme): ITheme {
  return {
    cursor: cssVar('--kiwi-elements-terminal-cursorColor'),
    cursorAccent: cssVar('--kiwi-elements-terminal-cursorColorAccent'),
    foreground: cssVar('--kiwi-elements-terminal-textColor'),
    background: cssVar('--kiwi-elements-terminal-backgroundColor'),
    selectionBackground: cssVar('--kiwi-elements-terminal-selection-backgroundColor'),
    selectionForeground: cssVar('--kiwi-elements-terminal-selection-textColor'),
    selectionInactiveBackground: cssVar('--kiwi-elements-terminal-selection-backgroundColorInactive'),

    // ansi escape code colors
    black: cssVar('--kiwi-elements-terminal-color-black'),
    red: cssVar('--kiwi-elements-terminal-color-red'),
    green: cssVar('--kiwi-elements-terminal-color-green'),
    yellow: cssVar('--kiwi-elements-terminal-color-yellow'),
    blue: cssVar('--kiwi-elements-terminal-color-blue'),
    magenta: cssVar('--kiwi-elements-terminal-color-magenta'),
    cyan: cssVar('--kiwi-elements-terminal-color-cyan'),
    white: cssVar('--kiwi-elements-terminal-color-white'),
    brightBlack: cssVar('--kiwi-elements-terminal-color-brightBlack'),
    brightRed: cssVar('--kiwi-elements-terminal-color-brightRed'),
    brightGreen: cssVar('--kiwi-elements-terminal-color-brightGreen'),
    brightYellow: cssVar('--kiwi-elements-terminal-color-brightYellow'),
    brightBlue: cssVar('--kiwi-elements-terminal-color-brightBlue'),
    brightMagenta: cssVar('--kiwi-elements-terminal-color-brightMagenta'),
    brightCyan: cssVar('--kiwi-elements-terminal-color-brightCyan'),
    brightWhite: cssVar('--kiwi-elements-terminal-color-brightWhite'),

    ...overrides,
  };
}
