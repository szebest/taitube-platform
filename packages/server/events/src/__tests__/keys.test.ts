import { describeKeyspaceContract } from '@kit/keyspace/contract';
import { CacheKeys } from '../keys';

describeKeyspaceContract(() => CacheKeys);

describe('@vp/events cache keys', () => {
  it.each([
    [CacheKeys.categories, 'taitube:cache:categories:v1'],
    [CacheKeys.categoriesInvalidated, 'taitube:events:cache:categories:invalidated'],
    [CacheKeys.currentPick, 'taitube:picks:current:v1'],
    [CacheKeys.publicFeed('trending:20'), 'taitube:feed:public:trending:20'],
    [CacheKeys.home('u1'), 'taitube:home:u1'],
    [CacheKeys.videoReactionCounts('v1'), 'taitube:video:v1:reactions'],
    [CacheKeys.userReactions('u1'), 'taitube:user:u1:reactions'],
    [CacheKeys.userReaction('u1', 'v1'), 'taitube:user:u1:reactions:v1'],
    [CacheKeys.userPlayhead('u1', 'v1'), 'taitube:user:u1:playhead:v1'],
    [CacheKeys.channelSubscriptions('c1'), 'taitube:channel:c1:subscriptions'],
    [CacheKeys.channelSubscriberCount('c1'), 'taitube:channel:c1:subscriber_count'],
    [CacheKeys.searchQuery('all', 'ab12'), 'taitube:search:q:all:ab12'],
    [CacheKeys.searchSuggest('rea'), 'taitube:search:suggest:rea'],
    [CacheKeys.searchCounted('react hooks'), 'taitube:search:counted:react hooks'],
    [CacheKeys.viewBuffer, 'taitube:views:buffer'],
    [CacheKeys.viewFlushPointer, 'taitube:views:flushing'],
    [CacheKeys.viewFlushBatch('b1'), 'taitube:views:flush:b1'],
    [CacheKeys.viewDedup('v1', '2026-03-10'), 'taitube:views:dedup:v1:20260310'],
    [CacheKeys.shareLinkOpenDedup('l1', '2026-03-10'), 'taitube:views:link-dedup:l1:20260310'],
    [CacheKeys.playlistOpenDedup('p1', '2026-03-10'), 'taitube:views:playlist-dedup:p1:20260310'],
    [CacheKeys.smartPlaylistPage('p1', 'f1'), 'taitube:playlists:smart:p1:f1'],
    [
      CacheKeys.channelPagePool('c1', 3, 'guest', 'pl|en'),
      'taitube:channels:c1:page:3:guest:pl|en',
    ],
    [CacheKeys.hourlyViewBuffer, 'taitube:views:hourly:buffer'],
    [CacheKeys.hourlyViewFlushBatch('b1'), 'taitube:views:hourly:flush:b1'],
    [CacheKeys.retentionBuffer, 'taitube:retention:buffer'],
    [CacheKeys.retentionSession('v1', 's1'), 'taitube:retention:session:v1:s1'],
    [CacheKeys.hotComments('video', 'v1'), 'taitube:video:v1:comments:top'],
    [CacheKeys.hotComments('post', 'p1'), 'taitube:post:p1:comments:top'],
    [CacheKeys.commentSlowMode('c1', 'u1'), 'taitube:comments:slow:c1:u1'],
    [CacheKeys.liveChatTicket('t1'), 'taitube:live:chat:ticket:t1'],
    [CacheKeys.liveChatSlowMode('s1', 'u1'), 'taitube:live:s1:chat:slow:u1'],
    [CacheKeys.liveChatBurst('s1', 'u1'), 'taitube:live:s1:chat:burst:u1'],
    [CacheKeys.livePresence('s1'), 'taitube:live:s1:presence'],
    [CacheKeys.watchPartyTicket('t1'), 'taitube:watch-party:ticket:t1'],
    [CacheKeys.watchPartyBudget('chat', 'r1:m1'), 'taitube:watch-party:budget:chat:r1:m1'],
    [CacheKeys.watchPartySlowMode('r1', 'user:u1'), 'taitube:watch-party:r1:slow:user:u1'],
    [CacheKeys.watchPartyRolesVersion('r1'), 'taitube:watch-party:r1:roles-version'],
    [CacheKeys.watchPartySkipVotes('r1', 'i1'), 'taitube:watch-party:r1:skip:i1'],
    [CacheKeys.watchPartyPresence('r1'), 'taitube:watch-party:r1:presence'],
    [CacheKeys.watchPartyPresenceSince('r1'), 'taitube:watch-party:r1:presence-since'],
    [CacheKeys.partyGuestSession('abc'), 'taitube:watch-party:guest:abc'],
  ])('builds %s', (key, expected) => {
    expect(key).toBe(expected);
  });
});
