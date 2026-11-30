import type { DatabaseUnavailable } from '@kit/errors';
import type { Result } from '@kit/result';
import type {
  ChannelImageKind,
  ChannelImageUpload,
  ImageCrops,
  PostImageUrls,
  PostImageVariants,
  VariantImageKind,
} from '@vp/domain';

export interface NewChannelImageUpload {
  id: string;
  channelId: string;
  uploadedBy: string;
  kind: ChannelImageKind;
  contentType: string;
  sizeBytes: number;
}

export interface ChannelImageCompletion {
  width: number;
  height: number;
  crops: ImageCrops;
}

export interface ChannelImageCommit {
  upload: ChannelImageUpload;
  /** False when a newer version of the same image got there first: this upload is `superseded`. */
  applied: boolean;
}

/**
 * The files behind a channel's avatar, banner and post images and the versions they became. A version only
 * moves forward: committing one that is not newer than the channel's current version changes
 * nothing visible, so a retried or late job cannot bring an old image back. A post image has no
 * current version: every one of a channel's ready post images stays `ready` beside the others.
 */
export interface ChannelImageRepositoryPort {
  create(input: NewChannelImageUpload): Promise<Result<ChannelImageUpload, DatabaseUnavailable>>;
  findById(id: string): Promise<Result<ChannelImageUpload | null, DatabaseUnavailable>>;
  /**
   * `issued` to `queued`, with the dimensions and crops the job will cut and the next version of
   * this channel's kind. A second call for an upload already queued answers it unchanged, and
   * answers `null` for one that is missing or has moved on.
   */
  queue(
    id: string,
    completion: ChannelImageCompletion
  ): Promise<Result<ChannelImageUpload | null, DatabaseUnavailable>>;
  /**
   * One write: the upload becomes `ready`, the channel's version moves to it when it is newer and
   * its `avatarUrl` or `bannerUrl` becomes `defaultUrl`, the address of the variant that stands for
   * the image wherever only one is shown, and the uploader is told. A post image or a page image touches no channel
   * column: it becomes `ready` and keeps `variantUrls` for `findReadyImages`. Committing an
   * upload that is already `ready` or `superseded` repeats that outcome and writes nothing more.
   */
  commit(
    id: string,
    defaultUrl: string,
    variantUrls?: PostImageUrls
  ): Promise<Result<ChannelImageCommit | null, DatabaseUnavailable>>;
  /** The ready images of `kind` of the channel among `uploadIds`; an id that is not one is left out. */
  findReadyImages(
    kind: VariantImageKind,
    channelId: string,
    uploadIds: readonly string[]
  ): Promise<Result<PostImageVariants[], DatabaseUnavailable>>;
  /** The upload becomes `failed` and the uploader is told; the channel keeps its image. */
  fail(id: string, reason: string): Promise<Result<ChannelImageUpload | null, DatabaseUnavailable>>;
  /** Versions a newer one replaced, and files that never became one, oldest first. */
  listPurgeable(
    olderThan: Date,
    limit: number
  ): Promise<Result<ChannelImageUpload[], DatabaseUnavailable>>;
  markPurged(ids: readonly string[]): Promise<Result<void, DatabaseUnavailable>>;
}
