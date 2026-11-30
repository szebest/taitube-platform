import type { Result } from '@kit/result';
import type {
  NewPlaylistInput,
  OwnedPlaylist,
  Playlist,
  PlaylistDetail,
  PlaylistPatch,
  PositionWrite,
  PublicPlaylist,
  ReorderSlot,
} from '@vp/domain';
import type { DatabaseUnavailable } from '@vp/error-codes';
import type { UserContext } from '@vp/permission-rules';

export type AddPlaylistItemOutcome = 'added' | 'present' | 'playlist-missing' | 'video-missing';

export interface NewPlaylistItem {
  id: string;
  videoId: string;
}

export interface ListPublicPlaylistsOptions {
  cursor: { updatedAt: Date; id: string } | null;
  limit: number;
}

/** Decides the position writes from the slots as they stand inside the write transaction. */
export type ReorderPlan<F> = (slots: readonly ReorderSlot[]) => Result<PositionWrite[], F>;

/**
 * `findById` is unscoped, for write decisions; every read a caller sees goes through the viewer's
 * read scope, so a private playlist and a video the viewer may not watch never reach them.
 * Item writes lock the playlist row, so concurrent appends and reorders serialise.
 */
export interface PlaylistRepositoryPort {
  create(input: NewPlaylistInput): Promise<Result<Playlist, DatabaseUnavailable>>;
  /** Idempotent: an owner who already has their Watch Later keeps it. */
  provisionWatchLater(input: {
    id: string;
    ownerId: string;
  }): Promise<Result<void, DatabaseUnavailable>>;
  findById(id: string): Promise<Result<Playlist | null, DatabaseUnavailable>>;
  findDetail(
    id: string,
    viewer: UserContext | null
  ): Promise<Result<PlaylistDetail | null, DatabaseUnavailable>>;
  /** Watch Later first, then the most recently changed. */
  listOwned(
    owner: UserContext,
    videoId: string | null
  ): Promise<Result<OwnedPlaylist[], DatabaseUnavailable>>;
  /**
   * One owner's public playlists, most recently changed first, as an anonymous visitor sees them:
   * `videoCount` and `posterKeys` leave out what that visitor may not watch. Up to `limit + 1` rows.
   */
  listPublicByOwner(
    ownerId: string,
    options: ListPublicPlaylistsOptions
  ): Promise<Result<PublicPlaylist[], DatabaseUnavailable>>;
  /** Every item's video id and owner, whether or not any viewer may watch it. */
  listItemOwners(
    playlistId: string
  ): Promise<Result<{ id: string; ownerId: string }[], DatabaseUnavailable>>;
  update(id: string, patch: PlaylistPatch): Promise<Result<Playlist | null, DatabaseUnavailable>>;
  /** Never removes a system playlist; answers whether a row went. */
  remove(id: string): Promise<Result<boolean, DatabaseUnavailable>>;
  /** Appends after the last item; adding a video the playlist holds is `present`, not an error. */
  addItem(
    playlistId: string,
    item: NewPlaylistItem
  ): Promise<Result<AddPlaylistItemOutcome, DatabaseUnavailable>>;
  removeItem(playlistId: string, videoId: string): Promise<Result<boolean, DatabaseUnavailable>>;
  /**
   * Hands the plan every slot, flagged `hidden` where the viewer may not watch the video. Answers
   * false, and writes nothing, when the playlist is gone.
   */
  reorder<F>(
    playlistId: string,
    viewer: UserContext,
    plan: ReorderPlan<F>
  ): Promise<Result<boolean, DatabaseUnavailable | F>>;
}
