import { Rss } from "@opencode/core/rss"
import { base64Encode } from "@opencode/util/encode"
import { Effect, Option } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { Api } from "../api"
import { ServerAuth } from "../auth"

const XML_INVALID = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu

const xmlEscape = (value: string) =>
  value
    .replace(XML_INVALID, "")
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

const sessionLink = (origin: string, sessionID: string) =>
  `${origin}/server/${base64Encode(origin)}/session/${sessionID}`

const rssDocument = (origin: string, items: ReadonlyArray<Rss.Item>) => {
  const itemTags = items
    .map((item) => {
      const pubDate = new Date(item.ts).toUTCString()
      return `<item>
    <title>${xmlEscape(item.title)}</title>
    <link>${xmlEscape(sessionLink(origin, item.sessionID))}</link>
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
    const secret = Option.getOrUndefined(auth.password) || undefined

    return handlers
      .handle("rss.url", () => rss.feedUrl(auth.username, secret).pipe(Effect.map((url) => ({ url }))))
      .handleRaw("rss.feed", (ctx) =>
        Effect.gen(function* () {
          const items = yield* rss.feed(ctx.params.token, auth.username, secret)
          if (!items) return HttpServerResponse.text("Not found", { status: 404 })
          const body = rssDocument(originOf(ctx.request), items)
          return HttpServerResponse.text(body, {
            status: 200,
            contentType: "application/rss+xml; charset=utf-8",
            headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
          })
        }),
      )
  }),
)
