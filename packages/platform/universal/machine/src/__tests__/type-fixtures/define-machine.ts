import { type Machine, type MachineSpec, defineMachine } from '../../index';

const machine = defineMachine({
  name: 'door',
  states: ['open', 'closed'],
  initial: ['closed'],
  final: [],
  events: { open: { from: ['closed'], to: 'open' } },
});

const _legal: 'open' | 'closed' | undefined = machine.next('closed', 'open');

// @ts-expect-error an event that is not in the table
machine.next('closed', 'smash');

// @ts-expect-error a state that is not in the machine
machine.next('ajar', 'open');

defineMachine({
  name: 'bad-target',
  states: ['open', 'closed'],
  initial: ['closed'],
  final: [],
  // @ts-expect-error `to` is not one of the states
  events: { open: { from: ['closed'], to: 'ajar' } },
});

defineMachine({
  name: 'bad-source',
  states: ['open', 'closed'],
  initial: ['closed'],
  final: [],
  // @ts-expect-error `from` names a state the machine does not have
  events: { open: { from: ['ajar'], to: 'open' } },
});

defineMachine({
  name: 'bad-initial',
  states: ['open', 'closed'],
  // @ts-expect-error `initial` names a state the machine does not have
  initial: ['ajar'],
  final: [],
  events: { open: { from: ['closed'], to: 'open' } },
});

expectTypeOf(machine).toEqualTypeOf<Machine<'open' | 'closed', 'open'>>();
expectTypeOf(machine.eventNames).toEqualTypeOf<readonly 'open'[]>();
expectTypeOf(machine.target('open')).toEqualTypeOf<'open' | 'closed'>();
expectTypeOf(machine).toExtend<MachineSpec<'open' | 'closed', 'open'>>();

const spec: MachineSpec<'a' | 'b', 'go'> = {
  name: 'pair',
  states: ['a', 'b'],
  initial: ['a'],
  final: [],
  events: { go: { from: ['a'], to: 'b' } },
};
expectTypeOf(defineMachine(spec)).toEqualTypeOf<Machine<'a' | 'b', 'go'>>();

const _unknownState: MachineSpec<'a' | 'b', 'go'> = {
  name: 'bad',
  states: ['a', 'b'],
  // @ts-expect-error initial names a state outside the spec
  initial: ['c'],
  final: [],
  events: { go: { from: ['a'], to: 'b' } },
};
