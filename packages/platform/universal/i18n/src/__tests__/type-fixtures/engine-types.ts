import type { MissingProvider, Registry } from '@kit/di';
import type { IntlBinding } from '@kit/intl';
import type { Result } from '@kit/result';
import type {
  ArgsFor,
  ArgsOf,
  CatalogueSet,
  CheckConfig,
  ConfigFor,
  Engine,
  EngineOf,
  EntryOf,
  Fails,
  I18n,
  IsCamelCase,
  Message,
  MessageFailure,
  MessageKind,
  MessageKey,
  NeedsConfig,
  ParseTemplate,
  PresetsFor,
  Translation,
  Translator,
  UnknownKind,
  UnknownParam,
  UnknownPreset,
  ValidTemplate,
} from '../../index';
import type { builtInKinds } from '../../index';
import { engine, i18n, type params, type presets, type source } from '../fixtures';

type Types = EngineOf<typeof builtInKinds, typeof presets, typeof params>;
type Source = typeof source;

expectTypeOf<ParseTemplate<'Hi {name}, {count:number}'>>().toEqualTypeOf<
  [
    { readonly name: 'name'; readonly kind: undefined },
    { readonly name: 'count'; readonly kind: 'number' },
  ]
>();
expectTypeOf<ParseTemplate<'No placeholders'>>().toEqualTypeOf<[]>();

expectTypeOf<IsCamelCase<'userName'>>().toEqualTypeOf<true>();
expectTypeOf<IsCamelCase<'user_name'>>().toEqualTypeOf<false>();
expectTypeOf<IsCamelCase<'Name'>>().toEqualTypeOf<false>();
expectTypeOf<IsCamelCase<'count2'>>().toEqualTypeOf<false>();

type Plural = ParseTemplate<'{count:plural}'>;
type Bare = ParseTemplate<'Hi {name}'>;

expectTypeOf<ValidTemplate<'{count:plural}', Plural, Types>>().toEqualTypeOf<'{count:plural}'>();
expectTypeOf<
  ValidTemplate<'{cnt}', ParseTemplate<'{cnt}'>, Types>
>().toEqualTypeOf<"UnknownParam<'cnt'>">();
expectTypeOf<
  ValidTemplate<'{price:money}', ParseTemplate<'{price:money}'>, Types>
>().toEqualTypeOf<"UnknownKind<'money'>">();

expectTypeOf<NeedsConfig<Plural, Types>>().toEqualTypeOf<true>();
expectTypeOf<NeedsConfig<ParseTemplate<'{price:number}'>, Types>>().toEqualTypeOf<false>();
expectTypeOf<NeedsConfig<Bare, Types>>().toEqualTypeOf<false>();

expectTypeOf<ConfigFor<ParseTemplate<'{state:enum}'>, Types>>().toHaveProperty('enum');
expectTypeOf<ConfigFor<ParseTemplate<'{price:number}'>, Types>>().toHaveProperty('number');
expectTypeOf<ConfigFor<Bare, Types>>().toEqualTypeOf<Record<never, never>>();

expectTypeOf<ArgsFor<Bare, Record<never, never>, Types>>().toEqualTypeOf<{
  readonly name: string | number;
}>();
expectTypeOf<
  ArgsFor<ParseTemplate<'{count:plural}'>, Record<never, never>, Types>
>().toEqualTypeOf<{
  readonly count: number;
}>();

const goodConfig = { number: { price: 'compact' } } as const;
expectTypeOf<
  CheckConfig<typeof goodConfig, ParseTemplate<'{price:number}'>, Types>
>().toEqualTypeOf<{
  readonly number: { readonly price: 'compact' };
}>();

const badConfig = { number: { price: 'compcat' } } as const;
expectTypeOf<
  CheckConfig<typeof badConfig, ParseTemplate<'{price:number}'>, Types>
>().toEqualTypeOf<{
  readonly number: { readonly price: Fails<UnknownPreset<'compcat'>> };
}>();

const strayConfig = { plural: { count: { other: '{?}' } } } as const;
expectTypeOf<
  CheckConfig<typeof strayConfig, ParseTemplate<'{price:number}'>, Types>
>().toEqualTypeOf<{
  readonly plural: Fails<UnknownKind<'plural'>>;
}>();
expectTypeOf<
  CheckConfig<{ number: { total: object } }, ParseTemplate<'{price:number}'>, Types>
>().toEqualTypeOf<{ readonly number: { readonly total: Fails<UnknownParam<'total'>> } }>();

