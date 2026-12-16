// UI localization via i18next: Chinese for Chinese Obsidian locales, English for every other language.
// Obsidian requires a restart to change its language, so the language is detected once at load.
import i18next from "i18next";
import en from "./locales/en.json";
import zh from "./locales/zh.json";

export type Lang = "zh" | "en";

export const resources = {
  en: { translation: en },
  zh: { translation: zh },
} as const;

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: (typeof resources)["en"];
  }
}

/** Map an Obsidian locale code (e.g. "zh", "zh-TW", "en", "de") to a supported UI language. */
export function resolveLang(locale: string | null | undefined): Lang {
  return locale && /^zh\b/i.test(locale.trim()) ? "zh" : "en";
}

function detectLang(): Lang {
  try {
    // Obsidian stores the selected language in localStorage; it is unset when English is selected.
    const ls = typeof window !== "undefined" ? window.localStorage : undefined;
    return resolveLang(ls?.getItem("language"));
  } catch {
    return "en";
  }
}

// A private instance, so the plugin never touches a global i18next another bundle might use.
const i18n = i18next.createInstance();
void i18n.init({
  lng: detectLang(),
  fallbackLng: "en",
  supportedLngs: ["en", "zh"],
  resources,
  initAsync: false, // resources are bundled, so initialize synchronously before any UI text is read
  interpolation: { escapeValue: false }, // texts go through setText / textContent, never innerHTML
});

/** Translate a key (i18next `t`). Named `tr` because `t` is the usual local name for tasks in this codebase. */
export const tr: typeof i18n.t = i18n.t.bind(i18n);

export function lang(): Lang {
  return i18n.language === "zh" ? "zh" : "en";
}

/** Switch the UI language (used by tests; Obsidian itself restarts on a language change). */
export function setLang(l: Lang) {
  void i18n.changeLanguage(l);
}
