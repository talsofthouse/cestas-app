import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { planoValido } from "@/lib/planos/catalogo";
import { cobrancaHabilitada } from "@/lib/cobranca/mercadopago";
import CheckoutForm from "./CheckoutForm";

export const metadata = { title: "Contratar | Cestas APP", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ plano?: string; ciclo?: string; pedido?: string }> };
export default function ContratarPage(props: Props) {
  return <Suspense fallback={<main className="min-h-screen bg-[#f3f8f4] p-8 text-[#123c28]">Carregando contratação...</main>}><ContratarConteudo {...props}/></Suspense>;
}
async function ContratarConteudo({ searchParams }: Props) {
  await connection();
  const query = await searchParams;
  const plano = planoValido(query.plano) ? query.plano : "BASICO";
  return (
    <main className="min-h-screen bg-[#f3f8f4] px-4 py-6 text-[#123c28] sm:px-8">
      <div className="mx-auto max-w-[700px]">
        <header className="mb-6 flex items-center justify-between gap-3">
          <Link href="/planos" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold"><ArrowLeft size={18}/> Planos</Link>
          <span className="text-sm font-black tracking-tight">CESTAS APP</span>
        </header>
        <CheckoutForm planoInicial={plano} cicloInicial={query.ciclo === "anual" ? "anual" : "mensal"} pedidoInicial={typeof query.pedido === "string" ? query.pedido : ""} habilitada={cobrancaHabilitada()} />
        <div className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-[#53685a]"><ShieldCheck size={18}/> Pagamento processado pelo Mercado Pago. Não armazenamos dados de cartão.</div>
      </div>
    </main>
  );
}
