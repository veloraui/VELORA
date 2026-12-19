export class ErroApi extends Error {
  constructor(
    mensagem: string,
    public status: number,
    public codigo?: string,
  ) {
    super(mensagem);
  }
}

export async function api<T>(caminho: string, opcoes: { metodo?: "GET" | "POST"; corpo?: unknown } = {}): Promise<T> {
  const resp = await fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? (opcoes.corpo ? "POST" : "GET"),
    headers: opcoes.corpo ? { "Content-Type": "application/json" } : undefined,
    body: opcoes.corpo ? JSON.stringify(opcoes.corpo) : undefined,
    credentials: "same-origin",
  });
  const dados = (await resp.json().catch(() => ({}))) as { erro?: string; codigo?: string };
  if (!resp.ok) throw new ErroApi(dados.erro ?? "Algo deu errado. Tente de novo.", resp.status, dados.codigo);
  return dados as T;
}

export type Estado = {
  ambiente: "local" | "producao";
  google: "google" | "simulado" | "desligado";
  logado: boolean;
  diasTeste: number;
  precoCentavos: number;
};

export type Status = "em_teste" | "ativa" | "em_atraso" | "suspensa" | "cancelada";

export type Eu = {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  telefone: string | null;
  slug: string;
  status: Status;
  temSenha: boolean;
  temGoogle: boolean;
  somenteLeitura: boolean;
  hoje: string;
};

export const NOMES_STATUS: Record<Status, string> = {
  em_teste: "Em teste",
  ativa: "Ativa",
  em_atraso: "Em atraso",
  suspensa: "Suspensa",
  cancelada: "Cancelada",
};

/** Conta suspensa ou cancelada só vê a tela de assinatura, para pagar e voltar. */
export const bloqueada = (s: Status) => s === "suspensa" || s === "cancelada";

const formatoDia = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
/** AAAA-MM-DD (já no dia de Recife) para DD/MM/AAAA. */
export const dia = (iso: string | null | undefined) => (iso ? formatoDia.format(new Date(`${iso}T12:00:00Z`)) : "—");

const formatoDiaLongo = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "numeric", month: "long" });
/** AAAA-MM-DD para "29 de dezembro". */
export const diaLongo = (iso: string) => formatoDiaLongo.format(new Date(`${iso}T12:00:00Z`));

const formatoData = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", dateStyle: "short" });
export const dataRecife = (iso: string) => formatoData.format(new Date(iso));

/** Dias de a até b (AAAA-MM-DD). */
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

export const reais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2).replace(".", ",")}`;

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

export function formatarTelefone(t: string | null): string {
  if (!t) return "—";
  return t.length === 11 ? t.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3") : t.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
}

/** Máscara enquanto digita: 000.000.000-00 */
export function mascararCpf(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

/** Máscara enquanto digita: (00) 00000-0000 */
export function mascararTelefone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export type Assinatura = {
  hoje: string;
  status: Status;
  fimDoTeste: string;
  proximoVencimento: string;
  diaAncora: number;
  cancelarNoVencimento: boolean;
  apagarEm: string | null;
  criadaEm: string;
  precoCentavos: number;
  diasTeste: number;
  diasCarencia: number;
  diasAntecedencia: number;
  pendente: {
    id: string;
    valor_centavos: number;
    vencimento: string;
    valida_ate: string;
    pix_copia_cola: string | null;
    pix_qr_base64: string | null;
    pix_link: string | null;
  } | null;
  podeGerarPix: boolean;
  simulado: boolean;
  pagamentos: { id: string; competencia: string; valor_centavos: number; paga_em: string }[];
};
