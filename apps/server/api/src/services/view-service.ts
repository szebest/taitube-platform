import { type Result, isErr, ok } from '@kit/result';
import type { ViewReceipt, ViewTelemetryInput } from '@vp/api-contracts';
import type { ViewBufferPort, ViewRecordOutcome } from '@vp/core/ports';
import { viewBucketsOf } from '@vp/domain';
import { type ViewLimits, qualifyView } from '@vp/input-rules';
import type { UserContext } from '@vp/permission-rules';
import type { PipelineMetrics } from '@vp/pipeline-metrics';

export interface ViewServiceDeps {
  viewBuffer: ViewBufferPort;
  metrics: PipelineMetrics;
  limits: ViewLimits;
  now: () => number;
}

export interface RecordViewInput {
  videoId: string;
  viewer: UserContext | null;
  telemetry: ViewTelemetryInput;
}

type RecordOutcome = ViewRecordOutcome | 'discarded';

/**
 * Takes playback beacons without a database connection. Nothing here fails a beacon: a view that
 * does not qualify, repeats, or finds the buffer unreachable is still accepted, because a player
 * that retries on an error would only send it again.
 */
export class ViewService {
  constructor(private readonly deps: ViewServiceDeps) {}

  async record(input: RecordViewInput): Promise<Result<ViewReceipt, never>> {
    const outcome = await this.outcomeOf(input);
    this.deps.metrics.viewsRecorded.inc({ outcome });
    return ok({ videoId: input.videoId });
  }

  private async outcomeOf(input: RecordViewInput): Promise<RecordOutcome> {
    const qualified = qualifyView(input.telemetry, this.deps.limits);
    if (isErr(qualified)) return 'discarded';

    const recorded = await this.deps.viewBuffer.record({
      videoId: input.videoId,
      viewerId: input.viewer?.id ?? qualified.value.sessionId,
      ...viewBucketsOf(new Date(this.deps.now())),
    });
    return isErr(recorded) ? 'dropped' : recorded.value;
  }
}
