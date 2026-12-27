import { createContext, useContext } from 'react';

export type Lang = 'zh' | 'en';
export type I18nContextType = {
  lang: Lang;
  t: (key: string) => string;
  toggleLang: () => void;
};

export const I18nContext = createContext<I18nContextType>({
  lang: 'zh',
  t: (key: string) => key,
  toggleLang: () => {},
});

export function useI18n() {
  return useContext(I18nContext);
}
