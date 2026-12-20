// Share-to-unlock counter. Stores only a count per random share code: no names, emails or IPs.
import { getStore } from "@netlify/blobs";

const H = { "content-type": "application/json", "cache-control": "no-store" };
const OK = /^[a-z0-9]{8}$/;

export default async (req) => {
  const store = getStore({ name: "refs", consistency: "strong" });
  if (req.method === "POST") {
    let c = "";
    try { c = String((await req.json()).c || ""); } catch (e) {}
    if (!OK.test(c)) return new Response('{"ok":false}', { status: 400, headers: H });
    const n = Number(await store.get(c)) || 0;
    await store.set(c, String(Math.min(n + 1, 1000000)));
    return new Response('{"ok":true}', { headers: H });
  }
  const c = new URL(req.url).searchParams.get("c") || "";
  if (!OK.test(c)) return new Response('{"n":0}', { status: 400, headers: H });
  const n = Number(await store.get(c)) || 0;
  return new Response(JSON.stringify({ n }), { headers: H });
};

export const config = { path: "/api/ref" };
