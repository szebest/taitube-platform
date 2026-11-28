import { fromPromise, ignore } from '@kit/result';
import { mutationOptions, queryOptions, useMutation } from '@tanstack/react-query';
import type { ApiClient } from '@vp/api-client';
import type { CreateLinkBody } from '@vp/api-contracts';
import type { ContentRef } from '@vp/domain';
import { contentRefKey } from '@vp/domain';
import { useApi } from './api-provider';

const GUEST_KEY = 'guest';

/** @internal */
export const contentLinkKeys = {
  all: ['content-links'] as const,
  lookups: () => [...contentLinkKeys.all, 'lookup'] as const,
  lookup: (refs: readonly ContentRef[], viewerId: string | null) =>
    [...contentLinkKeys.lookups(), refs.map(contentRefKey), viewerId ?? GUEST_KEY] as const,
  endScreens: () => [...contentLinkKeys.all, 'end-screen'] as const,
  endScreen: (videoId: string, viewerId: string | null) =>
    [...contentLinkKeys.endScreens(), videoId, viewerId ?? GUEST_KEY] as const,
};

/**
 * The links of every item a page shows, one call for all of them; the viewer is in the key because
 * their own playhead rides on each linked video.
 */
export function linkedContentQueryOptions(
  api: ApiClient,
  refs: readonly ContentRef[],
  viewerId: string | null
) {
  return queryOptions({
    queryKey: contentLinkKeys.lookup(refs, viewerId),
    queryFn: () => api.contentLinks.lookupContentLinks({ body: { refs: [...refs] } }),
    enabled: refs.length > 0,
  });
}

/** The end screen of a video as this viewer sees it: the picks they may see and their own next episode. */
export function videoEndScreenQueryOptions(
  api: ApiClient,
  videoId: string,
  viewerId: string | null
) {
  return queryOptions({
    queryKey: contentLinkKeys.endScreen(videoId, viewerId),
    queryFn: () => api.videoEndScreens.getVideoEndScreen({ params: { id: videoId } }),
  });
}

/** A viewer proposes a link between two public videos; the source channel's queue decides. */
export function useSuggestContentLink() {
  const api = useApi();
  return useMutation(
    mutationOptions({
      mutationFn: (body: CreateLinkBody) => api.contentLinks.suggestContentLink({ body }),
    })
  );
}

/** What a link chip, card or row shows once in view, or is followed; a missed beacon only leaves one count out. */
export async function recordLinkEvent(
  api: ApiClient,
  event: { linkId: string; videoId: string; kind: 'impression' | 'click' }
): Promise<void> {
  ignore(
    await fromPromise(
      api.playback.recordLinkEvents({ body: { items: [event] }, keepalive: true }),
      () => null
    ),
    'a missed beacon only leaves one count uncounted'
  );
}
