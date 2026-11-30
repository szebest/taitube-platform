import { expectOk } from '@kit/testing/result';
import { inMemorySubject } from '../../../__tests__/contract/subjects';
import { describeVideoPublishScheduleRepositoryContract } from '../../../__tests__/contract/video-publish-schedule-repository.contract';
import { InMemoryOutboxRepository } from '../in-memory-outbox-repository';
import { InMemoryVideoPublishScheduleRepository } from '../in-memory-video-publish-schedule-repository';

describeVideoPublishScheduleRepositoryContract(inMemorySubject);

describe('InMemoryVideoPublishScheduleRepository', () => {
  it('clears the schedules it holds', async () => {
    const schedules = new InMemoryVideoPublishScheduleRepository(new InMemoryOutboxRepository());
    expectOk(
      await schedules.set({
        videoId: 'video-1',
        publishAt: new Date(),
        targetVisibility: 'public',
        createdBy: 'user-1',
      })
    );

    schedules.clear();

    expect(expectOk(await schedules.findByVideoIds(['video-1']))).toEqual([]);
  });
});
