// Regras puras da agenda (sem banco), cobertas por testes. Servem também à página pública (Fase C).

export type Intervalo = { inicio: number; fim: number }; // minutos desde a meia-noite
export type Folga = { de: string; ate: string };

/** "09:30" para 570. Devolve null se não for uma hora válida. */
export function paraMinutos(hora: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hora.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : hora.trim() === "24:00" ? 1440 : null;
}

/** 570 para "09:30". */
export const paraHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Dia da semana (0 = domingo) de uma data AAAA-MM-DD. */
export const diaDaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

export const dataValida = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && new Date(`${v}T12:00:00Z`).toISOString().startsWith(v);

export const sobrepoe = (a: Intervalo, b: Intervalo) => a.inicio < b.fim && b.inicio < a.fim;

/** Intervalos de atendimento de um dia: os da semana, ou nenhum se o dia cair numa folga. */
export function intervalosDoDia(semana: (Intervalo & { dia: number })[], folgas: Folga[], data: string): Intervalo[] {
  if (folgas.some((f) => f.de <= data && data <= f.ate)) return [];
  const dia = diaDaSemana(data);
  return semana.filter((h) => h.dia === dia).map(({ inicio, fim }) => ({ inicio, fim })).sort((a, b) => a.inicio - b.inicio);
}

/** Confere os intervalos de um dia: horários válidos, fim depois do início e sem sobreposição. */
export function problemaNosIntervalos(intervalos: Intervalo[]): string | null {
  const ord = [...intervalos].sort((a, b) => a.inicio - b.inicio);
  for (let i = 0; i < ord.length; i++) {
    if (ord[i].fim <= ord[i].inicio) return "O fim de cada horário precisa ser depois do início.";
    if (i > 0 && ord[i].inicio < ord[i - 1].fim) return "Dois horários do mesmo dia estão se sobrepondo.";
  }
  return ord.length > 4 ? "Use no máximo 4 intervalos por dia." : null;
}

/**
 * Horários de início livres para um serviço: cabem inteiros dentro de um intervalo de atendimento,
 * não batem com nenhum agendamento e começam a cada `passo` minutos (a partir do início do intervalo).
 * `aPartirDe` corta o que já passou (hoje).
 */
export function horariosLivres(intervalos: Intervalo[], ocupados: Intervalo[], duracao: number, passo = 15, aPartirDe = 0): number[] {
  const livres: number[] = [];
  for (const iv of intervalos) {
    for (let ini = iv.inicio; ini + duracao <= iv.fim; ini += passo) {
      if (ini < aPartirDe) continue;
      const proposta = { inicio: ini, fim: ini + duracao };
      if (!ocupados.some((o) => sobrepoe(o, proposta))) livres.push(ini);
    }
  }
  return livres;
}

/** Está todo dentro do horário de atendimento do dia? */
export const dentroDoAtendimento = (intervalos: Intervalo[], p: Intervalo) => intervalos.some((iv) => iv.inicio <= p.inicio && p.fim <= iv.fim);

/** Sugestão para quem ainda não configurou: segunda a sábado, 9h às 18h, com pausa das 12h às 13h. */
export const SEMANA_SUGERIDA: (Intervalo & { dia: number })[] = [1, 2, 3, 4, 5, 6].flatMap((dia) => [
  { dia, inicio: 540, fim: 720 },
  { dia, inicio: 780, fim: 1080 },
]);

const numeroDoDia = (iso: string) => Math.round(Date.parse(`${iso}T12:00:00Z`) / 86400000);

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Minutos de agora (dia `hoje`, minuto `agoraMin`) até o minuto `inicio` do dia `data`. Negativo se já passou. */
export const minutosAte = (hoje: string, agoraMin: number, data: string, inicio: number) =>
  (numeroDoDia(data) - numeroDoDia(hoje)) * 1440 + inicio - agoraMin;

/** Primeiro minuto do dia `data` que a cliente pode marcar pela página: agora mais a antecedência mínima. */
export const inicioMinimo = (hoje: string, agoraMin: number, antecedenciaMin: number, data: string) =>
  Math.max(0, antecedenciaMin - minutosAte(hoje, agoraMin, data, 0));
