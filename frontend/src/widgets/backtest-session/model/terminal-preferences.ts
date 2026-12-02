export const TERMINAL_PREFERENCE_KEYS = {
  width: 'virex.terminal.panelWidth',
  layout: 'virex.terminal.layout',
} as const;

export type TerminalPreferenceKey = (typeof TERMINAL_PREFERENCE_KEYS)[keyof typeof TERMINAL_PREFERENCE_KEYS];
export type TerminalPreferences = Partial<Record<TerminalPreferenceKey, string>>;
