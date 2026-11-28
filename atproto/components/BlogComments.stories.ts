import preview from '../../astro/.storybook/preview';
import {
  welcomePostCommentTree,
  welcomePostUri,
} from '../../test/helpers/bsky-users/index.js';
import BlogComments from './BlogComments.astro';

const meta = preview.meta({
  title: 'ATProto/BlogComments',
  component: BlogComments,
});

export const WithMockComments = meta.story({
  args: {
    bskyPostUri: welcomePostUri,
    comments: welcomePostCommentTree,
  },
});

export const NoUri = meta.story({
  args: {},
});

export const EmptyThread = meta.story({
  args: {
    bskyPostUri: welcomePostUri,
    comments: [],
  },
});
