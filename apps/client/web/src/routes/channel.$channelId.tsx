import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/channel/$channelId')({
  beforeLoad: ({ params: { channelId } }) => {
    throw redirect({
      to: '/channels/$handle',
      params: { handle: channelId },
      search: { preview: undefined, as: undefined },
      statusCode: 301,
    });
  },
});
