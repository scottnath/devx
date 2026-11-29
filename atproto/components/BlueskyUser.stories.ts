import preview from '../../astro/.storybook/preview';
import { expect } from 'storybook/test';
import { scottnathCom } from '../../test/helpers/bsky-users/index.js';
import BlueskyUser from './BlueskyUser.astro';

const meta = preview.meta({
  title: 'ATProto/BlueskyUser',
  component: BlueskyUser,
});

const { actor } = scottnathCom;

export const Default = meta.story({
  args: {
    actor,
  },
  play: async ({ canvas, canvasElement }) => {
    const link = canvas.getByRole('link');
    await expect(link).toHaveAttribute('href', actor.profileUrl);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(canvas.getByText(actor.displayName!)).toBeVisible();
    await expect(canvas.getByText(`@${actor.handle}`)).toBeVisible();
    await expect(canvasElement.querySelector('img.bluesky-user-avatar')).toHaveAttribute(
      'src',
      actor.avatar!,
    );
    await expect(canvasElement.querySelector('time')).toBeNull();
  },
});

export const WithTimestamp = meta.story({
  args: {
    actor,
    timestamp: new Date(scottnathCom.welcomePost!.likedAt!),
    timestampLabel: 'liked',
  },
  play: async ({ canvasElement }) => {
    const time = canvasElement.querySelector('time');
    await expect(time).toHaveAttribute('datetime', scottnathCom.welcomePost!.likedAt!);
    await expect(time).toHaveTextContent(/^liked \S/);
  },
});
