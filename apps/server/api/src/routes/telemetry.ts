import {
  recordImpressions,
  recordLinkEvents,
  recordPlayback,
  recordWebVitals,
} from '@vp/api-contracts';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { acceptBeaconBodies } from '../plugins/beacon-body';
import { contractSchema } from './contract-schema';
import { sendResult } from './send-result';

export async function telemetryRoutes(app: FastifyInstance): Promise<void> {
  const { webVitalsService, playbackTelemetryService } = app.services;
  const server = app.withTypeProvider<ZodTypeProvider>();

  acceptBeaconBodies(app);

  server.post(
    recordWebVitals.path,
    {
      bodyLimit: app.config.webVitals.bodyLimitBytes,
      config: { rateLimit: { max: app.config.webVitals.ratePerMinute, timeWindow: '1 minute' } },
      schema: {
        ...contractSchema(recordWebVitals),
        body: recordWebVitals.body,
      },
    },
    async (request, reply) =>
      sendResult(reply, request, webVitalsService.record(request.body), {
        status: recordWebVitals.status,
      })
  );

  server.post(
    recordPlayback.path,
    {
      bodyLimit: app.config.playbackTelemetry.bodyLimitBytes,
      config: {
        rateLimit: { max: app.config.playbackTelemetry.ratePerMinute, timeWindow: '1 minute' },
      },
      schema: {
        ...contractSchema(recordPlayback),
        body: recordPlayback.body,
      },
    },
    async (request, reply) =>
      sendResult(reply, request, await playbackTelemetryService.record(request.body), {
        status: recordPlayback.status,
      })
  );

  server.post(
    recordImpressions.path,
    {
      bodyLimit: app.config.playbackTelemetry.impressionsBodyLimitBytes,
      config: {
        rateLimit: { max: app.config.playbackTelemetry.ratePerMinute, timeWindow: '1 minute' },
      },
      schema: {
        ...contractSchema(recordImpressions),
        body: recordImpressions.body,
      },
    },
    async (request, reply) =>
      sendResult(reply, request, await playbackTelemetryService.recordImpressions(request.body), {
        status: recordImpressions.status,
      })
  );

  server.post(
    recordLinkEvents.path,
    {
      bodyLimit: app.config.playbackTelemetry.impressionsBodyLimitBytes,
      config: {
        rateLimit: { max: app.config.playbackTelemetry.ratePerMinute, timeWindow: '1 minute' },
      },
      schema: {
        ...contractSchema(recordLinkEvents),
        body: recordLinkEvents.body,
      },
    },
    async (request, reply) =>
      sendResult(reply, request, await playbackTelemetryService.recordLinkEvents(request.body), {
        status: recordLinkEvents.status,
      })
  );
}
