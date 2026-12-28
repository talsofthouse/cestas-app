"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CreditCard, QrCode, CheckCircle2, Lock, Loader2 } from "lucide-react";
import { ORDEM_PLANOS, PLANOS, formatarPrecoCobranca, type PlanoCodigo, type CicloCobranca } from "@/lib/planos/catalogo";

type Status = { status?: string; reference?: string; paidUntil?: string; error?: string };
const campo = "mt-1 w-full rounded-xl border border-[#d7e3da] bg-white px-3 py-3 text-sm text-[#123c28] outline-none focus:border-[#176f3c] focus:ring-2 focus:ring-[#b8dec2]";

export default function CheckoutForm({ planoInicial, cicloInicial, pedidoInicial, habilitada }: {
  planoInicial: PlanoCodigo; cicloInicial: CicloCobranca; pedidoInicial: string; habilitada: boolean;
}) {
  const [plano, setPlano] = useState(planoInicial);
  const [ciclo, setCiclo] = useState(cicloInicial);
  const [metodo, setMetodo] = useState<"pix" | "cartao">("pix");
  const [pedido, setPedido] = useState(pedidoInicial);
  const [status, setStatus] = useState<Status>({});
  const [pix, setPix] = useState<{ qr: string; image?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!pedido) return;
    let mounted = true;
    const refresh = async () => {
      try {
        const r = await fetch("/api/cobranca/status?pedido=" + encodeURIComponent(pedido), { cache: "no-store" });
        const data = await r.json() as Status;
        if (mounted) setStatus(data);
      } catch { /* Retentar na próxima consulta, sem assumir pagamento. */ }
    };
    void refresh();
    const timer = setInterval(refresh, 12000);
    return () => { mounted = false; clearInterval(timer); };
  }, [pedido]);

  async function pagar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !habilitada) return;
    setBusy(true); setErro("");
    const dados = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const r = await fetch("/api/cobranca/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...dados, plano, ciclo, metodo }) });
      const data = await r.json();
      if (!r.ok || !data.pedido) throw new Error(data.error || "Não foi possível iniciar a contratação.");
      setPedido(data.pedido);
      window.history.replaceState(null, "", "/contratar?pedido=" + encodeURIComponent(data.pedido));
      if (data.checkout) window.location.assign(data.checkout);
      else if (data.qr) setPix({ qr: data.qr, image: data.image });
    } catch (e) { setErro(e instanceof Error ? e.message : "Falha ao iniciar pagamento."); }
    finally { setBusy(false); }
  }

  if (pedido) return (
    <section className="rounded-3xl border border-[#d7e3da] bg-white p-6 shadow-sm" aria-live="polite">
      {status.status === "pago" ? <><CheckCircle2 size={40} className="text-[#176f3c]"/><h1 className="mt-4 text-2xl font-black">Pagamento confirmado</h1><p className="mt-2 text-sm">Nossa equipe validará seu cadastro e enviará as instruções de acesso ao e-mail informado. Guarde o número do pedido.</p></>
      : <><h1 className="text-2xl font-black">{status.status === "estornado" ? "Pagamento estornado" : status.status === "falhou" ? "Não foi possível concluir" : "Aguardando confirmação"}</h1>
      <p className="mt-2 text-sm">O acesso só será disponibilizado após a confirmação do Mercado Pago e a criação do ambiente pela equipe.</p></>}
      <p className="mt-3 break-all text-xs text-[#53685a]">Pedido: {pedido}</p>
      {pix && status.status !== "pago" && status.status !== "estornado" && <div className="mt-5 rounded-2xl border border-[#d7e3da] p-4">
        {pix.image && <img src={"data:image/png;base64," + pix.image} width={220} height={220} alt="QR Code Pix do Mercado Pago" className="mx-auto"/>}
        <p className="mt-2 break-all rounded-xl bg-[#edf5ef] p-3 text-xs">{pix.qr}</p>
        <button type="button" className="mt-3 w-full rounded-xl bg-[#174b31] py-3 text-sm font-bold text-white" onClick={async () => { try { await navigator.clipboard.writeText(pix.qr); setCopiado(true); } catch { setCopiado(false); } }}>{copiado ? "Código copiado" : "Copiar código Pix"}</button>
      </div>}
      {status.error && <p className="mt-4 text-sm text-red-700">{status.error}</p>}
      <a href="/planos" className="mt-5 inline-block text-sm font-bold underline">Voltar aos planos</a>
    </section>
  );

  return (
    <section className="rounded-3xl border border-[#d7e3da] bg-white p-5 shadow-sm sm:p-8">
      <h1 className="text-3xl font-black tracking-tight">Contrate o Cestas APP</h1>
      <p className="mt-2 text-sm text-[#53685a]">Escolha seu plano, ciclo e forma de pagamento.</p>
      <form onSubmit={pagar} className="mt-6 space-y-5">
        <label className="block text-sm font-bold">Plano<select value={plano} onChange={e => setPlano(e.target.value as PlanoCodigo)} className={campo}>{ORDEM_PLANOS.map(p => <option key={p} value={p}>{PLANOS[p].nomeComercial}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3">
          {(["mensal", "anual"] as const).map(item => <button type="button" key={item} aria-pressed={ciclo === item} onClick={() => setCiclo(item)} className={`rounded-2xl border p-3 text-left ${ciclo === item ? "border-[#176f3c] bg-[#edf5ef]" : "border-[#d7e3da]"}`}><span className="block text-xs font-bold">{item === "mensal" ? "Mensal" : "Anual · 2 meses grátis"}</span><strong className="mt-2 block text-lg">{formatarPrecoCobranca(plano, item)}</strong><span className="text-xs">{item === "mensal" ? "1 mês de acesso" : "12 meses de acesso"}</span></button>)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {([{ id: "pix", label: "Pix", icon: QrCode }, { id: "cartao", label: "Cartão recorrente", icon: CreditCard }] as const).map(item => <button type="button" key={item.id} aria-pressed={metodo === item.id} onClick={() => setMetodo(item.id)} className={`flex min-h-16 items-center gap-2 rounded-xl border px-3 text-left text-sm font-bold ${metodo === item.id ? "border-[#176f3c] bg-[#edf5ef]" : "border-[#d7e3da]"}`}><item.icon size={21}/>{item.label}</button>)}
        </div>
        <p className="text-xs text-[#53685a]">{metodo === "pix" ? "Pagamento único do período escolhido. A renovação será manual." : "O cartão será cadastrado no Mercado Pago, com renovação automática no ciclo escolhido. Cancele a renovação pelo Mercado Pago."}</p>
        <label className="block text-sm font-bold">Nome do responsável<input className={campo} name="nome" required minLength={3} maxLength={100} autoComplete="name"/></label>
        <label className="block text-sm font-bold">Nome da empresa<input className={campo} name="empresa" required minLength={2} maxLength={120} autoComplete="organization"/></label>
        <label className="block text-sm font-bold">E-mail para receber o acesso<input className={campo} name="email" type="email" required maxLength={190} autoComplete="email"/></label>
        <label className="flex items-start gap-2 text-xs leading-relaxed text-[#53685a]"><input type="checkbox" name="aceite" value="sim" required className="mt-1"/><span>Confirmo o plano, o ciclo e a forma de pagamento escolhidos. Entendo que a equipe criará meu ambiente após a confirmação do pagamento{metodo === "cartao" ? " e que a renovação no cartão é automática até ser cancelada" : ""}.</span></label>
        <div className="rounded-xl bg-[#edf5ef] p-4"><span className="text-xs font-semibold">Total do período</span><strong className="block text-2xl">{formatarPrecoCobranca(plano, ciclo)}</strong></div>
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        {!habilitada && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Pagamento online ainda em configuração. Nenhuma cobrança será realizada.</p>}
        <button type="submit" disabled={busy || !habilitada} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#174b31] px-4 py-4 font-bold text-white disabled:opacity-50">{busy ? <Loader2 size={18} className="animate-spin"/> : <Lock size={18}/>} {busy ? "Preparando pagamento..." : "Continuar para pagamento"}</button>
      </form>
    </section>
  );
}
