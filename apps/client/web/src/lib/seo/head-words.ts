import { createTranslator, type Translator } from '@kit/i18n';
import { createIntl, createIntlCache } from '@kit/intl';
import type { ActiveLocale } from '@kit/intl-react';
import { en, type SupportedLocale } from '@vp/shared-messages';

export type HeadWords = Readonly<{ locale: SupportedLocale; tOr: Translator['tOr'] }>;

/** A route's `head` runs outside React, so it cannot `useT`: its copy comes from the active locale here. */
export function headWords({ locale, catalogues }: ActiveLocale): HeadWords {
  const intl = createIntl({ locale, timeZone: 'UTC', cache: createIntlCache() });
  return { locale, tOr: createTranslator({ intl, catalogues: { ...catalogues, en } }).tOr };
}
