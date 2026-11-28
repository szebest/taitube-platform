import {
  type ActiveLocale,
  type LocaleStore,
  type LocaleStoreOptions,
  createLocaleStore,
  fallbackActiveLocale,
} from '../../index';

interface Catalogue {
  readonly hello: string;
}

const store = createLocaleStore<'en' | 'sv', Catalogue>({
  fallbackLocale: 'en',
  load: async () => ({ hello: 'hi' }),
});

expectTypeOf(store).toEqualTypeOf<LocaleStore<'en' | 'sv', Catalogue>>();
expectTypeOf(store.snapshot()).toEqualTypeOf<ActiveLocale<'en' | 'sv', Catalogue>>();
expectTypeOf(fallbackActiveLocale<'en', Catalogue>('en').locale).toEqualTypeOf<'en'>();

// @ts-expect-error a locale outside the set
expectTypeOf(store.activate('de')).toBeObject();

createLocaleStore<'en' | 'sv', Catalogue>({
  // @ts-expect-error the fallback is one of the locales
  fallbackLocale: 'de',
  load: async () => ({ hello: 'hi' }),
});

createLocaleStore<'en' | 'sv', Catalogue>({
  fallbackLocale: 'en',
  // @ts-expect-error the loader returns the catalogue type
  load: async () => ({ bye: 'x' }),
});

const options: LocaleStoreOptions<'en' | 'sv', Catalogue> = {
  fallbackLocale: 'en',
  load: async () => ({ hello: 'hi' }),
};
expectTypeOf(options.load).toEqualTypeOf<(locale: 'en' | 'sv') => Promise<Catalogue>>();
expectTypeOf(createLocaleStore(options)).toEqualTypeOf<LocaleStore<'en' | 'sv', Catalogue>>();

// @ts-expect-error a locale is a string
expectTypeOf<LocaleStoreOptions<1, Catalogue>>().toBeObject();
