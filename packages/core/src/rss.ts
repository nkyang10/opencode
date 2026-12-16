export * as Rss from "./rss.js"

import { Form } from "@opencode/schema/form"
import { Permission } from "@opencode/schema/permission"
import { SessionEvent } from "@opencode/schema/session-event"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import { Context, Effect, Layer, Option, Schema, Semaphore, Stream } from "effect"
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { Bus } from "./bus.js"
import { KV } from "./kv.js"
import { Session } from "./session.js"

// Per-user RSS notification feed. A duplicate channel of the notifications OpenCode fires (session finished / error /
// question / permission), served on the same port as the web UI without any login. The feed token is derived from the
// server password when one is set (so rotating the password revokes every issued feed URL), or a 256-bit CSPRNG token
// persisted in KV for an open server. Feed items carry only the session title, session id, event kind and time.

export const Kind = Schema.Literals(["finished", "error", "permission", "question"]).annotate({
  identifier: "Rss.Kind",
})
export type Kind = typeof Kind.Type

export interface Item extends Schema.Schema.Type<typeof Item> {}
export const Item = Schema.Struct({
  id: Schema.String,
  kind: Kind,
  title: Schema.String,
  sessionID: Schema.String,
  ts: Schema.Finite,
}).annotate({ identifier: "Rss.Item" })

export function newToken() {
  return randomBytes(32).toString("hex")
}

export interface Interface {
  readonly feedUrl: (username: string, secret: string | undefined) => Effect.Effect<string>
  readonly feed: (
    token: string,
    username: string,
    secret: string | undefined,
  ) => Effect.Effect<ReadonlyArray<Item> | undefined>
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

const tokenFromSecret = (username: string, secret: string) =>
  createHmac("sha256", secret).update(`opencode:rss:${username}`).digest("hex")

const sameToken = (actual: string, expected: string) =>
  actual.length === expected.length && timingSafeEqual(Buffer.from(actual), Buffer.from(expected))

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const bus = yield* Bus.Service
    const kv = yield* KV.Service
    const sessions = yield* Session.Service
    const lock = Semaphore.makeUnsafe(1)

    const readTokens = Effect.map(kv.get(tokensKey), (value) => Option.getOrUndefined(decodeTokens(value)) ?? {})

    const appendAll = (item: Item) =>
      lock.withPermit(
        Effect.gen(function* () {
          const tokens = yield* readTokens
          yield* Effect.forEach(
            Object.values(tokens),
            (token) =>
              Effect.gen(function* () {
                const stored = Option.getOrUndefined(decodeFeed(yield* kv.get(feedKey(token)))) ?? []
                yield* kv.set(feedKey(token), [...stored, item].slice(-MAX_ITEMS))
              }).pipe(Effect.catchCause((cause) => Effect.logWarning("rss feed append failed", { cause }))),
            { discard: true },
          )
        }),
      )

    const sessionMeta = Effect.fn("Rss.sessionMeta")(function* (id: Session.ID) {
      const session = yield* sessions.get(id).pipe(Effect.option)
      if (Option.isNone(session)) return { title: fallbackTitle(id), child: false }
      return {
        title: session.value.title || fallbackTitle(id),
        child: session.value.parentID !== undefined,
      }
    })

    const appendItem = (kind: Kind, sessionID: Session.ID, eventID: string, created: number) =>
      Effect.gen(function* () {
        const meta = yield* sessionMeta(sessionID)
        if (meta.child) return
        yield* appendAll({
          id: eventID,
          kind,
          title: meta.title,
          sessionID,
          ts: created,
        })
      })

    // Notifier: watch the same events the in-app notifications surface. Content is non-sensitive: session title +
    // session id. Child (sub-agent) sessions are skipped to match the in-app notification behavior.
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
              yield* appendItem("finished", event.data.sessionID, event.id, event.created)
              return
            }
            if (event.type === "session.execution.failed") {
              yield* appendItem("error", event.data.sessionID, event.id, event.created)
              return
            }
            if (event.type === "permission.asked") {
              yield* appendItem("permission", event.data.sessionID, event.id, event.created)
              return
            }
            if (event.type === "form.created") {
              const form = event.data.form
              if (form.metadata?.kind !== "question") return
              const sessionID = Schema.decodeUnknownOption(Session.ID)(form.sessionID)
              if (Option.isNone(sessionID)) return
              yield* appendItem("question", sessionID.value, event.id, event.created)
            }
          }).pipe(Effect.catchCause((cause) => Effect.logWarning("rss notifier error", { cause }))),
        ),
        Effect.forkScoped({ startImmediately: true }),
      )

    const feedUrl = Effect.fn("Rss.feedUrl")(function* (username: string, secret: string | undefined) {
      const derived = secret === undefined ? undefined : tokenFromSecret(username, secret)
      return yield* lock.withPermit(
        Effect.gen(function* () {
          const tokens = yield* readTokens
          const existing = tokens[username]
          const token = derived ?? existing ?? newToken()
          if (existing !== undefined && existing !== token) yield* kv.remove(feedKey(existing))
          if (existing !== token) yield* kv.set(tokensKey, { ...tokens, [username]: token })
          return `/rss/${token}`
        }),
      )
    })

    const feed = Effect.fn("Rss.feed")(function* (token: string, username: string, secret: string | undefined) {
      const expected = secret === undefined ? undefined : tokenFromSecret(username, secret)
      if (expected !== undefined) {
        if (!sameToken(token, expected)) return undefined
        return Option.getOrUndefined(decodeFeed(yield* kv.get(feedKey(expected)))) ?? []
      }
      const tokens = yield* readTokens
      const match = Object.values(tokens).find((stored) => sameToken(token, stored))
      if (match === undefined) return undefined
      return Option.getOrUndefined(decodeFeed(yield* kv.get(feedKey(match)))) ?? []
    })

    return Service.of({ feedUrl, feed })
  }),
)

export const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [Bus.node, KV.node, Session.node],
})
