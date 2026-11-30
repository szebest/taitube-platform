import { createIntl } from '../../create-intl';
import type { FormatValue, TaggedValue } from '../../format-value';
import { formatKinds } from '../../format-value';
import { type OptionKeys, defineKind, optionKeys } from '../../kind';
import { type LocaleDetails, type Locales, defineLocales } from '../../locales';
import { contextFor } from '../fixtures';

expectTypeOf<TaggedValue['type']>().toEqualTypeOf<
  | 'count'
  | 'number'
  | 'percent'
  | 'bytes'
  | 'bitrate'
  | 'numberRange'
  | 'money'
  | 'date'
  | 'time'
  | 'dateTime'
  | 'dateRange'
  | 'plainDate'
  | 'relative'
  | 'calendarDay'
  | 'duration'
  | 'list'
  | 'displayName'
  | 'truncate'
  | 'initials'
  | 'capitalize'
  | 'timeZone'
  | 'isolate'
>();

// @ts-expect-error a kind the registry does not hold is no tagged value
const _unknownKind: FormatValue = { type: 'rating', value: 5 };

// @ts-expect-error displayName cannot render without saying which names it reads
const _noOf: FormatValue = { type: 'displayName', value: 'sv' };

const rating = defineKind({
  name: 'rating',
  arg: (value): value is number => typeof value === 'number',
  options: optionKeys<{ readonly stars?: number }>(['stars']),
  render: (value, _, context) => context.format(value),
});
const withRating = createIntl(contextFor('en'), [...formatKinds, rating]);
withRating.format({ type: 'rating', value: 4, options: { stars: 5 } });

// @ts-expect-error the registered kind's argument is a number
withRating.format({ type: 'rating', value: 'four' });

expectTypeOf(createIntl(contextFor('en')).call('pluralCategory', 1)).toEqualTypeOf<
  ReturnType<typeof withRating.call<'pluralCategory'>>
>();

// @ts-expect-error a misspelt allowlist key fails where it is declared
optionKeys<{ readonly stars?: number }>(['starz']);

const _declared = ['maximumFractionDigits'] as const satisfies OptionKeys<Intl.NumberFormatOptions>;

// @ts-expect-error a misspelt option key fails where the allowlist is declared
const _misspelt = ['maximumFractionDigts'] as const satisfies OptionKeys<Intl.NumberFormatOptions>;

const _ours = ['base'] as const satisfies OptionKeys<Intl.NumberFormatOptions, 'base'>;

const locales = defineLocales({
  source: 'en',
  details: { en: { name: 'English', direction: 'ltr' }, he: { name: 'עברית', direction: 'rtl' } },
});
expectTypeOf(locales.tags).toEqualTypeOf<readonly ('en' | 'he')[]>();

// @ts-expect-error the source locale must be one the app registers
defineLocales({ source: 'de', details: { en: { name: 'English', direction: 'ltr' } } });

// @ts-expect-error a direction is ltr or rtl
defineLocales({ source: 'en', details: { en: { name: 'English', direction: 'up' } } });

const _options: readonly FormatValue[] = [
  { type: 'number', value: 1, options: { roundingMode: 'floor', trailingZeroDisplay: 'auto' } },
  { type: 'count', value: 1, options: { roundingMode: 'ceil', signDisplay: 'always' } },
  { type: 'percent', value: 1, options: { input: 'fraction', maximumSignificantDigits: 2 } },
  { type: 'money', value: 1, options: { currencySign: 'accounting', notation: 'compact' } },
  { type: 'bytes', value: 1, options: { minUnit: 'kilobyte', roundingMode: 'floor' } },
  { type: 'bitrate', value: 1, options: { minUnit: 'kilobit-per-second' } },
  { type: 'date', value: '', options: { timeZone: 'Asia/Tokyo', calendar: 'japanese' } },
  { type: 'time', value: '', options: { timeZone: 'Asia/Tokyo', fractionalSecondDigits: 3 } },
  { type: 'dateTime', value: '', options: { dateStyle: 'full', timeStyle: 'short' } },
  { type: 'dateRange', value: ['', ''], options: { hour: 'numeric', timeZone: 'UTC' } },
  { type: 'calendarDay', value: '', options: { withTime: false, windowDays: 3, style: 'long' } },
  { type: 'relative', value: '', options: { minUnit: 'minute', maxUnit: 'day' } },
  { type: 'displayName', value: 'GB', options: { of: 'region', style: 'short' } },
  { type: 'duration', value: 1, options: { unit: 'milliseconds', maxUnits: 2 } },
];

