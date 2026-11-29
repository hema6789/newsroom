import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

type Appearance = {
  theme: 'system' | 'light' | 'dark';
  fontSize: number;
  dataSaver: boolean;
  notifications: boolean;
};
const defaults: Appearance = { theme: 'system', fontSize: 18, dataSaver: false, notifications: true };
const key = 'reader-appearance-v1';
const Context = createContext<(Appearance & {
  dark: boolean; ready: boolean; saveError: boolean;
  setTheme: (value: Appearance['theme']) => void;
  setFontSize: (value: number) => void;
  setDataSaver: (value: boolean) => void;
  setNotifications: (value: boolean) => void;
}) | null>(null);

export function ReaderAppearanceProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [value, setValue] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const current = useRef(defaults);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(key).then((raw) => {
      if (!active || !raw) return;
      const stored = JSON.parse(raw);
      current.current = {
        theme: ['light', 'dark'].includes(stored?.theme) ? stored.theme : 'system',
        fontSize: [16, 18, 20].includes(stored?.fontSize) ? stored.fontSize : 18,
        notifications: stored?.notifications !== false, dataSaver: stored?.dataSaver === true,
      };
      setValue(current.current);
    }).catch(() => { if (active) setSaveError(true); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  function update(patch: Partial<Appearance>) {
    if (!ready) return;
    const next = { ...current.current, ...patch };
    current.current = next;
    setValue(next);
    writes.current = writes.current.then(() => AsyncStorage.setItem(key, JSON.stringify(next)))
      .then(() => setSaveError(false)).catch(() => setSaveError(true));
  }
  return <Context.Provider value={{
    ...value, ready, saveError, dark: value.theme === 'dark' || (value.theme === 'system' && system === 'dark'),
    setTheme: (theme) => update({ theme }), setFontSize: (fontSize) => { if ([16, 18, 20].includes(fontSize)) update({ fontSize }); },
    setNotifications: (notifications) => update({ notifications }), setDataSaver: (dataSaver) => update({ dataSaver }),
  }}>{children}</Context.Provider>;
}

export function useReaderAppearance() {
  const appearance = useContext(Context);
  if (!appearance) throw new Error('ReaderAppearanceProvider is required');
  return appearance;
}
