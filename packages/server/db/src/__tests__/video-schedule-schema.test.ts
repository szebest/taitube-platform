import { getTableConfig } from 'drizzle-orm/pg-core';
import { videoPublishSchedules } from '../video-schedule-schema';
import { referenceFrom } from './foreign-key';

describe('db: video schedule schema', () => {
  it.each([
    { scenario: 'a purged video takes its schedule', column: 'video_id', target: 'videos' },
    { scenario: 'a deleted creator takes their schedule', column: 'created_by', target: 'users' },
  ])('$scenario', ({ column, target }) => {
    expect(referenceFrom(videoPublishSchedules, column)).toEqual({
      table: target,
      onDelete: 'cascade',
    });
  });

  it('guards the target, the status and the reason in the database', () => {
    expect(getTableConfig(videoPublishSchedules).checks.map(({ name }) => name)).toEqual([
      'video_publish_schedules_target_check',
      'video_publish_schedules_status_check',
      'video_publish_schedules_reason_check',
    ]);
  });

  it('scans only the schedules still waiting for their time', () => {
    const due = getTableConfig(videoPublishSchedules).indexes.find(
      (index) => index.config.name === 'video_publish_schedules_due_idx'
    );

    expect(due?.config.where).toBeDefined();
  });
});
