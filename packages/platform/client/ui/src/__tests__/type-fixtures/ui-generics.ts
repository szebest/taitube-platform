import type { ComponentProps, Context } from 'react';
import {
  type LazyComponent,
  type LazyComponentOptions,
  createCompoundContext,
  lazyComponent,
  variantNames,
} from '../../index';

const [context, useCard] = createCompoundContext<{ open: boolean }>('Card');

expectTypeOf(context).toEqualTypeOf<Context<{ open: boolean } | undefined>>();
expectTypeOf(useCard()).toEqualTypeOf<{ open: boolean }>();
expectTypeOf(useCard).parameters.toEqualTypeOf<[part?: string]>();

// @ts-expect-error the root name is a string
createCompoundContext<number>(1);

const Greeting = (props: { name: string }) => props.name;

const Lazy = lazyComponent(() => Promise.resolve({ Greeting }), {
  name: 'Greeting',
  pick: (module) => module.Greeting,
});

expectTypeOf(Lazy.preload).toEqualTypeOf<() => Promise<void>>();
expectTypeOf<ComponentProps<typeof Lazy>>().toEqualTypeOf<{ name: string }>();

lazyComponent(() => Promise.resolve({ Greeting }), {
  name: 'Greeting',
  // @ts-expect-error pick returns a component, not a string
  pick: () => 'Greeting',
});

lazyComponent(() => Promise.resolve({ Greeting }), {
  name: 'Greeting',
  pick: (module) => {
    // @ts-expect-error the module has no such export
    return module.Missing;
  },
});

expectTypeOf(variantNames({ sm: 1, md: 2 })).toEqualTypeOf<('sm' | 'md')[]>();

// @ts-expect-error a variant is an object of looks
variantNames('sm');

expectTypeOf(Lazy).toExtend<LazyComponent<{ name: string }>>();
expectTypeOf<LazyComponent<{ name: string }>['preload']>().toEqualTypeOf<() => Promise<void>>();

const options: LazyComponentOptions<{ Greeting: typeof Greeting }, { name: string }> = {
  name: 'Greeting',
  pick: (module) => module.Greeting,
};
expectTypeOf(lazyComponent(() => Promise.resolve({ Greeting }), options)).toEqualTypeOf<
  LazyComponent<{ name: string }>
>();
expectTypeOf(options.retry).toEqualTypeOf<{ attempts: number; baseDelayMs: number } | undefined>();

// @ts-expect-error a lazy component's props are an object
expectTypeOf<LazyComponent<string>>().toBeObject();

// @ts-expect-error pick must return a component of the declared props
const _wrongProps: LazyComponentOptions<{ Greeting: typeof Greeting }, { id: number }> = options;