expectTypeOf<Fails<'Oops'>>().toEqualTypeOf<{ readonly typeError: 'Oops' }>();
expectTypeOf<Fails<'Oops'>>().not.toExtend<string>();

type CompactNumber = PresetsFor<
  { number: { compact: { default: { notation: 'compact' } } } },
  typeof builtInKinds
>;
expectTypeOf<keyof CompactNumber>().toEqualTypeOf<'number'>();
expectTypeOf<
  PresetsFor<{ money: { eur: { default: object } } }, typeof builtInKinds>
>().toEqualTypeOf<{
  readonly money: Fails<UnknownKind<'money'>>;
}>();

expectTypeOf<
  EngineOf<typeof builtInKinds, typeof presets, typeof params>['params']
>().toEqualTypeOf<'count' | 'name' | 'names' | 'when' | 'state' | 'price'>();
expectTypeOf<keyof Types['kinds']>().toEqualTypeOf<(typeof builtInKinds)[number]['name']>();
expectTypeOf<Types['presets']>().toEqualTypeOf<typeof presets>();

expectTypeOf(engine).toEqualTypeOf<Engine<Types>>();
expectTypeOf(engine.createI18n<Source>()).toEqualTypeOf<I18n<Source>>();
expectTypeOf(engine.defineCatalogue<Source>()).toEqualTypeOf<
  (translation: Translation<Source>) => Translation<Source>
>();

expectTypeOf<EntryOf<'number'>>().not.toEqualTypeOf<EntryOf<'plural'>>();
expectTypeOf<
  MessageKind<'money', 'optional', number, { currency: string }>['config']
>().toEqualTypeOf<'optional'>();
expectTypeOf<
  MessageKind<'money', 'optional', number, { currency: string }>['name']
>().toEqualTypeOf<'money'>();
expectTypeOf<(typeof builtInKinds)[number]>().toExtend<MessageKind>();

expectTypeOf<MessageKey<Source>>().toEqualTypeOf<
  'videos.views' | 'videos.categories' | 'videos.genres' | 'videos.state' | 'errors.forbidden'
>();
expectTypeOf<ArgsOf<Source, 'videos.views'>>().toEqualTypeOf<{ readonly count: number }>();
expectTypeOf<ArgsOf<Source, 'errors.forbidden'>>().toEqualTypeOf<Record<never, never>>();

const views = engine.dt('{count:plural}', { plural: { count: { other: '{?}' } } });
expectTypeOf(views).toExtend<
  Message<'{count:plural}', { plural: { count: { other: '{?}' } } }, { readonly count: number }>
>();
expectTypeOf(views.template).toEqualTypeOf<'{count:plural}'>();

expectTypeOf<Translation<Source>>().toEqualTypeOf<Translation<Source>>();
expectTypeOf<keyof Translation<Source>>().toEqualTypeOf<'videos' | 'errors'>();

declare const set: CatalogueSet<Source>;
expectTypeOf(set.locale).toEqualTypeOf<string>();
expectTypeOf(set.source).toEqualTypeOf<Source>();
expectTypeOf(set.translations).toEqualTypeOf<{
  readonly [locale: string]: Translation<Source>;
}>();

expectTypeOf(i18n).toEqualTypeOf<I18n<Source>>();
expectTypeOf(i18n.createTranslator).toEqualTypeOf<
  (intl: IntlBinding, catalogues: CatalogueSet<Source>) => Translator<Source>
>();
expectTypeOf(i18n.fromRegistry).toEqualTypeOf<
  (registry: Registry, intl: IntlBinding) => Result<Translator<Source>, MissingProvider>
>();

declare const translator: Translator<Source>;
expectTypeOf(translator.t('errors.forbidden')).toEqualTypeOf<Result<string, MessageFailure>>();
expectTypeOf(translator.tOr).toEqualTypeOf<
  <K extends MessageKey<Source>>(key: K, args: ArgsOf<Source, K>, fallback: string) => string
>();

expectTypeOf(translator).not.toEqualTypeOf<
  Translator<{ other: { key: Message<'x', Record<never, never>, object> } }>
>();

// @ts-expect-error a key is a namespace and a message name, never a namespace alone
expectTypeOf<MessageKey<Source>>().toEqualTypeOf<'videos'>();

// @ts-expect-error a template must be a string
expectTypeOf<ParseTemplate<1>>().toEqualTypeOf<[]>();
