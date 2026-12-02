/**
 * Биржевой терминал — /terminal
 *
 * Файл роута — только объявление адреса. Сама страница живёт в слое `views`
 * (`src/views`, не `src/pages`: `src/pages` — служебный каталог Pages Router,
 * и Next пытался бы собрать каждый файл оттуда как отдельный роут).
 */
import { cookies } from 'next/headers';
import './terminal.css';
import { TerminalPage } from '@/views/terminal/Page';
import { TERMINAL_PREFERENCE_KEYS, TerminalPreferencesProvider, type TerminalPreferences } from '@/widgets/backtest-session';

export default async function Page() {
  const store = await cookies();
  const initial: TerminalPreferences = {};
  for (const key of Object.values(TERMINAL_PREFERENCE_KEYS)) {
    const value = store.get(key)?.value;
    if (value != null) initial[key] = value;
  }

  return (
    <TerminalPreferencesProvider initial={initial}>
      <div className="contents" data-terminal-route>
        <TerminalPage />
      </div>
    </TerminalPreferencesProvider>
  );
}
