import { createHmac, randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANOS, planoValido, precoCobranca } from "@/lib/planos/catalogo";
import { cobrancaHabilitada, json, mp, SITE_COBRANCA } from "@/lib/cobranca/mercadopago";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Pix = { id?: number; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } };
type Sub = { id?: string; init_point?: string };
export async function POST(req: Request) {
  if (!cobrancaHabilitada()) return json({ error: "Pagamento online indisponível no momento." }, 503);
  if (req.headers.get("origin") !== SITE_COBRANCA) return json({ error: "Origem não permitida." }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Formato inválido." }, 415);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Dados inválidos." }, 400);
  const { plano, ciclo, metodo, aceite } = body;
  const nome = typeof body.nome === "string" ? body.nome.trim() : "";
  const empresa = typeof body.empresa === "string" ? body.empresa.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!planoValido(plano) || !["mensal","anual"].includes(ciclo) || !["pix","cartao"].includes(metodo) ||
    aceite !== "sim" || nome.length < 3 || nome.length > 100 || empresa.length < 2 || empresa.length > 120 ||
    email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Confira os dados do cadastro." }, 400);
  const id = randomUUID();
  const amount = precoCobranca(plano, ciclo);
  const months = ciclo === "anual" ? 12 : 1;
  const admin = createAdminClient();
  const ip = (req.headers.get("x-vercel-forwarded-for") || "unknown").split(",")[0].trim();
  const ipHash = createHmac("sha256", process.env.MP_WEBHOOK_SECRET!).update(ip).digest("hex");
  let created = false;
  try {
    const { error } = await admin.rpc("cestas_cobranca_criar", { p_id: id, p_plano: plano, p_ciclo: ciclo, p_metodo: metodo, p_nome: nome, p_empresa: empresa, p_email: email, p_ip_hash: ipHash });
    if (error) return json({ error: error.code === "P0001" ? "Limite de tentativas atingido. Tente novamente mais tarde." : "Não foi possível registrar o pedido." }, error.code === "P0001" ? 429 : 503);
    created = true;
    const { data: saved, error: savedError } = await admin.from("cestas_cobranca_pedidos").select("valor_centavos,meses").eq("id",id).single();
    if (savedError || saved?.valor_centavos !== amount || saved?.meses !== months) throw new Error("Preço divergente no banco");
    // Valida a conta do vendedor antes de criar qualquer cobrança.
    const seller = await mp<{ id: number }>("/users/me");
    if (String(seller.id) !== process.env.MP_COLLECTOR_ID) throw new Error("Conta de vendedor divergente");
    const label = "Cestas APP - " + PLANOS[plano].nomeComercial + " - " + ciclo;
    const ref = "cestas:" + id;
    if (metodo === "pix") {
      const payment = await mp<Pix>("/v1/payments", "POST", {
        description: label, transaction_amount: amount / 100, payment_method_id: "pix", payer: { email },
        external_reference: ref, notification_url: SITE_COBRANCA + "/api/cobranca/webhook?source_news=webhooks",
        date_of_expiration: new Date(Date.now() + 24 * 3600000).toISOString(),
      }, id);
      const qr = payment.point_of_interaction?.transaction_data;
      if (!payment.id || !qr?.qr_code) throw new Error("Pix não gerado");
      const { error: updateError } = await admin.from("cestas_cobranca_pedidos").update({ mp_payment_id: String(payment.id) }).eq("id", id);
      if (updateError) throw new Error("Falha ao associar pagamento");
      return json({ pedido: id, qr: qr.qr_code, image: qr.qr_code_base64 });
    }
    const sub = await mp<Sub>("/preapproval", "POST", {
      reason: label, external_reference: ref, payer_email: email, status: "pending",
      back_url: SITE_COBRANCA + "/contratar?pedido=" + id,
      auto_recurring: { frequency: months, frequency_type: "months", transaction_amount: amount / 100, currency_id: "BRL" },
    }, id);
    if (!sub.id || !sub.init_point) throw new Error("Checkout não gerado");
    const url = new URL(sub.init_point);
    if (url.protocol !== "https:" || !["www.mercadopago.com.br","mercadopago.com.br","www.mercadopago.com","mercadopago.com"].includes(url.hostname)) throw new Error("URL de checkout inválida");
    const { error: updateError } = await admin.from("cestas_cobranca_pedidos").update({ mp_preapproval_id: sub.id }).eq("id", id);
    if (updateError) throw new Error("Falha ao associar assinatura");
    return json({ pedido: id, checkout: url.toString() });
  } catch {
    if (created) await admin.from("cestas_cobranca_pedidos").update({ status: "falhou" }).eq("id", id).eq("status", "pendente");
    return json({ error: "Não foi possível abrir o pagamento. Nenhuma confirmação foi registrada. Se já pagou, contate o suporte antes de tentar novamente." }, 502);
  }
}
