export * as Rss from "./rss.js"

import { Form } from "@opencode/schema/form"
import { Permission } from "@opencode/schema/permission"
import { SessionEvent } from "@opencode/schema/session-event"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import { Context, Effect, Layer, Option, Ref, Schema, Semaphore, Stream } from "effect"
import { randomBytes } from "node:crypto"
import { Bus } from "./bus.js"
import { KV } from "./kv.js"
import { Session } from "./session.js"

// Per-user RSS notification feed. A duplicate channel of the notifications OpenCode fires (session finished / error /
// question / permission), served on the same port as the web UI without any login. The feed is keyed by an
// un-brute-forceable random token (256-bit CSPRNG) that acts as the only credential, so the contents must stay
// non-sensitive: session title + session URL only. The feed URL is surfaced in Settings (authenticated) to copy.

export const Kind = Schema.Literals(["finished", "error", "permission", "question"]).annotate({
  identifier: "Rss.Kind",
})
export type Kind = typeof Kind.Type

export interface Item extends Schema.Schema.Type<typeof Item> {}
export const Item = Schema.Struct({
  id: Schema.String,
  kind: Kind,
  title: Schema.String,
  url: Schema.String,
  ts: Schema.Finite,
}).annotate({ identifier: "Rss.Item" })

export function newToken() {
  return randomBytes(32).toString("hex")
}

export interface Interface {
  readonly feedUrl: (username: string) => Effect.Effect<string>
  readonly feed: (token: string) => Effect.Effect<ReadonlyArray<Item> | undefined>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/Rss") {}

const MAX_ITEMS = 20
const tokensKey = "rss:tokens"
const Tokens = Schema.Record(Schema.String, Schema.String)
const Feed = Schema.Array(Item)
const decodeTokens = Schema.decodeUnknownOption(Tokens)
const decodeFeed = Schema.decodeUnknownOption(Feed)
const feedKey = (token: string) => `rss:feed:${token}`
const fallbackTitle = (id: string) => `Session ${id.slice(0, 8)}`

const eventUrl = (directory: string | undefined, id: string) =>
  directory ? `/${Buffer.from(directory).toString("base64url")}/session/${id}` : `/session/${id}`

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const bus = yield* Bus.Service
    const kv = yield* KV.Service
    const sessions = yield* Session.Service
    const tokens = yield* Ref.make(Option.getOrUndefined(decodeTokens(yield* kv.get(tokensKey))) ?? {})
    const lock = Semaphore.makeUnsafe(1)

    const appendAll = (item: Item) =>
      Effect.gen(function* () {
        const current = yield* Ref.get(tokens)
        yield* Effect.forEach(
          Object.values(current),
          (token) =>
            Effect.gen(function* () {
              const stored = Option.getOrUndefined(decodeFeed(yield* kv.get(feedKey(token)))) ?? []
              yield* kv.set(feedKey(token), [...stored, item].slice(-MAX_ITEMS))
            }).pipe(Effect.catchCause((cause) => Effect.logWarning("rss feed append failed", { cause }))),
          { discard: true },
        )
      })

    const sessionMeta = Effect.fn("Rss.sessionMeta")(function* (id: Session.ID, directory: string | undefined) {
      const session = yield* sessions.get(id).pipe(Effect.option)
      if (Option.isNone(session)) return { title: fallbackTitle(id), directory, child: false }
      return {
        title: session.value.title || fallbackTitle(id),
        directory: session.value.location.directory,
        child: session.value.parentID !== undefined,
      }
    })

    const appendItem = (
      kind: Kind,
      sessionID: Session.ID,
      directory: string | undefined,
      eventID: string,
      created: number,
    ) =>
      Effect.gen(function* () {
        const meta = yield* sessionMeta(sessionID, directory)
        if (meta.child) return
        yield* appendAll({
          id: eventID,
          kind,
          title: meta.title,
          url: eventUrl(meta.directory, sessionID),
          ts: created,
        })
      })

    // Notifier: watch the same events the in-app notifications surface. Content is non-sensitive: session title +
    // session URL. Child (sub-agent) sessions are skipped to match the in-app notification behavior.
    yield* bus
      .subscribe([
        SessionEvent.Execution.Succeeded,
        SessionEvent.Execution.Failed,
        Permission.Event.Asked,
        Form.Event.Created,
      ])
      .pipe(
        Stream.runForEach((event) =>
          Effect.gen(function* () {
            if (event.type === "session.execution.succeeded") {
              yield* appendItem(
                "finished",
                event.data.sessionID,
                event.location?.directory,
                event.id,
                event.created,
              )
              return
            }
            if (event.type === "session.execution.failed") {
              yield* appendItem("error", event.data.sessionID, event.location?.directory, event.id, event.created)
              return
            }
            if (event.type === "permission.asked") {
              yield* appendItem(
                "permission",
                event.data.sessionID,
                event.location?.directory,
                event.id,
                event.created,
              )
              return
            }
            if (event.type === "form.created") {
              const form = event.data.form
              if (form.metadata?.kind !== "question") return
              const sessionID = Schema.decodeUnknownOption(Session.ID)(form.sessionID)
              if (Option.isNone(sessionID)) return
              yield* appendItem("question", sessionID.value, event.location?.directory, event.id, event.created)
            }
          }).pipe(Effect.catchCause((cause) => Effect.logWarning("rss notifier error", { cause }))),
        ),
        Effect.forkScoped({ startImmediately: true }),
      )

    const feedUrl = Effect.fn("Rss.feedUrl")(function* (username: string) {
      const current = yield* Ref.get(tokens)
      const existing = current[username]
      if (existing !== undefined) return `/rss/${existing}`
      return yield* lock.withPermit(
        Effect.gen(function* () {
          const latest = yield* Ref.get(tokens)
          const found = latest[username]
          if (found !== undefined) return `/rss/${found}`
          const token = newToken()
          const next = { ...latest, [username]: token }
          yield* Ref.set(tokens, next)
          yield* kv.set(tokensKey, next)
          return `/rss/${token}`
        }),
      )
    })

    const feed = Effect.fn("Rss.feed")(function* (token: string) {
      const current = yield* Ref.get(tokens)
      if (!Object.values(current).includes(token)) return undefined
      return Option.getOrUndefined(decodeFeed(yield* kv.get(feedKey(token)))) ?? []
    })

    return Service.of({ feedUrl, feed })
  }),
)

export const node = makeGlobalNode({
  name: "rss",
  layer,
  deps: [Bus.node, KV.node, Session.node],
})
