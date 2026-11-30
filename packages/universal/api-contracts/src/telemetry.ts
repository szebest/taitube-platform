import { MS_PER_MINUTE } from '@kit/primitives/time';
import { ErrorCodes } from '@vp/error-codes';
import { z } from 'zod';
import { defineEndpoint } from './endpoint';

const TELEMETRY_APPS = ['web', 'studio'] as const;

const WEB_VITAL_NAMES = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB', 'LONG_TASKS'] as const;

/** Five vitals per page, each reported again after a back-forward cache restore, with room to spare. */
export const MAX_WEB_VITALS_PER_BATCH = 32;

const MAX_ROUTE_ID_LENGTH = 128;

/** A TanStack Router route id: a path pattern such as `/watch/$videoId`, or `__root__`. */
const RouteIdSchema = z
  .string()
  .min(1)
  .max(MAX_ROUTE_ID_LENGTH)
  .regex(/^[\w$./(){}-]+$/)
  .describe('Route id of the page the browser measured, never its URL');

/** A `data-slot` of the kit, such as `install-prompt`: a name from a closed set, never user text. */
const ShiftSourceSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,63}$/)
  .describe('The data-slot of the element that moved most in the layout shift; CLS only');

const WebVitalSchema = z.object({
  name: z.enum(WEB_VITAL_NAMES),
  value: z
    .number()
    .nonnegative()
    .max(10 * MS_PER_MINUTE)
    .describe(
      'What the browser reported: milliseconds, or the unitless layout shift score for CLS; for LONG_TASKS the milliseconds of every task over 50 ms the page ran'
    ),
  route: RouteIdSchema,
  source: ShiftSourceSchema.optional(),
});

const WebVitalsBatchSchema = z.object({
  app: z.enum(TELEMETRY_APPS).describe('The client app that measured the batch'),
  vitals: z.array(WebVitalSchema).min(1).max(MAX_WEB_VITALS_PER_BATCH),
});

export const recordWebVitals = defineEndpoint({
  method: 'POST',
  path: '/v1/telemetry/vitals',
  tag: 'Telemetry',
  summary: 'Record a batch of Core Web Vitals',
  description:
    'Real-user LCP, INP, CLS, FCP, TTFB and long-task time from the client apps, recorded as Prometheus histograms by app and route id, and the element a layout shift moved as a counter by slot. Also accepted as text/plain, which is what navigator.sendBeacon sends without a CORS preflight. A body over the limit is refused with 413, and more than 60 batches a minute from one address with 429.',
  anonymous: true,
  body: WebVitalsBatchSchema,
  status: 204,
  result: z.null().describe('Batch recorded'),
  errors: {
    400: [ErrorCodes.VALIDATION_FAILED],
    413: [ErrorCodes.VALIDATION_FAILED],
    429: [ErrorCodes.RATE_LIMITED],
  },
});

export type TelemetryApp = (typeof TELEMETRY_APPS)[number];
export type WebVital = z.infer<typeof WebVitalSchema>;
export type WebVitalsBatch = z.infer<typeof WebVitalsBatchSchema>;
