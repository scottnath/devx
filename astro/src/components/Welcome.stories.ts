import preview from '../../.storybook/preview';
import { expect } from 'storybook/test';
import Welcome from './Welcome.astro';

const meta = preview.meta({
  title: 'Components/Welcome',
  component: Welcome,
});

export const Default = meta.story({
  args: {
    name: 'Devx Astro Storymeow 🐱',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Welcome, Devx Astro Storymeow 🐱!')).toBeVisible();
  },
});

export const CustomName = meta.story({
  args: {
    name: 'devx',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Welcome, devx!')).toBeVisible();
  },
});
