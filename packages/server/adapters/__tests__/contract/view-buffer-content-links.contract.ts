import { randomUUID } from 'node:crypto';
import { expectOk } from '@kit/testing/result';
import type { ViewBatch } from '@vp/domain';
import { ACCESS_DAY, ACCESS_NEXT_DAY } from './access-fixtures';
import type { MakeViewBufferSubject, ViewBufferSubject } from './view-buffer.contract';

export function describeViewBufferContentLinkContract(makeSubject: MakeViewBufferSubject): void {
  describe('ViewBuffer content link contract', () => {
    let subject: ViewBufferSubject;
    let linkId: string;

    beforeAll(async () => {
      subject = await makeSubject();
    });

    afterAll(async () => {
      await subject.close();
    });

    const drain = async (): Promise<ViewBatch | null> => {
      const batch = expectOk(await subject.buffer.snapshot(randomUUID()));
      if (batch) expectOk(await subject.buffer.release(batch.batchId));
      return batch;
    };

    beforeEach(async () => {
      linkId = randomUUID();
      await drain();
      await drain();
    });

    it('adds each event to its link and day, the watch seconds by their amount', async () => {
      expectOk(
        await subject.buffer.recordContentLinkEvents([
          { linkId, viewDate: ACCESS_DAY, measure: 'impressions', amount: 1 },
          { linkId, viewDate: ACCESS_DAY, measure: 'impressions', amount: 1 },
          { linkId, viewDate: ACCESS_DAY, measure: 'clicks', amount: 1 },
          { linkId, viewDate: ACCESS_DAY, measure: 'watch', amount: 40 },
          { linkId, viewDate: ACCESS_NEXT_DAY, measure: 'clicks', amount: 1 },
        ])
      );

      const batch = await drain();

      expect(batch?.contentLinks).toEqual(
        expect.arrayContaining([
          { linkId, viewDate: ACCESS_DAY, impressions: 2, clicks: 1, watchSeconds: 40 },
          { linkId, viewDate: ACCESS_NEXT_DAY, impressions: 0, clicks: 1, watchSeconds: 0 },
        ])
      );
      expect(batch?.contentLinks).toHaveLength(2);
    });

    it('leaves the other counts of the batch alone and drains once', async () => {
      expectOk(
        await subject.buffer.recordContentLinkEvents([
          { linkId, viewDate: ACCESS_DAY, measure: 'clicks', amount: 1 },
        ])
      );

      const batch = await drain();

      expect([batch?.counts, batch?.shareLinks, batch?.playlists]).toEqual([[], [], []]);
      expect(await drain()).toBeNull();
    });
  });
}
