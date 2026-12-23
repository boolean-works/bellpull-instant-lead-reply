import type { Booking } from "@/engine/availability"
import type { Thread } from "@/engine/types"

/**
 * Where real (Twilio) threads live. Memory is per server instance, fine for a
 * trial. Upstash Redis (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN) is
 * the durable option and is unverified: we don't have an account.
 */
export interface Store {
  kind: "memory" | "upstash"
  get(phone: string): Promise<Thread | null>
  save(thread: Thread): Promise<void>
  list(): Promise<Thread[]>
  bookings(): Promise<Booking[]>
}

const mem = new Map<string, Thread>()
const memoryStore: Store = {
  kind: "memory",
  async get(phone) { return mem.get(phone) ?? null },
  async save(t) { mem.set(t.phone, t) },
  async list() { return [...mem.values()] },
  async bookings() { return [...mem.values()].flatMap((t) => (t.booking ? [t.booking] : [])) },
}

function upstash(url: string, token: string): Store {
  const cmd = async (...args: string[]) => {
    const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(args), cache: "no-store" })
    if (!res.ok) throw new Error(`Upstash ${res.status}`)
    return ((await res.json()) as { result: unknown }).result
  }
  return {
    kind: "upstash",
    async get(phone) { const r = await cmd("HGET", "bellpull:threads", phone); return r ? (JSON.parse(String(r)) as Thread) : null },
    async save(t) { await cmd("HSET", "bellpull:threads", t.phone, JSON.stringify(t)) },
    async list() { const r = (await cmd("HVALS", "bellpull:threads")) as string[]; return (r ?? []).map((s) => JSON.parse(s) as Thread) },
    async bookings() { return (await this.list()).flatMap((t) => (t.booking ? [t.booking] : [])) },
  }
}

export function getStore(): Store {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  return url && token ? upstash(url, token) : memoryStore
}
