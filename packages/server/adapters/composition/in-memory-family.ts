import { type Container, closeOnDispose } from '@kit/composition';
import { token } from '@kit/di';
import { SEARCH_SUGGESTIONS } from '@vp/domain';
import { portBoardQueues } from '../bullmq/port-board-queues';
import { ScryptPasswordHasher } from '../crypto/scrypt-password-hasher';
import { InMemoryCacheClient } from '../in-memory/in-memory-cache-client';
import { InMemoryCommentSlowMode } from '../in-memory/in-memory-comment-slow-mode';
import { InMemoryDatabaseClient } from '../in-memory/in-memory-database-client';
import { InMemoryFixedWindowCounter } from '../in-memory/in-memory-fixed-window-counter';
import { InMemoryFlowProducer } from '../in-memory/in-memory-flow-producer';
import { InMemoryFrameClassifier } from '../in-memory/in-memory-frame-classifier';
import { InMemoryJobQueue } from '../in-memory/in-memory-job-queue';
import { InMemoryLiveChatGate } from '../in-memory/in-memory-live-chat-gate';
import { InMemoryLiveGateway } from '../in-memory/in-memory-live-gateway';
import { InMemoryLivePresence } from '../in-memory/in-memory-live-presence';
import { InMemoryMultipartStorage } from '../in-memory/in-memory-multipart-storage';
import { InMemoryPartyGuestSessions } from '../in-memory/in-memory-party-guest-sessions';
import { InMemoryPostOpenSketch } from '../in-memory/in-memory-post-open-sketch';
import { InMemorySearchSuggestionIndex } from '../in-memory/in-memory-search-suggestion-index';
import { InMemoryStorageClient } from '../in-memory/in-memory-storage-client';
import { InMemorySubscriptionCache } from '../in-memory/in-memory-subscription-cache';
import { InMemoryViewBuffer } from '../in-memory/in-memory-view-buffer';
import { InMemoryVoiceGateway } from '../in-memory/in-memory-voice-gateway';
import { InMemoryWatchPartyGate } from '../in-memory/in-memory-watch-party-gate';
import { InMemoryWatchPartyPresence } from '../in-memory/in-memory-watch-party-presence';
import { InMemoryWebhookDispatcher } from '../in-memory/in-memory-webhook-dispatcher';
import { InMemoryRepositories } from '../in-memory/repositories/in-memory-repositories';
import { MeteredMultipartStorage } from '../metered/metered-multipart-storage';
import { MeteredStorageClient } from '../metered/metered-storage-client';
import { Adapters } from './adapter-tokens';
import { LazyQueueRegistry } from './queue-registry';

const InMemoryQueues = token<LazyQueueRegistry<InMemoryJobQueue>>('QueueRegistry');

export function registerFamily(c: Container): void {
  c.provide(Adapters.DbClient, () => new InMemoryDatabaseClient(), closeOnDispose)
    .provide(Adapters.Repositories, () => new InMemoryRepositories())
    .provide(Adapters.Cache, () => new InMemoryCacheClient(), closeOnDispose)
    .provide(
      Adapters.Storage,
      (c) => new MeteredStorageClient(new InMemoryStorageClient(), c.get(Adapters.Metrics)),
      closeOnDispose
    )
    .provide(
      Adapters.Multipart,
      (c) =>
        new MeteredMultipartStorage(
          new InMemoryMultipartStorage(c.get(Adapters.Storage)),
          c.get(Adapters.Metrics)
        ),
      closeOnDispose
    )
    .provide(
      InMemoryQueues,
      () => new LazyQueueRegistry((name) => new InMemoryJobQueue(name)),
      closeOnDispose
    )
    .provide(Adapters.QueueRegistry, (c) => c.get(InMemoryQueues))
    .provide(
      Adapters.FlowProducer,
      (c) => {
        const queues = c.get(InMemoryQueues);
        return new InMemoryFlowProducer((name) => queues.get(name));
      },
      closeOnDispose
    )
    .provide(
      Adapters.FrameClassifier,
      (c) =>
        new InMemoryFrameClassifier({ inputSize: c.get(Adapters.Config).screening.model.inputSize })
    )
    .provide(Adapters.SubscriptionCache, () => new InMemorySubscriptionCache())
    .provide(
      Adapters.SearchSuggestions,
      () => new InMemorySearchSuggestionIndex(Date.now, SEARCH_SUGGESTIONS.keptPerPrefix)
    )
    .provide(Adapters.ViewBuffer, () => new InMemoryViewBuffer())
    .provide(Adapters.WebhookDispatcher, () => new InMemoryWebhookDispatcher())
    .provide(Adapters.LiveGateway, () => new InMemoryLiveGateway())
    .provide(
      Adapters.VoiceGateway,
      (c) => new InMemoryVoiceGateway(c.get(Adapters.Config).voice.apiSecret ?? '')
    )
    .provide(Adapters.CommentSlowMode, () => new InMemoryCommentSlowMode())
    .provide(Adapters.FixedWindowCounter, () => new InMemoryFixedWindowCounter())
    .provide(Adapters.PostOpenSketch, () => new InMemoryPostOpenSketch())
    .provide(Adapters.LiveChatGate, () => new InMemoryLiveChatGate())
    .provide(Adapters.LivePresence, () => new InMemoryLivePresence())
    .provide(Adapters.WatchPartyGate, () => new InMemoryWatchPartyGate())
    .provide(Adapters.WatchPartyPresence, () => new InMemoryWatchPartyPresence())
    .provide(Adapters.PartyGuestSessions, () => new InMemoryPartyGuestSessions())
    .provide(
      Adapters.PasswordHasher,
      (c) => new ScryptPasswordHasher(c.get(Adapters.Config).watchParties.scrypt)
    )
    .provide(Adapters.BoardQueues, () => portBoardQueues);
}
