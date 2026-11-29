import preview from '../../astro/.storybook/preview';
import { expect } from 'storybook/test';
import { welcomePostLikes } from '../../test/helpers/bsky-users/index.js';
import BlueskyLikes from './BlueskyLikes.astro';

const meta = preview.meta({
  title: 'ATProto/BlueskyLikes',
  component: BlueskyLikes,
});

export const WithMockLikes = meta.story({
  args: {
    likes: welcomePostLikes,
  },
  play: async ({ canvas }) => {
    const count = welcomePostLikes.length;
    await expect(
      canvas.getByRole('heading', { name: new RegExp(`^Likes\\s*\\(${count}\\)$`) }),
    ).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(count);
    for (const { actor } of welcomePostLikes) {
      await expect(canvas.getByText(`@${actor.handle}`)).toBeVisible();
    }
    await expect(canvas.getAllByText(/^liked /)).toHaveLength(count);
  },
});

export const Empty = meta.story({
  args: {
    likes: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Likes' })).toBeVisible();
    await expect(canvas.getByText('No likes yet.')).toBeVisible();
    await expect(canvas.queryByRole('list')).toBeNull();
  },
});
