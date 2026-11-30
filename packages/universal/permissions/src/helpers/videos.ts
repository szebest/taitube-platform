import { getUserPermissions } from '../ability';
import { toVideoSubject } from '../normalizers/index';
import type { ShareGrant, UserContext, VideoResource } from '../types/index';

export function canReadVideo({
  user,
  video,
  share = null,
}: {
  user: UserContext | null;
  video?: VideoResource;
  /** A live share link the caller holds; it grants `read` on its own video and on no other. */
  share?: ShareGrant | null;
}): boolean {
  const ability = getUserPermissions(user, share);
  const videoSubject = toVideoSubject(video);
  if (!videoSubject) {
    return ability.can('read', 'Video');
  }
  return ability.can('read', videoSubject);
}

export function canUpdateVideo({
  user,
  video,
  fields,
}: {
  user: UserContext | null;
  video?: VideoResource;
  fields?: string[];
}): boolean {
  if (!user) return false;
  const ability = getUserPermissions(user);
  if (!(video?.ownerId || video?.userId)) {
    return ability.can('manage', 'all');
  }
  const videoSubject = toVideoSubject(video);
  if (!videoSubject) return false;
  if (fields && fields.length > 0) {
    return fields.every((f) => ability.can('update', videoSubject, f));
  }
  return ability.can('update', videoSubject);
}

export function canScheduleVideo({
  user,
  video,
}: {
  user: UserContext | null;
  video?: VideoResource;
}): boolean {
  if (!user) return false;
  const videoSubject = toVideoSubject(video);
  return getUserPermissions(user).can('schedule', videoSubject ?? 'Video');
}

export function canDeleteVideo({
  user,
  video,
}: {
  user: UserContext | null;
  video?: VideoResource;
}): boolean {
  if (!user) return false;
  const ability = getUserPermissions(user);
  if (!(video?.ownerId || video?.userId)) {
    return ability.can('manage', 'all');
  }
  const videoSubject = toVideoSubject(video);
  if (!videoSubject) return false;
  return ability.can('delete', videoSubject);
}

export function canModerateVideo({
  user,
  video,
}: {
  user: UserContext | null;
  video?: VideoResource;
}): boolean {
  const videoSubject = toVideoSubject(video);
  return getUserPermissions(user).can('moderate', videoSubject ?? 'Video');
}

export function canAppealVideo({
  user,
  video,
}: {
  user: UserContext | null;
  video?: VideoResource;
}): boolean {
  const videoSubject = toVideoSubject(video);
  return getUserPermissions(user).can('appeal', videoSubject ?? 'Video');
}

export function canPinVideo({
  user,
  video,
}: {
  user: UserContext | null;
  video?: VideoResource;
}): boolean {
  const videoSubject = toVideoSubject(video);
  return getUserPermissions(user).can('pin', videoSubject ?? 'Video');
}

export function canReactVideo({ user }: { user: UserContext | null }): boolean {
  if (!user) return false;
  const ability = getUserPermissions(user);
  return ability.can('react', 'Video');
}
