import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requirePlatformAdminAal2 } from "@/lib/auth/platform-security";
import { createAdminClient } from "@/lib/supabase/admin";
import { obterPlano } from "@/lib/planos/catalogo";

const brl = (n: number) => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
const dt = (v: string | null) => v ? new Date(v).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}) : "—";

export const instant = false;
export default function ContratacoesPage() {
  return <Suspense fallback={<p className="p-5">Carregando contratações...</p>}><ContratacoesConteudo/></Suspense>;
}
async function ContratacoesConteudo() {
  await connection();
  await requirePlatformAdminAal2();
  const admin = createAdminClient();
  const { data, error } = await admin.from("cestas_cobranca_pedidos")
    .select("id,plano,ciclo,metodo,valor_centavos,nome,empresa,email,status,status_cartao,pago_ate,criado_em")
    .order("criado_em",{ascending:false}).limit(100);
  return <main className="app-premium min-h-screen px-5 py-7 text-[#142018]">
    <Link href="/admin/plataforma" className="text-sm font-bold text-emerald-800">Voltar à plataforma</Link>
    <h1 className="mt-4 text-2xl font-black">Contratações online</h1>
    <p className="mt-2 text-sm text-slate-600">Recebimentos verificados pelo Mercado Pago. Crie o ambiente do cliente e atribua o plano apenas após a confirmação; confira também a vigência e eventuais estornos.</p>
    <div className="mt-4 flex flex-wrap gap-3">
      <Link href="/admin/plataforma/nova" className="rounded-xl bg-[#176f3c] px-4 py-3 text-sm font-bold text-white">Nova empresa</Link>
      <Link href="/admin/plataforma/planos" className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-800">Atribuir plano</Link>
    </div>
    {error ? <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm">Registro de cobranças ainda indisponível.</p> : !data?.length ? <p className="mt-6 text-sm text-slate-600">Nenhuma contratação registrada.</p> : <div className="mt-6 grid gap-4 lg:grid-cols-2">{data.map(p => <article key={p.id} className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2"><h2 className="font-black">{p.empresa}</h2><span className={`rounded-full px-3 py-1 text-xs font-bold ${p.status === "pago" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{p.status === "pago" ? "Pagamento confirmado" : p.status}</span></div>
      <p className="mt-2 text-sm">{p.nome} · {p.email}</p>
      <p className="mt-2 text-sm font-bold">{obterPlano(p.plano).nomeComercial} · {p.ciclo} · {p.metodo} · {brl(p.valor_centavos)}</p>
      <p className="mt-2 text-xs text-slate-600">Criado em: {dt(p.criado_em)} · Pago até: {dt(p.pago_ate)}{p.status_cartao ? " · Cartão: " + p.status_cartao : ""}</p>
      <p className="mt-2 break-all text-xs text-slate-500">Pedido: {p.id}</p>
    </article>)}</div>}
  </main>;
}
