import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { Container, DisposeFailed } from '@kit/composition';
import type { Logger } from '@kit/logger';
import { isErr } from '@kit/result';
import { Adapters, registerAdapters } from '@vp/adapters/composition';
import type { AppConfig } from '@vp/env-schema';
import fastify, { type FastifyBaseLogger, type FastifyInstance, LogController } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { type AdapterOverrides, overrideAdapters } from './composition/adapter-set';
import { registerOpenApi } from './composition/openapi';
import { Services, registerServices, resolveBackground } from './composition/services.module';
import { registerAccessLog } from './plugins/access-log';
import { registerAuth } from './plugins/auth';
import {
  problemClientErrorHandler,
  problemFrameworkErrorHandler,
  rateLimitProblem,
  registerErrorHandler,
} from './plugins/errors';
import { registerHttpMetricsPlugin } from './plugins/http-metrics';
import { requestIdFrom } from './plugins/request-id';
import { registerRequestSpan } from './plugins/request-span';
import { routesFor } from './routes/index';

export * from './composition/adapter-set';
export * from './composition/services.module';
export * from './services/index';

const CORS_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** Chromium caps a cached preflight at two hours, so a longer value buys nothing. */
const CORS_PREFLIGHT_MAX_AGE_SECONDS = 7200;

export interface BuildAppOptions {
  config: AppConfig;
  adapters?: AdapterOverrides;
  /** The one the configuration's log level would build, unless a spec reads the lines back. */
  logger?: Logger;
}

export interface ComposedApp {
  app: FastifyInstance;
  container: Container;
}

/**
 * Resolves the graph and registers every route, and starts nothing: `container.start()` is the
 * caller's to make, so a test that builds the app opens no subscription and leaves no timer.
 */
export async function composeApp(options: BuildAppOptions): Promise<ComposedApp> {
  const { config } = options;
  const container = overrideAdapters(
    await registerAdapters(new Container(), config),
    options.adapters
  );
  registerServices(container);
  if (options.logger) container.override(Services.Logger, options.logger);
  resolveBackground(container);
  const services = container.get(Services.ServiceSet);
  const loggerInstance: FastifyBaseLogger = container.get(Services.Logger);

  const app = fastify({
    loggerInstance,
    logController: new LogController({ disableRequestLogging: true }),
    genReqId: (request) => requestIdFrom(request.headers),
    trustProxy: [...config.http.trustProxy],
    bodyLimit: config.http.bodyLimitBytes,
    frameworkErrors: problemFrameworkErrorHandler(config.http.corsOrigins),
    clientErrorHandler: problemClientErrorHandler,
  });
  app.decorate('services', services);
  app.decorate('config', config);

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin: [...config.http.corsOrigins],
    methods: CORS_METHODS,
    maxAge: CORS_PREFLIGHT_MAX_AGE_SECONDS,
  });
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (req) => rateLimitProblem(req.url),
  });

  await app.register(websocket, {
    options: { maxPayload: config.live.chat.maxFrameBytes },
  });

  registerErrorHandler(app);
  await app.register(registerRequestSpan);
  await app.register(registerAccessLog);

  await app.register(registerAuth, {
    identity: container.get(Services.RequestIdentity),
    verifier: container.get(Adapters.TokenVerifier),
    auth: config.auth,
    guestSessions: container.get(Adapters.PartyGuestSessions),
    partyCredentialTtlSeconds: config.watchParties.guestCredentialTtlSeconds,
  });
  await app.register(registerHttpMetricsPlugin, { metrics: container.get(Adapters.Metrics) });
  await registerOpenApi(app);

  for (const routes of routesFor(config.auth)) {
    await app.register(routes);
  }

  app.addHook('onClose', async () => {
    const disposed = await container.dispose();
    if (isErr(disposed)) throw new DisposeFailed(disposed.error);
  });

  return { app, container };
}
