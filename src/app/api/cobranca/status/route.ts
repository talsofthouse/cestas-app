import { createAdminClient } from "@/lib/supabase/admin";
import { cobrancaHabilitada, json, UUID } from "@/lib/cobranca/mercadopago";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!cobrancaHabilitada()) return json({ error: "Consulta de pagamento indisponível." }, 503);
  const id = new URL(req.url).searchParams.get("pedido") || "";
  if (!UUID.test(id)) return json({ error: "Pedido inválido." }, 400);
  const { data, error } = await createAdminClient().from("cestas_cobranca_pedidos").select("status,pago_ate").eq("id", id).maybeSingle();
  if (error) return json({ error: "Não foi possível consultar o pedido." }, 503);
  if (!data) return json({ error: "Pedido não encontrado." }, 404);
  // Nunca expor nome, e-mail, empresa, token ou identificadores do provedor.
  return json({ status: data.status, paidUntil: data.pago_ate });
}
