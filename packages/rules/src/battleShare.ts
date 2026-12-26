/**
 * THE SHARED BATTLE (owner 2026-12-25). A commander who won a field posts its film on X; a post that still stands a day
 * later pays, once a week (the weekly challenge's week). This file ships inside the client, so how a post is checked for
 * abuse is not written here: that stays in the server (`services/v2/battleShare.ts`).
 */
export const BATTLE_SHARE = {
  gems: 50,
  /** How long the post has to stand, counted from when it was written. */
  standsMs: 24 * 3_600_000,
} as const;

const POST = /(?:^|\s)(?:https?:\/\/)?(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/\w{1,20}\/status\/([1-9]\d{0,19})(?!\w)/iu;

/** The post an X link in `text` leads to, or null. */
export const postIdIn = (text: string): string | null => POST.exec(text)?.[1] ?? null;

/** When a post was written (ms). X keeps it in the post's id (a snowflake): the milliseconds since X's own epoch, above the lowest 22 bits. */
const X_EPOCH = 1_288_834_974_657n;
export const postedAt = (postId: string): number => Number((BigInt(postId) >> 22n) + X_EPOCH);
