import { expectErr, expectOk } from '@kit/testing/result';
import { InMemoryRepositories, InMemoryStorageClient } from '@vp/adapters/in-memory';
import { ErrorCodes } from '@vp/error-codes';
import type { UserContext } from '@vp/permission-rules';
import type { UploadContext } from '../upload-context';
import { UploadService } from '../upload-service';
import { ownerActing, uploadContext } from './service-deps';

const OWNER: UserContext = { id: '00000000-0000-7000-8000-00000000c001', role: 'CREATOR' };
const OWNER_ACTING = ownerActing(OWNER.id, '00000000-0000-7000-8000-00000000c0c1');
const MB = 1024 * 1024;

describe('apps/server/api/services: abort upload', () => {
  let repositories: InMemoryRepositories;
  let storage: InMemoryStorageClient;
  let service: UploadService;

  const build = (overrides: Partial<UploadContext> = {}) =>
    new UploadService(uploadContext(repositories, storage, overrides));

  beforeEach(() => {
    repositories = new InMemoryRepositories();
    storage = new InMemoryStorageClient();
    service = build();
  });

  const start = (sizeBytes: number) =>
    service.initiate(OWNER, OWNER_ACTING, {
      filename: 'clip.mp4',
      sizeBytes,
      contentType: 'video/mp4',
    });

  it.each([
    ['a single PUT upload', MB],
    ['a multipart upload', 50 * MB],
  ])('abandons the video behind %s', async (_label, sizeBytes) => {
    const { uploadId, videoId } = expectOk(await start(sizeBytes));

    expectOk(await service.abort(OWNER, uploadId));

    expect(expectOk(await repositories.videos.findById(videoId))).toMatchObject({
      status: 'ABANDONED',
    });
    expect(expectOk(await repositories.uploads.findById(uploadId))).toMatchObject({
      status: 'ABORTED',
    });
  });

  it('records the abort as a video event', async () => {
    const { uploadId, videoId } = expectOk(await start(MB));

    expectOk(await service.abort(OWNER, uploadId));

    const events = expectOk(await repositories.events.findByVideoId(videoId));
    expect(events.find((event) => event.type === 'upload.aborted')?.payload).toMatchObject({
      uploadId,
      strategy: 'single',
    });
  });

  it('refuses to abort an upload a completion closed while its object was removed', async () => {
    const { uploadId, videoId } = expectOk(await start(MB));
    const remove = storage.deleteObject.bind(storage);
    vi.spyOn(storage, 'deleteObject').mockImplementation(async (bucket, key) => {
      await repositories.uploads.updateStatus(uploadId, 'COMPLETED');
      return remove(bucket, key);
    });

    expect(expectErr(await service.abort(OWNER, uploadId)).code).toBe(ErrorCodes.UPLOAD_NOT_OPEN);
    expect(expectOk(await repositories.uploads.findById(uploadId))?.status).toBe('COMPLETED');
    expect(expectOk(await repositories.videos.findById(videoId))?.status).toBe('UPLOADING');
  });

  it('refuses to abandon a multipart upload whose object storage already assembled', async () => {
    const { uploadId, videoId } = expectOk(await start(50 * MB));
    const video = expectOk(await repositories.videos.findById(videoId));
    await storage.uploadObject({
      bucket: 'raw',
      key: video?.sourceKey ?? '',
      body: Buffer.alloc(1),
      contentType: 'video/mp4',
    });

    expect(expectErr(await service.abort(OWNER, uploadId)).code).toBe(ErrorCodes.UPLOAD_NOT_OPEN);
    expect(expectOk(await repositories.videos.findById(videoId))).toMatchObject({
      status: 'UPLOADING',
    });
    expect(expectOk(await repositories.uploads.findById(uploadId))).toMatchObject({
      status: 'OPEN',
    });
  });

  it('reports an unknown upload as not found', async () => {
    expect(expectErr(await service.abort(OWNER, 'missing')).code).toBe(ErrorCodes.VIDEO_NOT_FOUND);
  });

  it('refuses a second abort of the same upload', async () => {
    const { uploadId } = expectOk(await start(MB));
    expectOk(await service.abort(OWNER, uploadId));

    expect(expectErr(await service.abort(OWNER, uploadId)).code).toBe(ErrorCodes.UPLOAD_NOT_OPEN);
  });

  it('refuses an upload whose session has expired', async () => {
    const { uploadId } = expectOk(
      await build({ uploadSessionTtlSeconds: 0 }).initiate(OWNER, OWNER_ACTING, {
        filename: 'clip.mp4',
        sizeBytes: MB,
        contentType: 'video/mp4',
      })
    );

    expect(expectErr(await service.abort(OWNER, uploadId)).code).toBe(ErrorCodes.UPLOAD_EXPIRED);
  });
});
