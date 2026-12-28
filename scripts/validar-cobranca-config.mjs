// Checks only provider connectivity, never creates a payment or prints credentials.
// Preserve normal builds while the billing feature is off.
const active = process.env.CESTAS_BILLING_ENABLED === "true";
const access = process.env.MP_ACCESS_TOKEN;
const webhook = process.env.MP_WEBHOOK_SECRET;
const secret = process.env.SUPABASE_SECRET_KEY;
const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
let ok = false;
if (!access || !webhook || !secret || !base) {
  console.log("[cestas-billing] credenciais incompletas; checkout desativado");
} else {
  try {
    const db = new URL(base);
    if (db.protocol !== "https:" || db.hostname !== "pwnaldrxjnyovlhudxan.supabase.co" || db.username || db.password || db.port || db.pathname !== "/" || db.search || db.hash) throw new Error("ambiente do banco incorreto");
    const seller = await fetch("https://api.mercadopago.com/users/me", {
      headers: { Authorization: "Bearer " + access }, redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!seller.ok) {
      console.log("[cestas-billing] Mercado Pago HTTP " + seller.status);
    } else {
      const { id } = await seller.json();
      const sellerId = String(id);
      const expected = process.env.MP_COLLECTOR_ID;
      if (!/^\d{1,20}$/.test(sellerId) || (typeof id === "number" && !Number.isSafeInteger(id)) || (expected && sellerId !== expected)) throw new Error("vendedor inválido");
      console.log("[cestas-billing] Mercado Pago: conta autenticada");
      const dbCheck = await fetch(db.origin + "/rest/v1/cestas_cobranca_pedidos?select=id&limit=0", {
        headers: { apikey: secret }, redirect: "error", signal: AbortSignal.timeout(15000),
      });
      console.log("[cestas-billing] Supabase HTTP " + dbCheck.status);
      ok = dbCheck.ok;
    }
  } catch {
    console.log("[cestas-billing] verificacao de conectividade falhou; sem cobrancas");
  }
}
if (active && !ok) {
  console.error("[cestas-billing] bloqueado: pagamento online nao validado");
  process.exitCode = 1;
}
