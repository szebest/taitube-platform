import { type UserContext, canReactVideo } from '@vp/permission-rules';
import { renderToStaticMarkup } from 'react-dom/server';
import { PermissionsProvider } from '../permissions-provider';
import { useCan } from '../use-can';

function ActionConsumer() {
  const canRead = useCan('read', 'Video');
  const canManage = useCan('manage', 'all');
  const canReact = useCan(canReactVideo, {});

  return (
    <div>
      <span data-testid="can-read">{canRead ? 'READ_YES' : 'READ_NO'}</span>
      <span data-testid="can-manage">{canManage ? 'MANAGE_YES' : 'MANAGE_NO'}</span>
      <span data-testid="can-react">{canReact ? 'REACT_YES' : 'REACT_NO'}</span>
    </div>
  );
}

function renderActions(user: UserContext | null): string {
  return renderToStaticMarkup(
    <PermissionsProvider userContext={user}>
      <ActionConsumer />
    </PermissionsProvider>
  );
}

describe('@vp/permissions-react: useCan', () => {
  it.each<{ viewer: string; user: UserContext | null; expected: string[] }>([
    { viewer: 'a guest', user: null, expected: ['READ_YES', 'MANAGE_NO', 'REACT_NO'] },
    {
      viewer: 'a standard user',
      user: { id: 'usr-1', role: 'USER' },
      expected: ['READ_YES', 'MANAGE_NO', 'REACT_YES'],
    },
  ])('evaluates CASL actions and helpers for $viewer', ({ user, expected }) => {
    const html = renderActions(user);

    for (const verdict of expected) {
      expect(html).toContain(verdict);
    }
  });
});
