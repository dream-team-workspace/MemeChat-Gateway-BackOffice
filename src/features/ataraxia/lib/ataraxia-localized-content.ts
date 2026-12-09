import type { AtaraxiaTranslation } from "@shared/admin-api";

export type LocalizedContent = {
  defaultLocale: string;
  translations: Record<string, AtaraxiaTranslation>;
};

export const emptyTranslation: AtaraxiaTranslation = { name: "", description: "" };

export const emptyLocalizedContent: LocalizedContent = {
  defaultLocale: "en",
  translations: { en: emptyTranslation },
};
