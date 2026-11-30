import { type Result, andThen, map } from '@kit/result';
import {
  DEFAULT_PLAYLIST_VISIBILITY,
  type PlaylistKind,
  type PlaylistVisibility,
} from '@vp/domain';
import {
  type InvalidPlaylistDetails,
  validatePlaylistDescription,
  validatePlaylistTitle,
} from '@vp/input-rules';
import { type UserContext, canCreatePlaylist } from '@vp/permission-rules';
import { type AuthorizationFailure, authorize } from '../authorize';

export interface CreatePlaylistInput {
  readonly actor: UserContext | null;
  readonly title: string;
  readonly description?: string;
  readonly visibility?: PlaylistVisibility;
  readonly kind?: PlaylistKind;
}

export interface PlaylistToCreate {
  readonly title: string;
  readonly description: string;
  readonly visibility: PlaylistVisibility;
  readonly kind: PlaylistKind;
}

export type CreatePlaylistFailure = AuthorizationFailure | InvalidPlaylistDetails;

export function decidePlaylistCreate(
  input: CreatePlaylistInput
): Result<PlaylistToCreate, CreatePlaylistFailure> {
  return andThen(
    authorize(input.actor, canCreatePlaylist({ user: input.actor }), {
      action: 'create',
      subject: 'Playlist',
    }),
    () =>
      andThen(validatePlaylistTitle(input.title), (title) =>
        map(validatePlaylistDescription(input.description ?? ''), (description) => ({
          title,
          description,
          visibility: input.visibility ?? DEFAULT_PLAYLIST_VISIBILITY,
          kind: input.kind ?? 'playlist',
        }))
      )
  );
}
