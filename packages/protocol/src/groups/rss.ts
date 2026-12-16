import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"

export const RSS_FEED_PATH = "/rss/:token"

const RSS_FEED_URL = /^\/rss\/[^/]+$/

export function isRssFeedURL(url: URL) {
  return RSS_FEED_URL.test(url.pathname)
}

export const RssUrl = Schema.Struct({ url: Schema.String }).annotate({ identifier: "Rss.Url" })
export type RssUrl = typeof RssUrl.Type

export const RssGroup = HttpApiGroup.make("server.rss")
  .add(
    HttpApiEndpoint.get("rss.url", "/api/rss/url", {
      success: RssUrl,
    }).annotateMerge(
      OpenApi.annotations({
        identifier: "rss.url",
        summary: "Get RSS feed URL",
        description: "Return the authenticated user's private RSS feed path. The feed is public by token; keep it private.",
      }),
    ),
  )
  .add(
    HttpApiEndpoint.get("rss.feed", RSS_FEED_PATH, {
      params: { token: Schema.String },
      success: Schema.String.pipe(HttpApiSchema.asText({ contentType: "application/rss+xml; charset=utf-8" })),
    }).annotateMerge(
      OpenApi.annotations({
        identifier: "rss.feed",
        summary: "Get RSS notification feed",
        description: "Return an RSS 2.0 feed of session notifications for the token, or 404 for an unknown token.",
      }),
    ),
  )
  .annotateMerge(
    OpenApi.annotations({
      title: "rss",
      description: "Per-user RSS notification feed routes.",
    }),
  )
