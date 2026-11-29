import { definePreview, type Preview } from '@storybook-astro/framework';
import type { ProjectAnnotations } from 'storybook/internal/types';
import type { AstroRenderer } from '@storybook-astro/renderer/types';
import { defaultPreviewParameters } from '@storybook-astro/renderer/preview-defaults';

const defaultControlsMatchers = {
  color: /(background|color)$/i,
  date: /Date$/i,
};

/**
 * Storybook preview helper for Astro projects using @storybook-astro/framework.
 *
 * Builds on the framework's own `definePreview`, which loads the Astro renderer
 * lazily in the browser. That keeps `.storybook/preview.ts` safe to evaluate in
 * Node, which the static build does when it pre-renders every story.
 */
export function defineAstroPreview(
  input: ProjectAnnotations<AstroRenderer> = {},
): Preview {
  const { parameters, ...rest } = input;

  return definePreview({
    ...rest,
    parameters: {
      ...parameters,
      controls: {
        matchers: defaultControlsMatchers,
        ...parameters?.controls,
      },
    },
  });
}

export type { AstroRenderer } from '@storybook-astro/renderer/types';

/** The renderer's default parameters. Kept for compatibility; `defineAstroPreview` applies them. */
export const astroParameters = { renderer: 'astro' as const, ...defaultPreviewParameters };

type EntryPreview = typeof import('@storybook-astro/renderer/entry-preview');

/**
 * Kept for compatibility; `defineAstroPreview` wires this up. Loads the renderer
 * on first call, because importing it eagerly breaks the static build.
 */
export async function renderToCanvas(
  ...args: Parameters<EntryPreview['renderToCanvas']>
): Promise<Awaited<ReturnType<EntryPreview['renderToCanvas']>>> {
  const renderer = await import('@storybook-astro/renderer/entry-preview');
  return renderer.renderToCanvas(...args);
}

/**
 * Kept for compatibility; `defineAstroPreview` wires this up. Now async: it loads
 * the renderer on first call.
 */
export async function render(
  ...args: Parameters<EntryPreview['render']>
): Promise<ReturnType<EntryPreview['render']>> {
  const renderer = await import('@storybook-astro/renderer/entry-preview');
  return renderer.render(...args);
}
