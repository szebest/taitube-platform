import { isOk } from '@kit/result';
import { createFileRoute } from '@tanstack/react-router';
import { SEARCH_SORTS, SEARCH_TYPES } from '@vp/domain';
import { validateSearchQuery } from '@vp/input-rules';
import { z } from 'zod';
import { SearchPage, SearchPageSkeleton, searchQueryOptions } from '#app/features/search';

const SearchTypeSchema = z.enum(SEARCH_TYPES);
const SearchSortSchema = z.enum(SEARCH_SORTS);

const SearchParamsSchema = z.object({
  q: z.string().optional(),
  type: z.preprocess(
    (value) => SearchTypeSchema.safeParse(value).data,
    SearchTypeSchema.optional()
  ),
  sort: z.preprocess(
    (value) => SearchSortSchema.safeParse(value).data,
    SearchSortSchema.optional()
  ),
});

export const Route = createFileRoute('/search')({
  validateSearch: SearchParamsSchema,
  loaderDeps: ({ search: { q, type = 'all', sort = 'relevance' } }) => {
    const query = validateSearchQuery(q ?? '');
    return { query: isOk(query) ? query.value : undefined, type, sort };
  },
  loader: async ({ cause, context: { queryClient, api }, deps: { query, type, sort } }) => {
    if (query === undefined) {
      return;
    }

    const options = {
      ...searchQueryOptions(api, { query, type, sort }),
      staleTime: 'static' as const,
    };
    if (cause === 'stay') {
      void queryClient.prefetchInfiniteQuery(options);
      return;
    }

    await queryClient.infiniteQuery(options);
  },
  pendingComponent: SearchPageSkeleton,
  component: SearchPage,
});
