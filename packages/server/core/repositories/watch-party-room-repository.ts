import type { DatabaseUnavailable } from '@kit/errors';
import type { Result } from '@kit/result';
import type {
  Video,
  WatchPartyCloseReason,
  WatchPartyDiscoveryQuery,
  WatchPartyMember,
  WatchPartyPlayback,
  WatchPartyQueueItem,
  WatchPartyRoleRecord,
  WatchPartyRoom,
  WatchPartySettings,
  WatchPartySystemLine,
} from '@vp/domain';
import type { NewOutboxInput } from './outbox-repository';

/** A system line written in the transaction of its cause, so a reconnect replays it. */
export interface NewSystemLine {
  readonly id: string;
  readonly line: WatchPartySystemLine;
  readonly videoId: string | null;
  readonly positionMs: number | null;
  readonly createdAt: Date;
}

type NewWatchPartyRoom = Pick<
  WatchPartyRoom,
  | 'id'
  | 'ownerKey'
  | 'asChannelId'
  | 'passwordHash'
  | 'playback'
  | 'permissionsVersion'
  | 'createdAt'
> &
  WatchPartySettings;

export type NewWatchPartyMember = Omit<WatchPartyMember, 'leftAt'>;

export type NewWatchPartyQueueItem = Omit<
  WatchPartyQueueItem,
  'position' | 'playedAt' | 'removedAt'
>;

/** Everything a room starts with, written in one transaction. */
export interface WatchPartyRoomSeed {
  readonly room: NewWatchPartyRoom;
  readonly roles: readonly Omit<WatchPartyRoleRecord, 'roomId' | 'createdAt' | 'updatedAt'>[];
  readonly owner: NewWatchPartyMember;
  /** In play order; the first is the lobby's item. */
  readonly queue: readonly NewWatchPartyQueueItem[];
  /** Written to the outbox in the same transaction: the reminders of a scheduled room. */
  readonly reminders?: readonly NewOutboxInput[];
}

export type SettingsPatch = Partial<WatchPartySettings> & { readonly passwordHash?: string | null };

export type RoomWrite<T = WatchPartyRoom> =
  | { readonly type: 'applied'; readonly room: T }
  | { readonly type: 'stale'; readonly room: WatchPartyRoom }
  | { readonly type: 'missing' };

export interface PlaybackChange {
  /** Both fencing tokens the command saw: a newer state or a role change since makes it stale. */
  readonly expected: { readonly playbackVersion: number; readonly rolesVersion: number };
  readonly playback: WatchPartyPlayback;
  /** Set on an advance: the item the room moved off, now played. */
  readonly playedItemId?: string;
  readonly currentVideoId?: string | null;
  readonly line: NewSystemLine | null;
  readonly at: Date;
}

export interface OwnerTransfer {
  readonly fromKey: string;
  readonly toKey: string;
  readonly expectedRolesVersion: number;
  /** The previous owner holds Co-host from then on. */
  readonly cohostRoleId: string;
  readonly line: NewSystemLine;
  readonly at: Date;
}

/** The current video as a card shows it, with the category its filter reads. */
type DiscoverableVideo = Pick<
  Video,
  'id' | 'title' | 'durationMs' | 'customThumbnailKey' | 'posterKey' | 'categoryId'
>;

/** A room discovery lists, with what its cards, filters and sorts read that the room itself leaves out. */
export interface DiscoverableRoom {
  readonly room: WatchPartyRoom;
  readonly video: DiscoverableVideo | null;
  readonly trendScore: number;
}

export interface WatchPartyRoomRepositoryPort {
  create(seed: WatchPartyRoomSeed): Promise<Result<WatchPartyRoom, DatabaseUnavailable>>;
  findById(id: string): Promise<Result<WatchPartyRoom | null, DatabaseUnavailable>>;
  countOpenOwnedBy(ownerKey: string): Promise<Result<number, DatabaseUnavailable>>;
  /** The owner's open rooms, newest first. */
  listOpenOwnedBy(ownerKey: string): Promise<Result<WatchPartyRoom[], DatabaseUnavailable>>;
  /** Optimistic on `version`: a stale one is `stale` with the current room. */
  updateSettings(
    id: string,
    patch: SettingsPatch,
    expectedVersion: number,
    line: NewSystemLine | null,
    at: Date,
    /** Written to the outbox in the same transaction, and only when the patch applied. */
    reminders?: readonly NewOutboxInput[]
  ): Promise<Result<RoomWrite, DatabaseUnavailable>>;
  /** One compare-and-set on `playback_version` and `roles_version`; the phase column follows. */
  commitPlayback(
    id: string,
    change: PlaybackChange
  ): Promise<Result<RoomWrite, DatabaseUnavailable>>;
  /** `stale` when it was already closed, or when `onlyAtPlaybackVersion` is given and the clock has moved since. */
  close(
    id: string,
    reason: WatchPartyCloseReason,
    line: NewSystemLine | null,
    at: Date,
    onlyAtPlaybackVersion?: number
  ): Promise<Result<RoomWrite, DatabaseUnavailable>>;
  /**
   * Discovery's page: the open, public, visible rooms that match the filters, in the sort's order
   * after its position, up to `limit + 1` so the caller can tell a further page exists.
   */
  listDiscoverable(
    query: WatchPartyDiscoveryQuery
  ): Promise<Result<DiscoverableRoom[], DatabaseUnavailable>>;
  /** What discovery's text search reads; the caller builds it from the room, its owner and its video. */
  setSearchText(id: string, text: string): Promise<Result<void, DatabaseUnavailable>>;
  /** The count the poller and discovery read; `last_present_at` moves only while someone is there. */
  recordPresence(id: string, present: number, at: Date): Promise<Result<void, DatabaseUnavailable>>;
  transferOwner(
    id: string,
    transfer: OwnerTransfer
  ): Promise<Result<RoomWrite, DatabaseUnavailable>>;
  /**
   * Writes the upgraded built-in roles' permissions and the new registry version, only while the
   * room is still at `fromVersion`, so two pods loading it at once upgrade it once.
   */
  upgradeRoles(
    id: string,
    roles: readonly { readonly id: string; readonly permissions: readonly string[] }[],
    fromVersion: number,
    toVersion: number
  ): Promise<Result<boolean, DatabaseUnavailable>>;
}
