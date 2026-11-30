import type { UserContext } from '@vp/permission-rules';
import { renderToStaticMarkup } from 'react-dom/server';
import { PermissionsProvider, usePermissions } from '../permissions-provider';

function TestConsumer() {
  const { can, cannot, userContext } = usePermissions();
  return (
    <div>
      <span>ROLE:{userContext?.role ?? 'NONE'}</span>
      <span>READ_VIDEO:{can('read', 'Video') ? 'YES' : 'NO'}</span>
      <span>CANNOT_MANAGE_ALL:{cannot('manage', 'all') ? 'YES' : 'NO'}</span>
      <span>MANAGE_ALL:{can('manage', 'all') ? 'YES' : 'NO'}</span>
    </div>
  );
}

function renderConsumer(provider?: { userContext: UserContext | null }): string {
  return renderToStaticMarkup(
    provider ? (
      <PermissionsProvider userContext={provider.userContext}>
        <TestConsumer />
      </PermissionsProvider>
    ) : (
      <TestConsumer />
    )
  );
}

const GUEST_ABILITY = ['ROLE:NONE', 'READ_VIDEO:YES', 'CANNOT_MANAGE_ALL:YES', 'MANAGE_ALL:NO'];

describe('@vp/permissions-react: PermissionsProvider', () => {
  it.each<{ scenario: string; userContext: UserContext | null; expected: string[] }>([
    {
      scenario: 'guest permissions for a null userContext',
      userContext: null,
      expected: GUEST_ABILITY,
    },
    {
      scenario: 'the admin superuser ability for an admin',
      userContext: { id: 'admin-1', role: 'ADMIN', email: 'admin@example.com' },
      expected: ['ROLE:ADMIN', 'READ_VIDEO:YES', 'CANNOT_MANAGE_ALL:NO', 'MANAGE_ALL:YES'],
    },
  ])('provides $scenario', ({ userContext, expected }) => {
    const html = renderConsumer({ userContext });

    for (const fragment of expected) expect(html).toContain(fragment);
  });

  it('throws error when usePermissions is invoked outside PermissionsProvider', () => {
    expect(() => renderConsumer()).toThrow(
      'usePermissions must be used within PermissionsProvider'
    );
  });
});
