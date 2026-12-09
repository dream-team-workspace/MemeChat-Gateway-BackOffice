import { useId, useState } from "react";

import type { AtaraxiaTranslation } from "@shared/admin-api";

import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { emptyTranslation, type LocalizedContent } from "../lib/ataraxia-localized-content";

const localePattern = /^[a-z]{2,8}(?:[-_][a-z0-9]{2,8})*$/i;

export function AtaraxiaTranslations({
  value,
  onChange,
}: {
  value: LocalizedContent;
  onChange: (value: LocalizedContent) => void;
}) {
  const id = useId();
  const [locale, setLocale] = useState(value.defaultLocale);
  const [newLocale, setNewLocale] = useState("");
  const locales = [...new Set([value.defaultLocale, ...Object.keys(value.translations)])];
  const active = value.translations[locale] ?? emptyTranslation;

  function changeTranslation(field: keyof AtaraxiaTranslation, text: string) {
    onChange({
      ...value,
      translations: { ...value.translations, [locale]: { ...active, [field]: text } },
    });
  }

  function addLocale() {
    const code = newLocale.trim();
    if (!localePattern.test(code)) return;
    if (!locales.includes(code)) {
      onChange({ ...value, translations: { ...value.translations, [code]: emptyTranslation } });
    }
    setLocale(code);
    setNewLocale("");
  }

  function removeLocale() {
    const translations = { ...value.translations };
    delete translations[locale];
    onChange({ ...value, translations });
    setLocale(value.defaultLocale);
  }

  return (
    <fieldset className="space-y-3 rounded-md border border-border p-3">
      <legend className="px-1 text-sm font-medium">Translations</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField htmlFor={id + "-default"} label="Default locale">
          <Select
            id={id + "-default"}
            value={value.defaultLocale}
            onChange={(event) => onChange({ ...value, defaultLocale: event.target.value })}
          >
            {locales.map((code) => <option key={code}>{code}</option>)}
          </Select>
        </FormField>
        <FormField htmlFor={id + "-locale"} label="Editing locale">
          <Select id={id + "-locale"} value={locale} onChange={(event) => setLocale(event.target.value)}>
            {locales.map((code) => <option key={code}>{code}</option>)}
          </Select>
        </FormField>
      </div>
      <FormField htmlFor={id + "-name"} label="Name">
        <Input id={id + "-name"} value={active.name} onChange={(event) => changeTranslation("name", event.target.value)} />
      </FormField>
      <FormField htmlFor={id + "-description"} label="Description">
        <Textarea
          id={id + "-description"}
          value={active.description}
          onChange={(event) => changeTranslation("description", event.target.value)}
        />
      </FormField>
      <div className="flex flex-wrap items-end gap-2">
        <FormField htmlFor={id + "-add"} label="New locale code">
          <Input
            id={id + "-add"}
            value={newLocale}
            placeholder="id or en-GB"
            onChange={(event) => setNewLocale(event.target.value)}
          />
        </FormField>
        <Button type="button" variant="outline" disabled={!localePattern.test(newLocale.trim())} onClick={addLocale}>
          Add locale
        </Button>
        {locale !== value.defaultLocale ? (
          <Button type="button" variant="ghost" onClick={removeLocale}>
            Remove {locale}
          </Button>
        ) : null}
      </div>
    </fieldset>
  );
}
