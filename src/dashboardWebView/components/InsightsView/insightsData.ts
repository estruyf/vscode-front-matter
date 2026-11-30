import { DraftField } from '../../../models';
import { Page } from '../../models';

export interface InsightsPost {
  title: string;
  filePath: string;
  published: number;
  tags: string[];
  categories: string[];
}

export interface CountEntry {
  key: string;
  count: number;
}

export interface YearSummary {
  year: number;
  count: number;
}

export interface OverviewInsights {
  published: number;
  drafts: number;
  scheduled: number;
  undated: number;
  firstYear: number | null;
  averagePerYear: number;
  daysSinceLast: number | null;
  lastPost: InsightsPost | null;
  years: YearSummary[];
  tags: CountEntry[];
}

export interface YearInsights {
  year: number;
  count: number;
  previousCount: number | null;
  months: number[];
  busiestMonth: number | null;
  activeMonths: number;
  tags: CountEntry[];
  categories: CountEntry[];
  posts: InsightsPost[];
}

const DAY = 86400000;

/**
 * Whether a page counts as a draft, following the same rules as the contents view.
 */
const isDraft = (page: Page, draftField: DraftField | null | undefined): boolean => {
  if (draftField && draftField.type === 'choice') {
    const value = page.fmDraft as unknown as string | null | undefined;
    if (!value) {
      return false;
    }
    const choices = draftField.choices || [];
    const publishedChoice = choices[choices.length - 1];
    return value.toLowerCase() !== 'published' && value !== publishedChoice;
  }

  const name = draftField?.name || 'draft';
  const value = page[name];
  const draft = value == true || value === 'true';
  return draftField?.invert ? !draft : draft;
};

/**
 * Leaves out the translations, so a post written in three languages counts once.
 */
const withoutTranslations = (pages: Page[]) =>
  pages.filter((page) => !page.fmLocale || page.fmDefaultLocale !== false);

const countBy = (values: string[], limit: number): CountEntry[] => {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value) {
      counts.set(value, (counts.get(value) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, limit);
};

const asArray = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);

/**
 * Splits the pages in published posts (with a date in the past), drafts, scheduled and undated ones.
 */
export const getPublishedPosts = (pages: Page[], draftField: DraftField | null | undefined, now = Date.now()) => {
  const posts: InsightsPost[] = [];
  let drafts = 0;
  let scheduled = 0;
  let undated = 0;

  for (const page of withoutTranslations(pages || [])) {
    if (isDraft(page, draftField)) {
      drafts++;
      continue;
    }
    if (!page.fmPublished || Number.isNaN(page.fmPublished)) {
      undated++;
      continue;
    }
    if (page.fmPublished > now) {
      scheduled++;
      continue;
    }
    posts.push({
      title: page.title || page.fmFileName,
      filePath: page.fmFilePath,
      published: page.fmPublished,
      tags: asArray(page.fmTags),
      categories: asArray(page.fmCategories)
    });
  }

  posts.sort((a, b) => b.published - a.published);
  return { posts, drafts, scheduled, undated };
};

/**
 * All the years from the first post up to now, so a quiet year shows as zero instead of disappearing.
 */
export const getOverview = (
  pages: Page[],
  draftField: DraftField | null | undefined,
  now = Date.now()
): OverviewInsights => {
  const { posts, drafts, scheduled, undated } = getPublishedPosts(pages, draftField, now);

  const counts = new Map<number, number>();
  for (const post of posts) {
    const year = new Date(post.published).getFullYear();
    counts.set(year, (counts.get(year) || 0) + 1);
  }

  const years: YearSummary[] = [];
  const firstYear = counts.size ? Math.min(...counts.keys()) : null;
  if (firstYear !== null) {
    const lastYear = Math.max(new Date(now).getFullYear(), ...counts.keys());
    for (let year = firstYear; year <= lastYear; year++) {
      years.push({ year, count: counts.get(year) || 0 });
    }
  }

  const lastPost = posts[0] || null;

  return {
    published: posts.length,
    drafts,
    scheduled,
    undated,
    firstYear,
    averagePerYear: years.length ? Math.round((posts.length / years.length) * 10) / 10 : 0,
    daysSinceLast: lastPost ? Math.floor((now - lastPost.published) / DAY) : null,
    lastPost,
    years,
    tags: countBy(
      posts.flatMap((post) => post.tags),
      15
    )
  };
};

export const getYear = (
  pages: Page[],
  draftField: DraftField | null | undefined,
  year: number,
  now = Date.now()
): YearInsights => {
  const { posts } = getPublishedPosts(pages, draftField, now);

  const inYear = posts.filter((post) => new Date(post.published).getFullYear() === year);
  const previous = posts.filter((post) => new Date(post.published).getFullYear() === year - 1);
  const hasOlder = posts.some((post) => new Date(post.published).getFullYear() < year);

  const months = new Array(12).fill(0);
  for (const post of inYear) {
    months[new Date(post.published).getMonth()]++;
  }
  const max = Math.max(...months);

  return {
    year,
    count: inYear.length,
    previousCount: hasOlder ? previous.length : null,
    months,
    busiestMonth: max > 0 ? months.indexOf(max) : null,
    activeMonths: months.filter((count) => count > 0).length,
    tags: countBy(
      inYear.flatMap((post) => post.tags),
      15
    ),
    categories: countBy(
      inYear.flatMap((post) => post.categories),
      10
    ),
    posts: inYear
  };
};
