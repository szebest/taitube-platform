import type { Container } from '@kit/composition';
import { Adapters } from '@vp/adapters/composition';
import { PlaybackTelemetryService, WebVitalsService } from '../services/index';
import { Services } from './service-tokens';

export function registerTelemetryServices(c: Container): Container {
  return c
    .provide(
      Services.WebVitalsService,
      (c) =>
        new WebVitalsService({
          metrics: c.get(Adapters.Metrics),
          maxRoutesPerApp: c.get(Adapters.Config).webVitals.maxRoutesPerApp,
        })
    )
    .provide(
      Services.PlaybackTelemetryService,
      (c) =>
        new PlaybackTelemetryService({
          viewBuffer: c.get(Adapters.ViewBuffer),
          experiments: c.get(Adapters.Repositories).videoExperiments,
          shareLinks: c.get(Adapters.Repositories).shareLinks,
          contentLinks: c.get(Adapters.Repositories).contentLinks,
          metrics: c.get(Adapters.Metrics),
          limits: c.get(Adapters.Config).views,
          now: Date.now,
        })
    );
}
