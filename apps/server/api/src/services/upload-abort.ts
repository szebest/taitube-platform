import { type Result, err, isErr, map } from '@kit/result';
import { type UploadOpenFailure, decideUploadOpen, uploadNotOpen } from '@vp/domain-rules';
import type { DatabaseUnavailable, StorageUnavailable } from '@vp/error-codes';
import type { UserContext } from '@vp/permission-rules';
import {
  type LoadOwnedUploadFailure,
  type UploadContext,
  closeUpload,
  loadOwnedUpload,
} from './upload-context';

export type AbortUploadFailure =
  | LoadOwnedUploadFailure
  | UploadOpenFailure
  | StorageUnavailable
  | DatabaseUnavailable;

/**
 * Aborts an in-flight upload, cancels the multipart session or removes the
 * single object, and abandons the video it was started for.
 */
export async function abortUpload(
  ctx: UploadContext,
  user: UserContext,
  uploadId: string
): Promise<Result<void, AbortUploadFailure>> {
  const owned = await loadOwnedUpload(ctx, user, uploadId, 'abort this upload');
  if (isErr(owned)) return owned;

  const { upload, video } = owned.value;
  const open = decideUploadOpen({ upload, now: new Date() });
  if (isErr(open)) return open;

  if (upload.strategy === 'multipart' && upload.multipartUploadId) {
    const aborted = await ctx.multipart.abortMultipartUpload(
      ctx.rawBucket,
      video.sourceKey,
      upload.multipartUploadId
    );
    if (isErr(aborted)) return aborted;

    const assembled = await ctx.storage.headObject(ctx.rawBucket, video.sourceKey);
    if (isErr(assembled)) return assembled;
    if (assembled.value) return err(uploadNotOpen(upload.id, 'ASSEMBLED'));
  } else {
    const removed = await ctx.storage.deleteObject(ctx.rawBucket, video.sourceKey);
    if (isErr(removed)) return removed;
  }

  const aborted = await closeUpload(ctx, uploadId, 'ABORTED');
  if (isErr(aborted)) return aborted;

  return map(
    await ctx.videos.transition({
      videoId: video.id,
      edge: 'abort',
      eventPayload: { uploadId, strategy: upload.strategy },
    }),
    () => undefined
  );
}
