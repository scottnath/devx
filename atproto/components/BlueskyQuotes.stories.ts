import preview from '../../astro/.storybook/preview';
import { expect } from 'storybook/test';
import { welcomePostQuotes } from '../../test/helpers/bsky-users/index.js';
import BlueskyQuotes from './BlueskyQuotes.astro';

const meta = preview.meta({
  title: 'ATProto/BlueskyQuotes',
  component: BlueskyQuotes,
});

export const WithMockQuotes = meta.story({
  args: {
    quotes: welcomePostQuotes,
  },
  play: async ({ canvas }) => {
    const count = welcomePostQuotes.length;
    await expect(
      canvas.getByRole('heading', { name: new RegExp(`^Quotes\\s*\\(${count}\\)$`) }),
    ).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(count);
    for (const quote of welcomePostQuotes) {
      await expect(canvas.getByText(quote.text)).toBeVisible();
      await expect(canvas.getByText(`@${quote.author.handle}`)).toBeVisible();
    }
    const links = canvas.getAllByRole('link', { name: 'View →' });
    await expect(links.map((link) => link.getAttribute('href'))).toEqual(
      welcomePostQuotes.map((quote) => quote.sourceUrl),
    );
  },
});

export const Empty = meta.story({
  args: {
    quotes: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Quotes' })).toBeVisible();
    await expect(canvas.getByText('No quotes yet.')).toBeVisible();
    await expect(canvas.queryByRole('list')).toBeNull();
  },
});
