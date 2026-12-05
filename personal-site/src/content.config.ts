import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const project = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    projectSlug: z.string(),
    locale: z.enum(['fr', 'en', 'nl']),
    status: z.enum(['active', 'in-development', 'advisory']),
    summary: z.string(),
    domains: z.array(z.string()).default([]),
    order: z.number().default(99),
    featured: z.boolean().default(false),
    externalUrl: z.string().url().optional(),
    showCulturalPmTariffs: z.boolean().default(false),
    /** User-supplied photo paths only — never stock/AI as “real” photography. */
    heroImage: z.string().optional(),
    portraitImage: z.string().optional(),
  }),
});

const activity = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/activities' }),
  schema: z.object({
    title: z.string(),
    locale: z.enum(['fr', 'en', 'nl']),
    order: z.number(),
    summary: z.string(),
  }),
});

const post = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    locale: z.enum(['fr', 'en', 'nl']),
    date: z.coerce.date(),
    excerpt: z.string(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const page = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    locale: z.enum(['fr', 'en', 'nl']),
    description: z.string(),
  }),
});

export const collections = { project, activity, post, page };
