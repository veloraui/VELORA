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
  verComoAte: string | null;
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

// ---------- Agenda (Fase B) ----------

export type Servico = { id: string; nome: string; duracao_min: number; preco_centavos: number; ativo: number };
export type StatusAgendamento = "marcado" | "concluido" | "faltou" | "cancelado";
export type Agendamento = {
  id: string;
  data: string;
  inicio_min: number;
  fim_min: number;
  status: StatusAgendamento;
  servico_id: string | null;
  servico_nome: string;
  preco_centavos: number;
  observacoes: string | null;
  origem: "profissional" | "cliente";
  cancelado_pela_cliente: number;
  pesquisa_nota: number | null;
  pesquisa_enviada: number;
  cliente_id: string;
  cliente_nome: string;
  cliente_telefone: string;
};
export type IntervaloSemana = { dia: number; inicio: number; fim: number };
export type Folga = { id: string; de: string; ate: string; motivo: string | null };

export const NOMES_STATUS_AGENDAMENTO: Record<StatusAgendamento, string> = {
  marcado: "Marcado",
  concluido: "Atendido",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export const paraHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export function paraMinutos(h: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v <= 1440 ? v : null;
}
export const diaDaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
/** "sáb, 19/12" */
export const diaCurto = (iso: string) => `${DIAS_CURTOS[diaDaSemana(iso)]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "45 min", "1h", "1h30" */
export function duracao(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}
/** "45,90" ou "45" para centavos. */
export function centavosDe(texto: string): number | null {
  const limpo = texto.replace(/[R$\s.]/g, "").replace(",", ".");
  if (limpo === "") return 0;
  const v = Number(limpo);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
}
export const valorEmTexto = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");

export function linkWhatsapp(telefone: string, mensagem?: string): string {
  return `https://wa.me/55${telefone}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""}`;
}
