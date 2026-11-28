import { expect, test } from '../../../../../tests/playwright/fixtures';
import type { Persona } from '../../../../../tests/playwright/stack';

type Attempt = {
  name: string;
  method: 'GET' | 'POST' | 'PUT';
  path: string;
  data?: Record<string, unknown>;
  body?: (videos: { source: string; target: string }) => Record<string, unknown>;
};

const LIST = (view: string) => `/v1/creator/content-links?view=${view}`;

const LINK_ATTEMPTS: Attempt[] = [
  {
    name: 'link the content of the channel',
    method: 'POST',
    path: '/v1/content-links',
    body: ({ source, target }) => ({
      source: { type: 'video', id: source },
      target: { type: 'video', id: target },
      params: { relation: 'related' },
    }),
  },
  { name: 'list every link of the channel', method: 'GET', path: LIST('all') },
  { name: 'list the fix-ups of the channel', method: 'GET', path: LIST('fixups') },
  { name: 'read the link policy', method: 'GET', path: '/v1/creator/content-links/policy' },
];

const APPROVE_ATTEMPTS: Attempt[] = [
  { name: 'read the link requests', method: 'GET', path: LIST('requests') },
  {
    name: 'set the link policy',
    method: 'PUT',
    path: '/v1/creator/content-links/policy',
    data: { policy: 'allow' },
  },
];

const STATS_ATTEMPTS: Attempt[] = [
  { name: 'read the link stats', method: 'GET', path: '/v1/creator/content-links/stats' },
];

type Caller = { caller: string; persona: Persona; code: string };

const NOT_ON_TEAM: Caller = {
  caller: 'a user off the team',
  persona: 'viewer',
  code: 'CHANNEL_MEMBERSHIP_REQUIRED',
};
const MODERATOR: Caller = { caller: 'a moderator', persona: 'moderator', code: 'FORBIDDEN' };
const ANALYTICS: Caller = {
  caller: 'an analytics viewer',
  persona: 'analytics',
  code: 'FORBIDDEN',
};
const EDITOR: Caller = { caller: 'an editor', persona: 'editor', code: 'FORBIDDEN' };

const REFUSALS = [
  ...[MODERATOR, ANALYTICS, NOT_ON_TEAM].flatMap((caller) =>
    LINK_ATTEMPTS.map((attempt) => ({ ...caller, attempt }))
  ),
  ...[EDITOR, MODERATOR, ANALYTICS, NOT_ON_TEAM].flatMap((caller) =>
    APPROVE_ATTEMPTS.map((attempt) => ({ ...caller, attempt }))
  ),
  ...[MODERATOR, NOT_ON_TEAM].flatMap((caller) =>
    STATS_ATTEMPTS.map((attempt) => ({ ...caller, attempt }))
  ),
];

test.describe('only the right team roles link content, decide on links and read their stats', () => {
  for (const { caller, persona, code, attempt } of REFUSALS) {
    test(`${caller} cannot ${attempt.name}`, async ({ api, stack }) => {
      const client = await api(persona, { channelId: stack.team.channelId });

      const response = await client.fetch(attempt.path, {
        method: attempt.method,
        data:
          attempt.data ??
          attempt.body?.({ source: stack.videos.watchable.id, target: stack.videos.canvas.id }),
      });

      expect(response.status()).toBe(403);
      expect(response.headers()['content-type']).toContain('application/problem+json');
      expect(await response.json()).toMatchObject({ status: 403, code });
    });
  }

  for (const attempt of [...LINK_ATTEMPTS, ...APPROVE_ATTEMPTS, ...STATS_ATTEMPTS]) {
    test(`an anonymous caller cannot ${attempt.name}`, async ({ api, stack }) => {
      const client = await api(undefined);

      const response = await client.fetch(attempt.path, {
        method: attempt.method,
        data:
          attempt.data ??
          attempt.body?.({ source: stack.videos.watchable.id, target: stack.videos.canvas.id }),
      });

      expect(response.status()).toBe(401);
      expect(await response.json()).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    });
  }
});

test.describe('the roles that may link and read stats are not refused', () => {
  for (const { caller, persona, attempt } of [
    { caller: 'an editor', persona: 'editor' as const, attempt: LINK_ATTEMPTS[1] },
    { caller: 'an editor', persona: 'editor' as const, attempt: STATS_ATTEMPTS[0] },
    { caller: 'an analytics viewer', persona: 'analytics' as const, attempt: STATS_ATTEMPTS[0] },
    { caller: 'a manager', persona: 'manager' as const, attempt: APPROVE_ATTEMPTS[0] },
  ]) {
    test(`${caller} can ${attempt?.name}`, async ({ api, stack }) => {
      const client = await api(persona, { channelId: stack.team.channelId });

      const response = await client.get(attempt?.path ?? '');

      expect(response.status()).toBe(200);
    });
  }
});
