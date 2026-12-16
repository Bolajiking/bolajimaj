import rss from '@astrojs/rss';
import type { APIContext } from 'astro';

import { getPublicTheses, getPublicWriting } from '../lib/collections';
import { withBase } from '../lib/paths';
import { site } from '../data/site';

/**
 * The feed carries writing and theses only.
 *
 * Work entries and media are deliberately excluded: a case study is a page that
 * gets revised, not an item that gets published once, and a subscriber does not
 * want a notification every time a status label changes. Both readers go
 * through the filtered collection helpers, so a draft or private entry cannot
 * reach the feed even if it somehow reached a route.
 */
export async function GET(context: APIContext) {
  const [writing, theses] = await Promise.all([getPublicWriting(), getPublicTheses()]);

  const items = [
    ...writing.map((entry) => ({
      title: entry.data.title,
      description: entry.data.description,
      pubDate: entry.data.date,
      link: withBase(`/writing/${entry.id}`),
      categories: ['Essay', ...entry.data.tags],
    })),
    ...theses.map((entry) => ({
      title: entry.data.title,
      description: entry.data.description,
      pubDate: entry.data.originDate,
      link: withBase(`/theses/${entry.id}`),
      categories: ['Thesis', ...entry.data.tags],
    })),
  ].sort((left, right) => right.pubDate.getTime() - left.pubDate.getTime());

  /*
   * The channel link has to carry the base too. `context.site` is the bare
   * origin, so under a base path it points at a directory the site does not
   * own — which the built-link crawler correctly rejects.
   */
  const origin = context.site ?? new URL('https://bolaji.wiki');
  const channelLink = new URL(withBase('/'), origin).href;

  return rss({
    title: `${site.name} — writing and theses`,
    description: site.description,
    site: channelLink,
    items,
    customData: '<language>en</language>',
  });
}
