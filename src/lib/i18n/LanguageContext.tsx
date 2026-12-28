import React, { createContext, useContext, useEffect, useState, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { Locale, Translations } from "./types";
import { en } from "./locales/en";
import { pt } from "./locales/pt";
import { es } from "./locales/es";

const dictionaries: Record<Locale, Translations> = {
  en,
  pt,
  es,
};

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
  t: (path: string, params?: Record<string, string | number>) => string;
  translations: Translations;
  isReady: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const STORAGE_KEY = "scoreboard_locale";

function getNestedValue(obj: any, path: string): string | undefined {
  if (!obj || !path) return undefined;
  const parts = path.split(".");
  let current = obj;
  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    current = current[part];
  }
  return typeof current === "string" ? current : undefined;
}

async function getStoredLocale(): Promise<string | null> {
  try {
    if (Platform.OS === "web" && typeof window !== "undefined" && window.localStorage) {
      const val = window.localStorage.getItem(STORAGE_KEY);
      if (val) return val;
    }
    return await AsyncStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

async function setStoredLocale(loc: string): Promise<void> {
  try {
    if (Platform.OS === "web" && typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, loc);
      if (typeof document !== "undefined" && document.documentElement) {
        document.documentElement.lang = loc;
      }
    }
    await AsyncStorage.setItem(STORAGE_KEY, loc);
  } catch (e) {
    console.warn("Failed to persist preferred language:", e);
  }
}

function getDeviceLocaleCode(): string {
  try {
    if (Platform.OS === "web") {
      return typeof navigator !== "undefined" && navigator.language
        ? navigator.language.toLowerCase()
        : "";
    }
    const { getLocales } = require("expo-localization");
    return getLocales()[0]?.languageCode?.toLowerCase() || "";
  } catch {
    if (typeof navigator !== "undefined" && navigator.language) {
      return navigator.language.toLowerCase();
    }
    return "";
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    async function loadSavedLocale() {
      try {
        const saved = await getStoredLocale();
        if (saved && (saved === "en" || saved === "pt" || saved === "es")) {
          setLocaleState(saved as Locale);
        } else {
          // Detect device locale
          const primaryLanguage = getDeviceLocaleCode();
          if (primaryLanguage.startsWith("pt")) {
            setLocaleState("pt");
          } else if (primaryLanguage.startsWith("es")) {
            setLocaleState("es");
          }
        }
      } catch (e) {
        console.warn("Failed to load preferred language:", e);
      } finally {
        setIsReady(true);
      }
    }

    loadSavedLocale();
  }, []);

  const setLocale = async (newLocale: Locale) => {
    setLocaleState(newLocale);
    await setStoredLocale(newLocale);
  };

  const currentDict = dictionaries[locale] || en;

  const t = useMemo(() => {
    return (path: string, params?: Record<string, string | number>): string => {
      let text = getNestedValue(currentDict, path);
      if (text === undefined) {
        // Fallback to English dictionary
        text = getNestedValue(en, path);
      }
      if (text === undefined) {
        return path;
      }
      if (params) {
        Object.entries(params).forEach(([key, val]) => {
          text = (text as string).replace(new RegExp(`\\{${key}\\}`, "g"), String(val));
        });
      }
      return text;
    };
  }, [currentDict]);

  return (
    <LanguageContext.Provider
      value={{
        locale,
        setLocale,
        t,
        translations: currentDict,
        isReady,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

const defaultT = (path: string, params?: Record<string, string | number>): string => {
  let text = getNestedValue(pt, path);
  if (text === undefined) {
    text = getNestedValue(en, path);
  }
  if (text === undefined) return path;
  if (params) {
    Object.entries(params).forEach(([key, val]) => {
      text = (text as string).replace(new RegExp(`\\{${key}\\}`, "g"), String(val));
    });
  }
  return text;
};

const defaultContextValue: LanguageContextType = {
  locale: "pt",
  setLocale: async () => {},
  t: defaultT,
  translations: pt,
  isReady: true,
};

export function useLanguage() {
  const context = useContext(LanguageContext);
  return context || defaultContextValue;
}
