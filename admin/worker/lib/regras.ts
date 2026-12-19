// Regras de negócio puras (sem banco), usadas pela API e cobertas por testes.

export const FUSO = "America/Recife";
// Valores padrão. Os que valem de verdade ficam na tabela configuracoes (worker/lib/config.ts).
export const DIAS_TESTE = 10;
export const DIAS_CARENCIA = 5;

export const STATUS = ["em_teste", "ativa", "em_atraso", "suspensa", "cancelada"] as const;
export type Status = (typeof STATUS)[number];

export const somenteDigitos = (s: string) => s.replace(/\D/g, "");

/** Confere os dois dígitos verificadores do CPF. */
export function cpfValido(entrada: string): boolean {
  const cpf = somenteDigitos(entrada);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (ate: number) => {
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(cpf[i]) * (ate + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

export const formatarCpf = (cpf: string) => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

/** Telefone brasileiro com DDD: 10 dígitos (fixo) ou 11 (celular). Vazio é permitido. */
export function telefoneValido(tel: string): boolean {
  const d = somenteDigitos(tel);
  return d.length === 0 || d.length === 10 || d.length === 11;
}

/** WhatsApp: celular brasileiro com DDD, 11 dígitos começando o número por 9. Obrigatório no app. */
export function whatsappValido(tel: string): boolean {
  return /^[1-9][1-9]9\d{8}$/.test(somenteDigitos(tel));
}

// ---------- Slug (endereço <slug>.veloraui.com.br) ----------

export const SLUGS_RESERVADOS = new Set([
  "admin", "app", "api", "www", "mail", "email", "smtp", "ftp", "blog", "ajuda", "suporte", "help",
  "status", "static", "assets", "cdn", "img", "dev", "teste", "test", "staging", "velora", "veloraui",
  "login", "entrar", "cadastro", "conta", "pagamento", "pix", "agenda", "agendar", "site", "loja",
]);

export function slugDe(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Devolve a mensagem de erro, ou null se o slug serve. */
export function problemaNoSlug(slug: string): string | null {
  if (slug.length < 3 || slug.length > 40) return "O endereço precisa ter de 3 a 40 caracteres.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return "Use só letras minúsculas sem acento, números e hífen.";
  if (SLUGS_RESERVADOS.has(slug) || slug.startsWith("excluida-")) return "Esse endereço é reservado pelo Vélora.";
  return null;
}

// ---------- Datas no fuso de Recife ----------

/** Data de hoje em Recife, no formato AAAA-MM-DD. */
export function hojeRecife(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

const paraData = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
const deData = (d: Date) => d.toISOString().slice(0, 10);

export function somarDias(iso: string, dias: number): string {
  const d = paraData(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return deData(d);
}

const ultimoDiaDoMes = (ano: number, mes0: number) => new Date(Date.UTC(ano, mes0 + 1, 0)).getUTCDate();

/** Vencimento do mês: o dia âncora ou, se o mês for mais curto, o último dia dele. */
export function vencimentoNoMes(ano: number, mes0: number, diaAncora: number): string {
  return deData(new Date(Date.UTC(ano, mes0, Math.min(diaAncora, ultimoDiaDoMes(ano, mes0)))));
}

/** Vencimento seguinte, N meses depois, sempre voltando ao dia âncora quando o mês tem esse dia. */
export function somarMeses(iso: string, meses: number, diaAncora: number): string {
  const d = paraData(iso);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + meses;
  return vencimentoNoMes(Math.floor(total / 12), total % 12, diaAncora);
}

/** Datas de uma profissional que começa hoje. Sem teste grátis, a primeira mensalidade vence hoje. */
export function datasIniciais(hoje: string, comTeste: boolean, diasTeste = DIAS_TESTE) {
  const fimDoTeste = comTeste ? somarDias(hoje, diasTeste) : hoje;
  return {
    fimDoTeste,
    diaAncora: Number(fimDoTeste.slice(8, 10)),
    proximoVencimento: fimDoTeste,
    status: (comTeste ? "em_teste" : "em_atraso") as Status,
  };
}
