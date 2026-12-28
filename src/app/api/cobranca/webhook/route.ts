import { createAdminClient } from "@/lib/supabase/admin";
import { assinaturaValida, cobrancaHabilitada, idPedido, json, mp } from "@/lib/cobranca/mercadopago";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Payment = { id: number; status: string; transaction_amount: number; currency_id: string; collector_id: number; external_reference?: string; date_approved?: string; date_last_updated?: string; metadata?: { preapproval_id?: string } };
type Subscription = { id: string; external_reference?: string; status: string };
type Authorized = { preapproval_id?: string; payment?: { id?: number } };
const safeId = /^[A-Za-z0-9_-]{1,80}$/;
export function GET() { return json({ ok: true }); }

export async function POST(req: Request) {
  if (!cobrancaHabilitada()) return json({ ok: false }, 503);
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const id = String(url.searchParams.get("data.id") || "");
  const type = body?.type || url.searchParams.get("type");
  if (!safeId.test(id) || !assinaturaValida(req, id)) return json({ ok: false }, 401);
  const admin = createAdminClient();
  try {
    let pagamento: Payment | undefined;
    let pedido: string | null = null;
    let subId: string | null = null;
    if (type === "payment") {
      pagamento = await mp<Payment>("/v1/payments/" + id);
      pedido = idPedido(pagamento.external_reference);
      if (pagamento.metadata?.preapproval_id && safeId.test(pagamento.metadata.preapproval_id)) subId = pagamento.metadata.preapproval_id;
    } else if (type === "subscription_authorized_payment" || type === "authorized_payment") {
      const charge = await mp<Authorized>("/authorized_payments/" + id);
      if (!charge.preapproval_id || !safeId.test(charge.preapproval_id) || !charge.payment?.id) return json({ ok: true });
      subId = charge.preapproval_id;
      pagamento = await mp<Payment>("/v1/payments/" + charge.payment.id);
    } else if (type === "subscription_preapproval" || type === "preapproval") {
      const sub = await mp<Subscription>("/preapproval/" + id);
      const ref = idPedido(sub.external_reference);
      if (!ref || sub.id !== id) return json({ ok: true });
      // Autorização do cartão não representa pagamento. Apenas registra estado da renovação.
      const { error } = await admin.from("cestas_cobranca_pedidos").update({ status_cartao: sub.status, mp_preapproval_id: id }).eq("id", ref).eq("metodo", "cartao");
      if (error) throw error;
      return json({ ok: true });
    } else return json({ ok: true });
    if (!pagamento || !pagamento.id || String(pagamento.collector_id) !== process.env.MP_COLLECTOR_ID || pagamento.currency_id !== "BRL") return json({ ok: true });
    if (subId) {
      const sub = await mp<Subscription>("/preapproval/" + subId);
      const ref = idPedido(sub.external_reference);
      if (!ref || sub.id !== subId || (pedido && pedido !== ref)) return json({ ok: true });
      pedido = ref;
    }
    if (!pedido) return json({ ok: true });
    const { data: order, error: orderError } = await admin.from("cestas_cobranca_pedidos").select("metodo,valor_centavos,mp_payment_id,mp_preapproval_id").eq("id", pedido).maybeSingle();
    if (orderError) throw orderError;
    if (!order || Math.round(pagamento.transaction_amount * 100) !== order.valor_centavos) return json({ ok: true });
    if (order.metodo === "pix" && order.mp_payment_id && order.mp_payment_id !== String(pagamento.id)) return json({ ok: true });
    if (order.metodo === "cartao" && (!subId || (order.mp_preapproval_id && order.mp_preapproval_id !== subId))) return json({ ok: true });
    const { error } = await admin.rpc("cestas_cobranca_registrar_pagamento", {
      p_pedido: pedido, p_pagamento: String(pagamento.id), p_status: pagamento.status,
      p_centavos: Math.round(pagamento.transaction_amount * 100),
      p_aprovado_em: pagamento.date_approved || null, p_atualizado_em: pagamento.date_last_updated || null,
    });
    if (error) throw error;
    return json({ ok: true });
  } catch {
    // Permite nova tentativa do Mercado Pago; nunca aprova a partir do corpo do webhook.
    return json({ ok: false }, 500);
  }
}
