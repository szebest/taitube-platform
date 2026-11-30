import type { Result } from '@kit/result';
import { Container, type Lifecycle, type Token, token } from '../../index';

const count = token<number>('count');
const label = token<string>('label');

const container = new Container().provide(count, () => 1).provide(label, (c) => `n${c.get(count)}`);

expectTypeOf(container.get(count)).toEqualTypeOf<number>();
expectTypeOf(container.get(label)).toEqualTypeOf<string>();

// @ts-expect-error a factory must build the token's type
container.provide(count, () => 'one');

// @ts-expect-error an override must be the token's type
container.override(count, 'one');

// @ts-expect-error a lifecycle hook receives the built value, not another type
container.provide(count, () => 1, { dispose: (value: string) => value.length });

expectTypeOf(count).toEqualTypeOf<Token<number>>();
expectTypeOf(count.name).toEqualTypeOf<string>();
expectTypeOf(count).not.toEqualTypeOf<Token<string>>();

const lifecycle: Lifecycle<number> = { dispose: (value) => void value.toFixed() };
expectTypeOf(lifecycle.start).toEqualTypeOf<
  ((value: number) => Promise<Result<void, unknown>>) | undefined
>();
expectTypeOf(new Container().provide(count, () => 1, lifecycle)).toEqualTypeOf<Container>();

// @ts-expect-error a token is built by token(), a name alone is not one
const _notAToken: Token<number> = 'count';

// @ts-expect-error a lifecycle for another type does not fit the token
new Container().provide(count, () => 1, {
  dispose: (value: string) => value.length,
} as Lifecycle<string>);
