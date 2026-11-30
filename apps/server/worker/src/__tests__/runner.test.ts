import { LogContext, createLogger } from '@kit/logger';
import { err } from '@kit/result';
import { expectOk } from '@kit/testing/result';
import { InMemoryJobQueue, InMemoryRepositories } from '@vp/adapters/in-memory';
import { inProcessAppConfig } from '@vp/env-schema';
import { queueUnavailable } from '@vp/error-codes';
import { mediaTools } from '@vp/ffmpeg';
import { fingerprintTools } from '@vp/fingerprint';
import { speechTools } from '@vp/whisper';
import { type WorkerRunnerOptions, composeWorker } from '../runner';

const logger = createLogger({ format: 'json', service: 'runner-test', level: 'silent' });
const collaborators = {
  logger,
  logContext: new LogContext(),
  media: mediaTools,
  speech: speechTools,
  fingerprint: fingerprintTools,
  workerId: 'runner-spec',
};

async function started(options: WorkerRunnerOptions) {
  const runner = await composeWorker(options);
  expectOk(await runner.start());
  return runner;
}

describe('apps/server/worker: composeWorker', () => {
  it('consumes the configured stage over the in-memory family', async () => {
    const runner = await started({
      config: inProcessAppConfig({ worker: { stage: 'package' } }),
      ...collaborators,
    });

    expect(runner.worker.name).toBe('package');
    expect(runner.outboxRelay).toBeUndefined();
    await runner.close();
  });

  it('consumes the queue a caller hands it, and leaves that queue to the caller', async () => {
    const jobQueue = new InMemoryJobQueue('probe');
    const close = vi.spyOn(jobQueue, 'close');

    const runner = await started({
      config: inProcessAppConfig({ worker: { stage: 'probe' } }),
      adapters: { jobQueue, repositories: new InMemoryRepositories() },
      ...collaborators,
    });
    await runner.close();

    expect(runner.queue).toBe(jobQueue);
    expect(close).not.toHaveBeenCalled();
  });

  it('rejects its close, naming the disposer that failed', async () => {
    const runner = await started({
      config: inProcessAppConfig({ worker: { stage: 'package' } }),
      ...collaborators,
    });
    vi.spyOn(runner.queue, 'close').mockResolvedValue(err(queueUnavailable('close', 'gone')));

    await expect(runner.close()).rejects.toThrow('disposers failed: QueueRegistry');
  });

  it('starts the outbox relay for housekeeping and stops it on close', async () => {
    const runner = await started({
      config: inProcessAppConfig({
        worker: { stage: 'housekeeping' },
        housekeeping: { outboxRelayIntervalMs: 60_000 },
      }),
      ...collaborators,
    });

    expect(runner.outboxRelay?.isRunning()).toBe(true);
    await runner.close();
    expect(runner.outboxRelay?.isRunning()).toBe(false);
  });

  it('names nothing still being disposed once it has closed', async () => {
    const runner = await started({ config: inProcessAppConfig(), ...collaborators });

    await runner.close();

    expect(runner.disposing()).toBeUndefined();
  });
});
