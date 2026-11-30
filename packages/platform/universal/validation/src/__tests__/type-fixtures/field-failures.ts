import {
  type FieldFailure,
  type FieldFailures,
  type LengthBounds,
  defineFieldFailures,
} from '../../index';

const failures = defineFieldFailures('INVALID_INPUT');

expectTypeOf(
  failures.invalidLength('title', { minLength: 1, maxLength: 5 }).code
).toEqualTypeOf<'INVALID_INPUT'>();
expectTypeOf(failures.invalidField('title', 'bad', { max: 5 })).toHaveProperty('code');

// @ts-expect-error the code is a string, not a number
defineFieldFailures(1);

// @ts-expect-error bounds carry both limits
failures.invalidLength('title', { minLength: 1 });

// @ts-expect-error constraints are an object
failures.invalidField('title', 'bad', 'max');

const _bounds: LengthBounds = { minLength: 1, maxLength: 5 };

expectTypeOf(failures).toEqualTypeOf<FieldFailures<'INVALID_INPUT'>>();
expectTypeOf(failures.invalidLength('title', _bounds)).toEqualTypeOf<
  FieldFailure<'INVALID_INPUT', LengthBounds>
>();
expectTypeOf(failures.invalidField('title', 'bad', { max: 5 })).toEqualTypeOf<
  FieldFailure<'INVALID_INPUT', { max: number }>
>();
expectTypeOf<FieldFailure<'INVALID_INPUT'>['code']>().toEqualTypeOf<'INVALID_INPUT'>();

// @ts-expect-error a failure code is a string
expectTypeOf<FieldFailure<1>>().toBeObject();

// @ts-expect-error constraints are an object
expectTypeOf<FieldFailure<'INVALID_INPUT', string>>().toBeObject();
