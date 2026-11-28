import { type Unavailable, type UnavailableFactory, unavailable } from '../../unavailable';

const cacheDown = unavailable('CACHE_UNAVAILABLE', 'The cache did not answer.');

expectTypeOf(cacheDown('get')).toEqualTypeOf<Unavailable<'CACHE_UNAVAILABLE'>>();
expectTypeOf(cacheDown('get').code).toEqualTypeOf<'CACHE_UNAVAILABLE'>();
expectTypeOf(cacheDown.during('get')).toEqualTypeOf<
  (cause: unknown) => Unavailable<'CACHE_UNAVAILABLE'>
>();

// @ts-expect-error an operation is named
cacheDown();

// @ts-expect-error a code is a string
unavailable(1, 'down');

expectTypeOf(cacheDown).toEqualTypeOf<UnavailableFactory<'CACHE_UNAVAILABLE'>>();
expectTypeOf<UnavailableFactory<'A'>>().not.toEqualTypeOf<UnavailableFactory<'B'>>();
expectTypeOf<ReturnType<UnavailableFactory<'A'>>>().toEqualTypeOf<Unavailable<'A'>>();

// @ts-expect-error a code is a string
expectTypeOf<UnavailableFactory<1>>().toBeObject();
