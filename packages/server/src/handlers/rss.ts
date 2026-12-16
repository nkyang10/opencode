import { Rss } from "@opencode/core/rss"
import { Effect, Option } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { Api } from "../api"
import { ServerAuth } from "../auth"

const xmlEscape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")

const KIND_LABEL: Record<Rss.Kind, string> = {
  finished: "Session finished",
  error: "Error",
  permission: "Permission required",
  question: "Question",
}

const rssDocument = (origin: string, items: ReadonlyArray<Rss.Item>) => {
  const itemTags = items
    .map((item) => {
      const pubDate = new Date(item.ts).toUTCString()
      return `<item>
    <title>${xmlEscape(item.title)}</title>
    <link>${xmlEscape(origin + item.url)}</link>
    <description>${xmlEscape(KIND_LABEL[item.kind])}</description>
    <guid isPermaLink="false">${xmlEscape(item.id)}</guid>
    <pubDate>${xmlEscape(pubDate)}</pubDate>
  </item>`
    })
    .join("\n  ")
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>OpenCode notifications</title>
    <link>${xmlEscape(origin)}/</link>
    <description>Session finished, error, permission and question notifications from OpenCode.</description>
    <ttl>1</ttl>
    ${itemTags}
  </channel>
</rss>`
}

// Use the request's Host (+x-forwarded-proto) so the feed echoes the origin the reader actually used instead of a
// hard-coded localhost. Falls back to the URL when no Host is present.
const originOf = (request: HttpServerRequest.HttpServerRequest) =>
  Option.getOrElse(HttpServerRequest.toURL(request), () => new URL(request.url, "http://localhost")).origin

export const RssHandler = HttpApiBuilder.group(Api, "server.rss", (handlers) =>
  Effect.gen(function* () {
    const rss = yield* Rss.Service
    const auth = yield* ServerAuth.Config

    return handlers
      .handle("rss.url", () => rss.feedUrl(auth.username).pipe(Effect.map((url) => ({ url }))))
      .handleRaw("rss.feed", (ctx) =>
        Effect.gen(function* () {
          const items = yield* rss.feed(ctx.params.token)
          if (!items) return HttpServerResponse.text("Not found", { status: 404 })
          const body = rssDocument(originOf(ctx.request), items)
          return HttpServerResponse.text(body, {
            status: 200,
            contentType: "application/rss+xml; charset=utf-8",
            headers: { "cache-control": "no-store" },
          })
        }),
      )
  }),
)
