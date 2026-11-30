import { createFileRoute, redirect } from '@tanstack/react-router';
import { canAccessAdmin } from '@vp/permission-rules';
import { viewerOf } from '@vp/queries';
import { AdminLayout } from '#app/features/admin';

export const Route = createFileRoute('/_authed/admin')({
  beforeLoad: ({ context }) => {
    if (!canAccessAdmin({ user: viewerOf(context.auth) })) {
      throw redirect({ to: '/', search: { denied: 'admin' }, replace: true });
    }
  },
  component: AdminLayout,
});