// @ts-expect-error a bytes size is never shown below a unit it does not know
const _minUnit: FormatValue = { type: 'bytes', value: 1, options: { minUnit: 'kb' } };

// @ts-expect-error percent reads points or a fraction
const _input: FormatValue = { type: 'percent', value: 1, options: { input: 'ratio' } };

// @ts-expect-error money has no per-value zone
const _moneyZone: FormatValue = { type: 'money', value: 1, options: { timeZone: 'UTC' } };

const _moreOptions: readonly FormatValue[] = [
  {
    type: 'number',
    value: 1,
    options: { minimumSignificantDigits: 2, maximumSignificantDigits: 4 },
  },
  { type: 'percent', value: 1, options: { roundingMode: 'halfEven' } },
  { type: 'money', value: 1, options: { trailingZeroDisplay: 'stripIfInteger', units: 'minor' } },
  { type: 'bytes', value: 1, options: { minimumFractionDigits: 1 } },
  { type: 'bitrate', value: 1, options: { minimumFractionDigits: 1 } },
  { type: 'relative', value: '', options: { thresholds: { minute: 90, day: 3600 } } },
  { type: 'duration', value: 1, options: { days: true, hoursDisplay: 'always' } },
  {
    type: 'truncate',
    value: '',
    options: { maxGraphemes: 3, ellipsis: '.', position: 'middle', boundary: 'word' },
  },
];

createIntl(contextFor('en')).call('collator', undefined, { usage: 'search' });

const _significant: FormatValue = {
  type: 'number',
  value: 1,
  // @ts-expect-error significant digits are numbers
  options: { maximumSignificantDigits: '2' },
};

const _percentRounding: FormatValue = {
  type: 'percent',
  value: 1,
  // @ts-expect-error a rounding mode is one Intl names
  options: { roundingMode: 'nearest' },
};

// @ts-expect-error money reads minor or major units
const _moneyUnits: FormatValue = { type: 'money', value: 1, options: { units: 'cents' } };

const _moneyZeros: FormatValue = {
  type: 'money',
  value: 1,
  // @ts-expect-error trailing zeros are auto or stripped
  options: { trailingZeroDisplay: 'never' },
};

const _bytesDigits: FormatValue = {
  type: 'bytes',
  value: 1,
  // @ts-expect-error fraction digits are a number
  options: { minimumFractionDigits: '1' },
};

const _bitrateDigits: FormatValue = {
  type: 'bitrate',
  value: 1,
  // @ts-expect-error fraction digits are a number
  options: { minimumFractionDigits: '1' },
};

const _thresholdUnit: FormatValue = {
  type: 'relative',
  value: '',
  // @ts-expect-error a threshold names a unit relative time uses
  options: { thresholds: { fortnight: 1 } },
};

const _thresholdSeconds: FormatValue = {
  type: 'relative',
  value: '',
  // @ts-expect-error a threshold is a number of seconds
  options: { thresholds: { minute: '90' } },
};

const _hoursDisplay: FormatValue = {
  type: 'duration',
  value: 1,
  // @ts-expect-error hours show always or when there are some
  options: { hoursDisplay: 'sometimes' },
};

// @ts-expect-error days is a switch
const _days: FormatValue = { type: 'duration', value: 1, options: { days: 'yes' } };

// @ts-expect-error a collator sorts or searches
createIntl(contextFor('en')).call('collator', undefined, { usage: 'find' });

const _truncatePosition: FormatValue = {
  type: 'truncate',
  value: '',
  // @ts-expect-error a cut is kept at the end or the middle
  options: { maxGraphemes: 3, position: 'start' },
};

// @ts-expect-error a cut needs its length
const _truncateLength: FormatValue = { type: 'truncate', value: '', options: { ellipsis: '.' } };

expectTypeOf(locales).toExtend<Locales<'en' | 'he', LocaleDetails>>();
expectTypeOf(locales.source).toEqualTypeOf<'en' | 'he'>();
expectTypeOf(locales.isSupported).toEqualTypeOf<(tag: string) => tag is 'en' | 'he'>();

// @ts-expect-error locale details are an object with a name and a direction
expectTypeOf<Locales<'en', string>>().toBeObject();

// @ts-expect-error a tag is a string
expectTypeOf<Locales<1, { name: string; direction: 'ltr' }>>().toBeObject();
