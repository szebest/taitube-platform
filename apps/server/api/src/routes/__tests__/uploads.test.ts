import { mintToken } from '@kit/dev-token';
import { inProcessAppConfig } from '@vp/env-schema';
import { ErrorCodes } from '@vp/error-codes';
import type { FastifyInstance } from 'fastify';
import { TOKENS, bearer, buildTestApp } from '../../__tests__/test-app';

const ABSENT_UPLOAD = '018f0000-0000-7000-8000-0000000000ff';
const SPENDER = '00000000-0000-7000-8000-0000000005e7';
const START = { filename: 'clip.mp4', sizeBytes: 1024, contentType: 'video/mp4' };

describe('upload routes', () => {
  let app: FastifyInstance;
  const auth = bearer(TOKENS.user);

  beforeAll(async () => {
    ({ app } = await buildTestApp({
      config: inProcessAppConfig({ limits: { uploadRateLimitMax: 2 } }),
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    { method: 'POST' as const, url: '/v1/uploads', payload: START },
    { method: 'GET' as const, url: `/v1/uploads/${ABSENT_UPLOAD}`, payload: undefined },
    { method: 'POST' as const, url: `/v1/uploads/${ABSENT_UPLOAD}/parts`, payload: undefined },
    { method: 'POST' as const, url: `/v1/uploads/${ABSENT_UPLOAD}/complete`, payload: {} },
    { method: 'DELETE' as const, url: `/v1/uploads/${ABSENT_UPLOAD}`, payload: undefined },
  ])('refuses an anonymous $method $url with 401', async ({ method, url, payload }) => {
    const res = await app.inject({ method, url, ...(payload ? { payload } : {}) });

    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe(ErrorCodes.UNAUTHORIZED);
  });

  it('starts an upload with 201 and a presigned single URL', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/uploads',
      headers: auth,
      payload: START,
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ strategy: 'single' });
    expect(res.json().singleUrl).toContain(res.json().videoId);
  });

  it.each([
    {
      failure: 'a body missing its filename',
      caller: '00000000-0000-7000-8000-0000000005f1',
      payload: { sizeBytes: 1024, contentType: 'video/mp4' },
      status: 400,
    },
    {
      failure: 'an unsupported content type',
      caller: '00000000-0000-7000-8000-0000000005f2',
      payload: { ...START, contentType: 'application/pdf' },
      status: 422,
      code: ErrorCodes.UNSUPPORTED_CONTENT_TYPE,
    },
    {
      failure: 'a title over the rule limit',
      caller: '00000000-0000-7000-8000-0000000005f3',
      payload: { ...START, title: 'a'.repeat(256) },
      status: 422,
      code: ErrorCodes.VALIDATION_FAILED,
    },
  ])('answers $failure with $status', async ({ caller, payload, status, code }) => {
    const headers = bearer(mintToken({ sub: caller, role: 'user', ttl: '1h' }));
    const res = await app.inject({ method: 'POST', url: '/v1/uploads', headers, payload });

    expect(res.statusCode).toBe(status);
    if (code) expect(res.json().code).toBe(code);
  });

  it('answers 429 once the configured start rate is spent', async () => {
    const spender = bearer(mintToken({ sub: SPENDER, role: 'user', ttl: '1h' }));
    const start = () =>
      app.inject({ method: 'POST', url: '/v1/uploads', headers: spender, payload: START });
    await start();
    await start();

    const res = await start();

    expect(res.statusCode).toBe(429);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json().code).toBe(ErrorCodes.RATE_LIMITED);
  });

  it('answers 400 on an upload id that is not a UUID', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/uploads/not-a-uuid', headers: auth });

    expect(res.statusCode).toBe(400);
  });

  it('answers 404 for an upload that does not exist', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/v1/uploads/${ABSENT_UPLOAD}`,
      headers: auth,
    });

    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe(ErrorCodes.VIDEO_NOT_FOUND);
  });

  it.each([
    {
      body: 'no body under a JSON content type',
      contentType: 'application/json',
      payload: undefined,
      status: 400,
    },
    {
      body: 'a body in an unsupported media type',
      contentType: 'text/csv',
      payload: 'a,b',
      status: 415,
    },
  ])(
    'answers $status problem+json for $body on complete',
    async ({ contentType, payload, status }) => {
      const res = await app.inject({
        method: 'POST',
        url: `/v1/uploads/${ABSENT_UPLOAD}/complete`,
        headers: { ...auth, 'content-type': contentType },
        payload,
      });

      expect(res.statusCode).toBe(status);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.json()).toMatchObject({ status });
    }
  );
});
