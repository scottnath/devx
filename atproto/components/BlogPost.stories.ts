import preview from '../../astro/.storybook/preview';
import { expect } from 'storybook/test';
import BlogPost from './BlogPost.astro';

const meta = preview.meta({
  title: 'ATProto/BlogPost',
  component: BlogPost,
});

const date = new Date('2026-06-01T00:00:00.000Z');

export const ArticleOnly = meta.story({
  args: {
    title: 'Welcome to the blog',
    description: 'Article header and body without engagement sections.',
    date,
    showEngagement: false,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(
      canvas.getByRole('heading', { level: 1, name: 'Welcome to the blog' }),
    ).toBeVisible();
    await expect(
      canvas.getByText('Article header and body without engagement sections.'),
    ).toBeVisible();
    await expect(canvasElement.querySelector('time.blog-post-date')).toHaveAttribute(
      'datetime',
      date.toISOString(),
    );
    await expect(canvas.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  },
});

export const WithEmptyEngagement = meta.story({
  args: {
    title: 'Welcome to the blog',
    description: 'Engagement sections show empty states without a bskyPostUri.',
    date,
    showEngagement: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toBeVisible();
    const sections = canvas.getAllByRole('heading', { level: 2 });
    await expect(sections.map((heading) => heading.textContent?.trim())).toEqual([
      'Likes',
      'Reposts',
      'Quotes',
      'Comments',
    ]);
    await expect(canvas.getAllByText(/appear after the post is synced to Bluesky/)).toHaveLength(4);
  },
});
