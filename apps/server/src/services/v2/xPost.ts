import { z } from 'zod';

/**
 * A POST ON X, AS ANYONE MAY READ IT (owner 2026-12-25): the public embed answer, which needs no key and no account
 * (docs.x.com/x-for-websites/oembed-api). It tells a post that stands from one that is gone, who wrote it, whether it
 * names @JoinAstera, and its links, each behind X's own short address.
 */
const EMBED = 'https://publish.x.com/oembed';
/** Jack Dorsey's first post, up since 2006: when even this one is not found, it is X that does not answer. */
const EVERGREEN = '20';
const ANSWER_MS = 8_000;
/** The commander's words carry one link; a post stuffed with them is not read to its end. */
const MOST_LINKS = 4;

const embedSchema = z.object({ author_url: z.string().url(), html: z.string() });

export interface XPost { author: string; named: boolean; links: string[] }
/** `null`: X did not answer in a way that says anything about the post. */
export type PostAnswer = { post: XPost } | 'GONE' | null;

const get = (url: string, stop?: AbortSignal): Promise<Response> =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.any([AbortSignal.timeout(ANSWER_MS), ...(stop ? [stop] : [])]) });
const embed = (id: string, stop?: AbortSignal) => get(`${EMBED}?${new URLSearchParams({ url: `https://x.com/i/status/${id}`, omit_script: '1', dnt: 'true' }).toString()}`, stop);

/** `stop`: the server is closing; its answer is then no answer (`null`). */
export async function readPost(id: string, stop?: AbortSignal): Promise<PostAnswer> {
  try {
    const res = await embed(id, stop);
    if (res.status === 200) {
      const read = embedSchema.safeParse(await res.json());
      if (!read.success) return null;
      const { author_url: by, html } = read.data;
      const author = new URL(by).pathname.slice(1).toLowerCase();
      // Its film or picture has a short link too, shown as pic.twitter.com.
      const links = [...html.matchAll(/<a href="(https:\/\/t\.co\/\w+)"[^>]*>(?!pic\.(?:twitter|x)\.com\/)/gu)].map(([, href]) => href!).slice(0, MOST_LINKS);
      return { post: { author, named: />@JoinAstera<\/a>/iu.test(html), links } };
    }
    // Deleted, or shut away behind a private account. Asked of an X that answers, or it says nothing.
    if ((res.status === 404 || res.status === 403) && (await embed(EVERGREEN, stop)).status === 200) return 'GONE';
    return null;
  } catch {
    return null;
  }
}

/** Where X's short link leads; null when it does not say. Only X's own address is ever asked. */
export async function linkBehind(short: string): Promise<URL | null> {
  try {
    const to = (await get(short)).headers.get('location');
    return to === null ? null : new URL(to);
  } catch {
    return null;
  }
}
