import preview from '../../astro/.storybook/preview';
import { expect } from 'storybook/test';
import {
  welcomePostCommentTree,
  welcomePostUri,
} from '../../test/helpers/bsky-users/index.js';
import BlogComments from './BlogComments.astro';

const meta = preview.meta({
  title: 'ATProto/BlogComments',
  component: BlogComments,
});

const replyUrl = `https://bsky.app/intent/compose?reply=${encodeURIComponent(welcomePostUri)}`;

export const WithMockComments = meta.story({
  args: {
    bskyPostUri: welcomePostUri,
    comments: welcomePostCommentTree,
  },
  play: async ({ canvas, canvasElement }) => {
    const count = welcomePostCommentTree.length;
    await expect(
      canvas.getByRole('heading', { name: new RegExp(`^Comments\\s*\\(${count}\\)$`) }),
    ).toBeVisible();
    await expect(canvas.getByRole('link', { name: /Reply on Bluesky/ })).toHaveAttribute(
      'href',
      replyUrl,
    );

    const articles = canvasElement.querySelectorAll('article.blog-comment');
    await expect(articles).toHaveLength(count);
    for (const comment of welcomePostCommentTree) {
      await expect(canvas.getByText(comment.text)).toBeVisible();
      await expect(
        canvasElement.querySelector(`a.blog-comment-time[href="${comment.sourceUrl}"]`),
      ).not.toBeNull();
    }
  },
});

export const NoUri = meta.story({
  args: {},
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Comments' })).toBeVisible();
    await expect(
      canvas.getByText(/Comments appear after the post is synced to Bluesky/),
    ).toBeVisible();
    await expect(canvas.queryByRole('link', { name: /Reply on Bluesky/ })).toBeNull();
  },
});

export const EmptyThread = meta.story({
  args: {
    bskyPostUri: welcomePostUri,
    comments: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/No comments yet/)).toBeVisible();
    await expect(
      canvas.getByRole('link', { name: 'Be the first to reply on Bluesky!' }),
    ).toHaveAttribute('href', replyUrl);
    await expect(canvas.queryByRole('article')).toBeNull();
  },
});
