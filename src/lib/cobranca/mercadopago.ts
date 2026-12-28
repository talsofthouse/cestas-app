import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.mercadopago.com";
export const SITE_COBRANCA = "https://cestas.talsofthouse.com.br";
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const idPedido = (ref: unknown) => typeof ref === "string" && ref.startsWith("cestas:") && UUID.test(ref.slice(7)) ? ref.slice(7) : null;

export function cobrancaHabilitada() {
  return process.env.CESTAS_BILLING_ENABLED === "true" &&
    Boolean(process.env.MP_ACCESS_TOKEN && process.env.MP_WEBHOOK_SECRET &&
      process.env.MP_COLLECTOR_ID && process.env.SUPABASE_SECRET_KEY &&
      process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export async function mp<T>(path: string, method = "GET", body?: unknown, key?: string): Promise<T> {
  const res = await fetch(API + path, {
    method, cache: "no-store", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + process.env.MP_ACCESS_TOKEN, "Content-Type": "application/json", ...(key ? { "X-Idempotency-Key": key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Mercado Pago HTTP " + res.status);
  return await res.json() as T;
}

export function assinaturaValida(req: Request, id: string) {
  const sig = req.headers.get("x-signature") || "";
  const rid = req.headers.get("x-request-id") || "";
  const ts = sig.match(/(?:^|,)\s*ts=(\d+)/)?.[1];
  const v1 = sig.match(/(?:^|,)\s*v1=([a-f0-9]{64})(?:,|$)/i)?.[1];
  const queryId = new URL(req.url).searchParams.get("data.id");
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret || !ts || !v1 || !rid || !queryId || queryId.toLowerCase() !== id.toLowerCase()) return false;
  const expected = createHmac("sha256", secret).update("id:" + queryId.toLowerCase() + ";request-id:" + rid + ";ts:" + ts + ";").digest();
  return timingSafeEqual(expected, Buffer.from(v1, "hex"));
}
export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
