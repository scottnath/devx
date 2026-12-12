import {
  definePreview,
  type AstroRenderer,
  type Preview,
  type ProjectAnnotations,
} from '@storybook-astro/framework';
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

export type { AstroRenderer } from '@storybook-astro/framework';

/**
 * The renderer's default parameters.
 *
 * @deprecated `defineAstroPreview` (through the framework's `definePreview`)
 * already applies them. Will be removed in the next major release.
 */
export const astroParameters = { renderer: 'astro' as const, ...defaultPreviewParameters };

type EntryPreview = typeof import('@storybook-astro/renderer/entry-preview');

/**
 * Loads the renderer on first call, because importing it eagerly breaks the static build.
 *
 * @deprecated `defineAstroPreview` wires up rendering itself, and Storybook's Vite
 * builder imports the renderer directly, so this wrapper is never needed. Typed
 * loosely: the renderer ships no types for `entry-preview`. Will be removed in the
 * next major release.
 */
export async function renderToCanvas(
  ...args: Parameters<EntryPreview['renderToCanvas']>
): Promise<Awaited<ReturnType<EntryPreview['renderToCanvas']>>> {
  const renderer = await import('@storybook-astro/renderer/entry-preview');
  return renderer.renderToCanvas(...args);
}

/**
 * Async: loads the renderer on first call.
 *
 * @deprecated `defineAstroPreview` wires up rendering itself, and Storybook's Vite
 * builder imports the renderer directly, so this wrapper is never needed. Typed
 * loosely: the renderer ships no types for `entry-preview`. Will be removed in the
 * next major release.
 */
export async function render(
  ...args: Parameters<EntryPreview['render']>
): Promise<ReturnType<EntryPreview['render']>> {
  const renderer = await import('@storybook-astro/renderer/entry-preview');
  return renderer.render(...args);
}
