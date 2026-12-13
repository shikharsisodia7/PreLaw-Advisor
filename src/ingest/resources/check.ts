import {
  classifyResourceCheck,
  isChallengePage,
  pageSummary,
  type LinkStatus,
} from "@/lib/resources/link-status";
import { politeFetch } from "../http";

export type ResourceCheck = {
  url: string;
  status: LinkStatus;
  httpStatus: number | null;
  finalUrl: string | null;
  title: string | null;
  heading: string | null;
  description: string | null;
  /** A short reason for anything other than "ok". */
  message: string | null;
  checkedAt: Date;
};

/**
 * Fetch one Resource Library link the way the site's crawler fetches anything: an honest
 * User-Agent, robots.txt respected, per-host spacing, no retries past a refusal. It reads only
 * the page title, first heading and meta description, which is enough for a person to confirm
 * the page is the one described. It never tries to get past a bot challenge.
 *
 * It deliberately avoids cheerio: importing it installs undici's stricter global dispatcher,
 * which rejects the very large response headers some official sites (ets.org) send.
 */
export async function checkResourceUrl(
  url: string,
  opts: { cache?: boolean } = {},
): Promise<ResourceCheck> {
  const checkedAt = new Date();
  const res = await politeFetch(url, {
    respectRobots: true,
    retries: 1,
    timeoutMs: 25_000,
    maxBytes: 4 * 1024 * 1024,
    cache: opts.cache ?? false,
  });
  if (!res.ok) {
    return {
      url,
      status: classifyResourceCheck({ ok: false, status: res.status, code: res.code }),
      httpStatus: res.status,
      finalUrl: null,
      title: null,
      heading: null,
      description: null,
      message: res.message.slice(0, 300),
      checkedAt,
    };
  }
  let title: string | null = null;
  let heading: string | null = null;
  let description: string | null = null;
  let challenge = false;
  if (/html|xml/i.test(res.contentType)) {
    const html = res.body.toString("utf8");
    ({ title, heading, description } = pageSummary(html));
    challenge = isChallengePage(title, html);
  }
  const status = classifyResourceCheck({
    ok: true,
    status: res.status,
    url,
    finalUrl: res.finalUrl,
    title,
    heading,
    challenge,
  });
  let message: string | null = null;
  if (status === "moved") message = `Redirects to ${res.finalUrl}`.slice(0, 300);
  else if (status === "blocked") message = "Served a bot challenge page";
  else if (status === "broken") message = "The page says it was not found";
  return {
    url,
    status,
    httpStatus: res.status,
    finalUrl: res.finalUrl,
    title,
    heading,
    description,
    message,
    checkedAt,
  };
}
