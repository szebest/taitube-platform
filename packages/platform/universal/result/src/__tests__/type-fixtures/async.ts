import { andThenAsync } from '../../async';
import type { Awaitable } from '../../index';
import { type Result, err, ok } from '../../result';

declare const settled: Result<number, 'A'>;

expectTypeOf(
  andThenAsync(Promise.resolve(settled), async (value) =>
    value > 0 ? ok(String(value)) : err('B' as const)
  )
).toEqualTypeOf<Promise<Result<string, 'A' | 'B'>>>();

expectTypeOf(andThenAsync(settled, (): Result<string, never> => ok('x'))).resolves.toEqualTypeOf<
  Result<string, 'A'>
>();

expectTypeOf(
  // @ts-expect-error the step answers a Result, not a bare value
  andThenAsync(settled, (value) => value + 1)
).toBeObject();

declare const eventually: Awaitable<number>;
expectTypeOf(eventually).toEqualTypeOf<number | Promise<number>>();
expectTypeOf<Awaitable<Result<string, 'A'>>>().toEqualTypeOf<
  Result<string, 'A'> | Promise<Result<string, 'A'>>
>();
expectTypeOf<number>().toExtend<Awaitable<number>>();
expectTypeOf<Promise<number>>().toExtend<Awaitable<number>>();
expectTypeOf<string>().not.toExtend<Awaitable<number>>();
