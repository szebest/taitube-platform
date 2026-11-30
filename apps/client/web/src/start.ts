import { clientAppRequestMiddlewareFor } from '@kit/security-headers';
import { createStart } from '@tanstack/react-start';
import { sessionMiddleware } from '@vp/queries';
import { webComposition } from '#app/composition/registry';
import { STUDIO_URL } from './lib/config';

export const startInstance = createStart(() => ({
  requestMiddleware: [
    ...clientAppRequestMiddlewareFor({
      embeddablePrefix: webComposition.embeddablePrefix,
      draftPreview: { pathPrefix: '/channels/', framedBy: new URL(STUDIO_URL).origin },
    }),
    sessionMiddleware(webComposition.session),
  ],
}));
