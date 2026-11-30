import { canReactVideo, type UserContext } from '@vp/permission-rules';
import { renderToStaticMarkup } from 'react-dom/server';
import { Can, type CanProps } from '../can';
import { PermissionsProvider } from '../permissions-provider';

type Props = CanProps<{ user: UserContext | null }>;
type Gate = Props extends infer G
  ? G extends Props
    ? Omit<G, 'children' | 'fallback'>
    : never
  : never;

const USER: UserContext = { id: 'usr-1', role: 'USER' };

function renderCan(user: UserContext | null, gate: Gate): string {
  return renderToStaticMarkup(
    <PermissionsProvider userContext={user}>
      <Can {...gate} fallback={<span>DENIED</span>}>
        <span>ALLOWED</span>
      </Can>
    </PermissionsProvider>
  );
}

describe('@vp/permissions-react: Can', () => {
  it.each<{
    scenario: string;
    user: UserContext | null;
    gate: Gate;
    shown: string;
    hidden: string;
  }>([
    {
      scenario: 'children when a guest may read via an ability',
      user: null,
      gate: { type: 'ability', do: 'read', on: 'Video' },
      shown: 'ALLOWED',
      hidden: 'DENIED',
    },
    {
      scenario: 'the fallback when a guest may not create via an ability',
      user: null,
      gate: { type: 'ability', do: 'create', on: 'Video' },
      shown: 'DENIED',
      hidden: 'ALLOWED',
    },
    {
      scenario: 'the fallback when a guest fails a rule',
      user: null,
      gate: { type: 'rule', I: canReactVideo, this: {} },
      shown: 'DENIED',
      hidden: 'ALLOWED',
    },
    {
      scenario: 'children when an authenticated user passes a rule',
      user: USER,
      gate: { type: 'rule', I: canReactVideo, this: {} },
      shown: 'ALLOWED',
      hidden: 'DENIED',
    },
  ])('renders $scenario', ({ user, gate, shown, hidden }) => {
    const html = renderCan(user, gate);

    expect(html).toContain(shown);
    expect(html).not.toContain(hidden);
  });
});
