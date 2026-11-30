import { expectOk } from '@kit/testing/result';
import type { InMemoryRepositories } from '@vp/adapters/in-memory';
import { ErrorCodes } from '@vp/errors';
import { SEEDED } from '@vp/testing-fixtures';
import type { FastifyInstance } from 'fastify';
import { TOKENS, bearer, buildTestApp, seedVideo } from '../../__tests__/test-app';

const PUBLIC_VIDEO = '33333333-3333-7333-8333-333333333331';
const PRIVATE_VIDEO = '33333333-3333-7333-8333-333333333332';
const ABSENT_VIDEO = '99999999-9999-7999-8999-999999999999';

describe('analytics routes', () => {
  let app: FastifyInstance;
  let repositories: InMemoryRepositories;

  const get = (url: string, token?: string) =>
    app.inject({ method: 'GET', url, headers: token ? bearer(token) : {} });

  beforeAll(async () => {
    ({ app, repositories } = await buildTestApp());
    await seedVideo(repositories, { id: PUBLIC_VIDEO, ownerId: SEEDED.userId, title: 'Open' });
    await seedVideo(repositories, {
      id: PRIVATE_VIDEO,
      ownerId: SEEDED.userId,
      title: 'Closed',
      visibility: 'private',
    });
    const today = new Date().toISOString().slice(0, 10);
    expectOk(
      await repositories.videoViews.applyBatch({
        batchId: 'seed',
        counts: [{ videoId: PUBLIC_VIDEO, viewDate: today, views: 5, watchSeconds: 50 }],
        retention: [],
        hourly: [],
        devices: [{ videoId: PUBLIC_VIDEO, viewDate: today, device: 'mobile', views: 3 }],
        shareLinks: [],
        experiments: [],
        playlists: [],
        contentLinks: [],
      })
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it("serves the owner's video analytics for the requested range", async () => {
    const res = await get(`/v1/creator/videos/${PUBLIC_VIDEO}/analytics?range=7d`, TOKENS.user);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ videoId: PUBLIC_VIDEO, range: '7d', rangeViews: 5 });
    expect(res.json().timeline).toHaveLength(7);
  });

  it("serves the owner's retention curve", async () => {
    expectOk(
      await repositories.videoViews.applyBatch({
        batchId: 'retention',
        counts: [],
        retention: [
          { videoId: PUBLIC_VIDEO, percent: 0, viewers: 100 },
          { videoId: PUBLIC_VIDEO, percent: 50, viewers: 78 },
        ],
        hourly: [],
        devices: [],
        shareLinks: [],
        experiments: [],
        playlists: [],
        contentLinks: [],
      })
    );

    const res = await get(`/v1/creator/videos/${PUBLIC_VIDEO}/retention`, TOKENS.user);

    expect(res.statusCode).toBe(200);
    expect(res.json().curve).toEqual(
      expect.arrayContaining([
        { percent: 0, viewers: 100 },
        { percent: 50, viewers: 78 },
      ])
    );
  });

  it('refuses an anonymous retention read with 401 and a stranger with 403', async () => {
    const url = `/v1/creator/videos/${PUBLIC_VIDEO}/retention`;

    expect((await get(url)).statusCode).toBe(401);
    expect((await get(url, TOKENS.otherUser)).statusCode).toBe(403);
  });

  it("serves the owner's device split for the requested range, shares summing to one", async () => {
    const res = await get(`/v1/creator/videos/${PUBLIC_VIDEO}/audience?range=7d`, TOKENS.user);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      videoId: PUBLIC_VIDEO,
      range: '7d',
      devices: [{ device: 'mobile', views: 3, share: 1 }],
    });
  });

  it("serves the owner's first week with no envelope while the channel has fewer than three earlier videos", async () => {
    const res = await get(`/v1/creator/videos/${PUBLIC_VIDEO}/benchmark`, TOKENS.user);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ videoId: PUBLIC_VIDEO, peerCount: 0 });
    expect(res.json().days).toHaveLength(7);
    expect(res.json().days[0]).toMatchObject({ day: 0, p25: null, median: null, p75: null });
  });

  it.each(['audience', 'benchmark'])(
    'answers the %s of a video like its analytics',
    async (leaf) => {
      const url = (videoId: string) => `/v1/creator/videos/${videoId}/${leaf}`;

      expect((await get(url(PUBLIC_VIDEO))).statusCode).toBe(401);
      expect((await get(url(PUBLIC_VIDEO), TOKENS.otherUser)).statusCode).toBe(403);
      expect((await get(url(PRIVATE_VIDEO), TOKENS.otherUser)).statusCode).toBe(404);
      expect((await get(url(ABSENT_VIDEO), TOKENS.otherUser)).statusCode).toBe(404);
    }
  );

  it('serves the device split over a lifetime', async () => {
    const res = await get(
      `/v1/creator/videos/${PUBLIC_VIDEO}/audience?range=lifetime`,
      TOKENS.user
    );

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ videoId: PUBLIC_VIDEO, range: 'lifetime' });
  });

  it('refuses an audience range outside the ones offered with 400', async () => {
    const res = await get(`/v1/creator/videos/${PUBLIC_VIDEO}/audience?range=365d`, TOKENS.user);

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe(ErrorCodes.VALIDATION_FAILED);
  });

  it("serves the caller's channel analytics over a lifetime, with no previous period", async () => {
    const res = await get('/v1/creator/channel/analytics?range=lifetime', TOKENS.user);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ range: 'lifetime', rangeViews: 5, previous: null });
    expect(res.json().hourly).toHaveLength(48);
  });

  it("serves the caller's channel analytics over the default range", async () => {
    const res = await get('/v1/creator/channel/analytics', TOKENS.user);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ range: '30d', totalViews: 5, videoCount: 2 });
    expect(res.json().topVideos).toEqual([
      { videoId: PUBLIC_VIDEO, title: 'Open', views: 5, totalViews: 5 },
    ]);
  });

  it.each([`/v1/creator/videos/${PUBLIC_VIDEO}/analytics`, '/v1/creator/channel/analytics'])(
    'refuses an anonymous GET %s with 401',
    async (url) => {
      const res = await get(url);

      expect(res.statusCode).toBe(401);
      expect(res.json().code).toBe(ErrorCodes.UNAUTHORIZED);
    }
  );

  it.each([
    { scenario: 'a public video they do not own', videoId: PUBLIC_VIDEO, status: 403 },
    { scenario: 'a private video they cannot see', videoId: PRIVATE_VIDEO, status: 404 },
    { scenario: 'an absent video', videoId: ABSENT_VIDEO, status: 404 },
  ])('answers a stranger asking about $scenario with $status', async ({ videoId, status }) => {
    const res = await get(`/v1/creator/videos/${videoId}/analytics`, TOKENS.otherUser);

    expect(res.statusCode).toBe(status);
  });

  it('refuses a range outside the ones offered with 400', async () => {
    const res = await get('/v1/creator/channel/analytics?range=365d', TOKENS.user);

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe(ErrorCodes.VALIDATION_FAILED);
  });
});
