import type { Container, Token } from '@kit/composition';
import type { CacheClient, DatabaseClient, JobQueue } from '@kit/ports';
import { Adapters } from '@vp/adapters/composition';
import type {
  AuthorizationPort,
  CategoryCachePort,
  CommentCachePort,
  FixedWindowCounterPort,
  MultipartStorage,
  ReactionCachePort,
  SearchSuggestionIndexPort,
  StorageClient,
  SubscriptionCachePort,
  TokenVerifier,
  ViewBufferPort,
} from '@vp/core/ports';
import type { Repositories } from '@vp/core/repositories';

/** The adapters a test may hand `composeApp` instead of the ones the configuration would build. */
export interface AdapterOverrides {
  dbClient?: DatabaseClient;
  repositories?: Repositories;
  cache?: CacheClient;
  storage?: StorageClient;
  multipart?: MultipartStorage;
  queues?: Map<string, JobQueue>;
  probeQueue?: JobQueue;
  reactionCache?: ReactionCachePort;
  subscriptionCache?: SubscriptionCachePort;
  categoryCache?: CategoryCachePort;
  viewBuffer?: ViewBufferPort;
  commentCache?: CommentCachePort;
  searchSuggestions?: SearchSuggestionIndexPort;
  authorization?: AuthorizationPort;
  tokenVerifier?: TokenVerifier;
  fixedWindowCounter?: FixedWindowCounterPort;
}

const OVERRIDABLE: Record<keyof AdapterOverrides, { readonly name: string }> = {
  dbClient: Adapters.DbClient,
  repositories: Adapters.Repositories,
  cache: Adapters.Cache,
  storage: Adapters.Storage,
  multipart: Adapters.Multipart,
  queues: Adapters.Queues,
  probeQueue: Adapters.ProbeQueue,
  reactionCache: Adapters.ReactionCache,
  subscriptionCache: Adapters.SubscriptionCache,
  categoryCache: Adapters.CategoryCache,
  viewBuffer: Adapters.ViewBuffer,
  commentCache: Adapters.CommentCache,
  searchSuggestions: Adapters.SearchSuggestions,
  authorization: Adapters.Authorization,
  tokenVerifier: Adapters.TokenVerifier,
  fixedWindowCounter: Adapters.FixedWindowCounter,
};

export function overrideAdapters(c: Container, overrides: AdapterOverrides = {}): Container {
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) {
      c.override(OVERRIDABLE[key as keyof typeof OVERRIDABLE] as Token<unknown>, value);
    }
  }
  return c;
}
