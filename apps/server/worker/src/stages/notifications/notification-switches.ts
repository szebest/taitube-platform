import { type Result, map, ok } from '@kit/result';
import type { Repositories } from '@vp/core/repositories';
import { KIND_SWITCH, type NotificationKind } from '@vp/domain';
import { DEFAULT_PREFERENCES } from '@vp/domain/settings';
import type { DatabaseUnavailable } from '@vp/error-codes';

/** The users, among `userIds`, whose account switch lets `kind` through; an unsaved account is on defaults. */
export async function usersSwitchedOn(
  repositories: Pick<Repositories, 'userPreferences'>,
  userIds: readonly string[],
  kind: NotificationKind
): Promise<Result<Set<string>, DatabaseUnavailable>> {
  const key = KIND_SWITCH[kind];
  if (key === null) return ok(new Set(userIds));
  const saved = await repositories.userPreferences.findMany(userIds);

  return map(saved, (documents) => {
    const switchOf = new Map(
      documents.map((document) => [
        document.userId,
        (document.notifications ?? DEFAULT_PREFERENCES.notifications)[key],
      ])
    );
    const onByDefault = DEFAULT_PREFERENCES.notifications[key];
    return new Set(userIds.filter((userId) => switchOf.get(userId) ?? onByDefault));
  });
}
