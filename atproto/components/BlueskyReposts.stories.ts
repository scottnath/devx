import preview from '../../astro/.storybook/preview';
import { expect } from 'storybook/test';
import { chiitanLove } from '../../test/helpers/bsky-users/index.js';
import BlueskyReposts from './BlueskyReposts.astro';

const meta = preview.meta({
  title: 'ATProto/BlueskyReposts',
  component: BlueskyReposts,
});

/** No reposts on the welcome skeet; chiitan.love liked it and stands in for layout demos. */
export const WithMockReposts = meta.story({
  args: {
    reposts: [
      {
        actor: chiitanLove.actor,
        repostedAt: new Date(0),
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: /^Reposts\s*\(1\)$/ })).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
    await expect(canvas.getByRole('link', { name: /chiitan\.love/ })).toHaveAttribute(
      'href',
      chiitanLove.actor.profileUrl,
    );
  },
});

export const Empty = meta.story({
  args: {
    reposts: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Reposts' })).toBeVisible();
    await expect(canvas.getByText('No reposts yet.')).toBeVisible();
    await expect(canvas.queryByRole('list')).toBeNull();
  },
});
