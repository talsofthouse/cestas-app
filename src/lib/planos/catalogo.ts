export const PLANOS = {
  BASICO: {
    codigo: "BASICO",
    nome: "Básico",
    nomeComercial: "Básico",
    mensalidadeCentavos: 4990,
    descricao: "Venda, entrega e controle de estoque em uma operação enxuta.",
    publico: "Pequenos distribuidores iniciando a gestão digital",
    destaque: false,
    recursos: [
      "Cadastro de clientes e tipos de cesta",
      "Estoque central e carga por quantidade",
      "Vendas e entregas pelo celular",
      "Recebimentos e movimentações essenciais",
      "Devoluções e avarias com controle",
      "Permissões por usuário",
    ],
  },
  PRO: {
    codigo: "PRO",
    nome: "Pro",
    nomeComercial: "Pro",
    mensalidadeCentavos: 12000,
    descricao: "Rastreabilidade e produtividade para equipes em crescimento.",
    publico: "Empresas com entregadores, rotas e volume operacional maior",
    destaque: true,
    recursos: [
      "Tudo do Básico",
      "Controle individual de volumes e QR Code",
      "Conferência de recebimento e entrega",
      "Roteirização e operação em campo",
      "Recursos offline com sincronização",
      "Indicadores de entregadores e gestão",
      "Relatórios operacionais e de vendas",
    ],
  },
  PREMIUM: {
    codigo: "PREMIUM",
    nome: "Premium",
    nomeComercial: "Profissional",
    mensalidadeCentavos: 20000,
    descricao: "Gestão executiva, inteligência financeira e auditoria.",
    publico: "Operações que exigem governança e análises aprofundadas",
    destaque: false,
    recursos: [
      "Tudo do Pro",
      "Prestação de contas e conciliações",
      "Crédito corporativo e repasses",
      "Dashboard executivo e relatórios avançados",
      "Auditoria de devoluções e estoque",
      "Gestão operacional e qualidade",
      "Controles avançados de permissões",
    ],
  },
} as const;

export type PlanoCodigo = keyof typeof PLANOS;
export const ORDEM_PLANOS: PlanoCodigo[] = ["BASICO", "PRO", "PREMIUM"];

export function planoValido(valor: unknown): valor is PlanoCodigo {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(PLANOS, valor);
}

export function formatarMensalidade(codigo: PlanoCodigo): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(PLANOS[codigo].mensalidadeCentavos / 100);
}

export function obterPlano(codigo: unknown) {
  return PLANOS[planoValido(codigo) ? codigo : "BASICO"];
}

// Migração comercial progressiva: empresas preexistentes permanecem Premium.
// Limites de usuários seguem o contrato individual já registrado na empresa.
// O catálogo não executa cobrança nem bloqueia movimentações por conta própria.

export type CicloCobranca = "mensal" | "anual";
export function precoCobranca(codigo: PlanoCodigo, ciclo: CicloCobranca): number {
  return PLANOS[codigo].mensalidadeCentavos * (ciclo === "anual" ? 10 : 1);
}
export function formatarPrecoCobranca(codigo: PlanoCodigo, ciclo: CicloCobranca): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(precoCobranca(codigo, ciclo) / 100);
}
