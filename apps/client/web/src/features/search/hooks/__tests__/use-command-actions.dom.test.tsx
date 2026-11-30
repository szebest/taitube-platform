import { appearance } from '@kit/ui/appearance/registry';
import { RouterContextProvider } from '@tanstack/react-router';
import { renderHook } from '@testing-library/react';
import type { ComponentType, PropsWithChildren } from 'react';
import { asViewer } from '#app/__tests__/providers';
import { APPEARANCE_MODES } from '#app/features/search/utils/command-actions';
import { getRouter } from '#app/router';
import { useCommandActions } from '../use-command-actions';

const CREATOR = { id: 'creator-1', role: 'CREATOR', email: 'creator@test.local' } as const;

function renderActions(Viewer: ComponentType<PropsWithChildren>, router = getRouter()) {
  return renderHook(() => useCommandActions(), {
    wrapper: ({ children }) => (
      <Viewer>
        <RouterContextProvider router={router}>{children}</RouterContextProvider>
      </Viewer>
    ),
  }).result.current;
}

describe('apps/client/web: useCommandActions', () => {
  it('lists a theme for every registered theme and a mode for every mode', () => {
    const actions = renderActions(asViewer(null));

    expect(actions.filter(({ kind }) => kind === 'theme')).toEqual(
      appearance.themes.map(({ id, name }) => ({
        kind: 'theme',
        id,
        name,
        label: `Switch to ${name}`,
      }))
    );
    expect(actions.flatMap((action) => (action.kind === 'mode' ? [action.mode] : []))).toEqual(
      APPEARANCE_MODES
    );
  });

  it('offers History and the parties now that their pages are in the route tree', () => {
    const actions = renderActions(asViewer(null));

    expect(actions.filter(({ kind }) => kind === 'page')).toEqual([
      { kind: 'page', id: 'history', path: '/feed/history', label: 'Open History' },
      { kind: 'page', id: 'parties', path: '/parties', label: 'Browse watch parties' },
    ]);
  });

  it.each([
    { viewer: null, studio: false },
    { viewer: CREATOR, studio: true },
  ])('lists the studio for $viewer: $studio', ({ viewer, studio }) => {
    const actions = renderActions(asViewer(viewer));

    expect(actions.some(({ kind }) => kind === 'studio')).toBe(studio);
  });
});
