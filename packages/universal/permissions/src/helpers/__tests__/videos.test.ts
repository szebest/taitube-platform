import {
  adminUser,
  creatorUser,
  foreignVideo,
  guestUser,
  heldVideo,
  moderatorUser,
  privateVideo,
  publicVideo,
  rejectedVideo,
  screeningRejectedVideo,
  standardUser,
  unlistedVideo,
} from '../../__mocks__/fixtures';
import type { UserContext, VideoResource } from '../../types/index';
import {
  canAppealVideo,
  canDeleteVideo,
  canModerateVideo,
  canPinVideo,
  canScheduleVideo,
  canReactVideo,
  canReadVideo,
  canUpdateVideo,
} from '../videos';

type VideoCase = {
  scenario: string;
  user: UserContext | null;
  video?: VideoResource;
  expected: boolean;
};

type ViewerCase = {
  scenario: string;
  user: UserContext | null;
  expected: boolean;
};

describe('helpers/videos: Video Action Helpers', () => {
  describe('canReadVideo', () => {
    it.each<VideoCase>([
      { scenario: 'a guest reading the video collection', user: guestUser, expected: true },
      {
        scenario: 'a guest reading a public video',
        user: guestUser,
        video: publicVideo,
        expected: true,
      },
      {
        scenario: 'a guest reading an unlisted video',
        user: guestUser,
        video: unlistedVideo,
        expected: true,
      },
      {
        scenario: 'a guest reading a private video',
        user: guestUser,
        video: privateVideo,
        expected: false,
      },
      {
        scenario: 'the owner reading their own private video',
        user: creatorUser,
        video: privateVideo,
        expected: true,
      },
      {
        scenario: 'another user reading a private video',
        user: standardUser,
        video: privateVideo,
        expected: false,
      },
      {
        scenario: 'a moderator reading a private video',
        user: moderatorUser,
        video: privateVideo,
        expected: true,
      },
      {
        scenario: 'an admin reading a private video',
        user: adminUser,
        video: privateVideo,
        expected: true,
      },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(canReadVideo({ user, video })).toBe(expected);
    });

    it.each([
      {
        scenario: 'a guest holding its link',
        user: guestUser,
        targetId: 'vid-priv',
        expected: true,
      },
      {
        scenario: 'a viewer holding its link',
        user: standardUser,
        targetId: 'vid-priv',
        expected: true,
      },
      {
        scenario: 'a guest holding another link',
        user: guestUser,
        targetId: 'vid-unl',
        expected: false,
      },
    ])('reads a private video for $scenario: $expected', ({ user, targetId, expected }) => {
      const share = { targetType: 'video', targetId } as const;
      expect(canReadVideo({ user, video: privateVideo, share })).toBe(expected);
    });
  });

  describe('canReactVideo', () => {
    it.each<ViewerCase>([
      { scenario: 'a guest', user: guestUser, expected: false },
      { scenario: 'a standard user', user: standardUser, expected: true },
      { scenario: 'a creator', user: creatorUser, expected: true },
      { scenario: 'an admin', user: adminUser, expected: true },
    ])('$scenario: $expected', ({ user, expected }) => {
      expect(canReactVideo({ user })).toBe(expected);
    });
  });

  describe.each([
    { helper: 'canUpdateVideo', check: canUpdateVideo },
    { helper: 'canDeleteVideo', check: canDeleteVideo },
  ])('$helper', ({ check }) => {
    it.each<VideoCase>([
      { scenario: 'a guest', user: guestUser, video: publicVideo, expected: false },
      { scenario: 'the video owner', user: creatorUser, video: publicVideo, expected: true },
      { scenario: 'another user', user: standardUser, video: publicVideo, expected: false },
      {
        scenario: 'an admin on a foreign video',
        user: adminUser,
        video: foreignVideo,
        expected: true,
      },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(check({ user, video })).toBe(expected);
    });
  });

  describe('canScheduleVideo', () => {
    it.each<VideoCase>([
      { scenario: 'a guest', user: guestUser, video: publicVideo, expected: false },
      { scenario: 'the video owner', user: creatorUser, video: publicVideo, expected: true },
      {
        scenario: 'the owner of a video taken down',
        user: creatorUser,
        video: rejectedVideo,
        expected: false,
      },
      { scenario: 'another user', user: standardUser, video: publicVideo, expected: false },
      {
        scenario: 'an admin on a foreign video',
        user: adminUser,
        video: foreignVideo,
        expected: true,
      },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(canScheduleVideo({ user, video })).toBe(expected);
    });
  });

  describe('canPinVideo', () => {
    it.each<VideoCase>([
      { scenario: 'a guest', user: guestUser, video: publicVideo, expected: false },
      { scenario: 'the video owner', user: creatorUser, video: publicVideo, expected: true },
      { scenario: 'another user', user: standardUser, video: publicVideo, expected: false },
      {
        scenario: 'an admin on a foreign video',
        user: adminUser,
        video: foreignVideo,
        expected: false,
      },
      {
        scenario: 'an admin on their own video',
        user: adminUser,
        video: { ...publicVideo, ownerId: adminUser.id },
        expected: true,
      },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(canPinVideo({ user, video })).toBe(expected);
    });
  });

  describe('canModerateVideo', () => {
    it.each<VideoCase>([
      { scenario: 'a guest', user: guestUser, video: foreignVideo, expected: false },
      { scenario: 'the video owner', user: creatorUser, video: publicVideo, expected: false },
      { scenario: 'a moderator', user: moderatorUser, video: foreignVideo, expected: false },
      { scenario: 'an admin', user: adminUser, video: foreignVideo, expected: true },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(canModerateVideo({ user, video })).toBe(expected);
    });
  });

  describe('canModerateVideo over a held video', () => {
    it.each<VideoCase>([
      {
        scenario: 'a non-moderator approving or rejecting it',
        user: creatorUser,
        video: heldVideo,
        expected: false,
      },
      {
        scenario: 'an admin approving, rejecting or dismissing it',
        user: adminUser,
        video: heldVideo,
        expected: true,
      },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(canModerateVideo({ user, video })).toBe(expected);
    });
  });

  describe('canAppealVideo', () => {
    it.each<VideoCase>([
      {
        scenario: 'the owner of a held video',
        user: creatorUser,
        video: heldVideo,
        expected: true,
      },
      {
        scenario: 'the owner of a screening rejection',
        user: creatorUser,
        video: screeningRejectedVideo,
        expected: true,
      },
      {
        scenario: 'the owner of a manual takedown',
        user: creatorUser,
        video: rejectedVideo,
        expected: false,
      },
      {
        scenario: 'a stranger to a held video',
        user: standardUser,
        video: heldVideo,
        expected: false,
      },
      { scenario: 'a guest', user: guestUser, video: heldVideo, expected: false },
    ])('$scenario: $expected', ({ user, video, expected }) => {
      expect(canAppealVideo({ user, video })).toBe(expected);
    });
  });

  describe('canUpdateVideo over named fields of a video taken down', () => {
    it.each([
      { scenario: 'the owner retitling it', user: creatorUser, fields: ['title'], expected: true },
      {
        scenario: 'the owner making it public again',
        user: creatorUser,
        fields: ['title', 'visibility'],
        expected: false,
      },
      {
        scenario: 'an admin making it public again',
        user: adminUser,
        fields: ['visibility'],
        expected: true,
      },
    ])('$scenario: $expected', ({ user, fields, expected }) => {
      expect(canUpdateVideo({ user, video: rejectedVideo, fields })).toBe(expected);
    });
  });
});
