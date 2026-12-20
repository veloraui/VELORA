import type { Env } from "../env";
import { intervalosDoDia, type Intervalo } from "./agenda";

// Consultas da agenda que servem tanto ao app da profissional quanto à página pública.

/** Minuto atual do dia em Recife (para não oferecer horário que já passou). */
export function minutoAgoraRecife(agora = new Date()): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(agora)
    .split(":")
    .map(Number);
  return h * 60 + m;
}

export const lerSemana = async (env: Env, profId: string) =>
  (
    await env.DB.prepare(
      `SELECT dia_semana AS dia, inicio_min AS inicio, fim_min AS fim FROM horarios_semana WHERE profissional_id = ? ORDER BY dia_semana, inicio_min`,
    )
      .bind(profId)
      .all<Intervalo & { dia: number }>()
  ).results;

/** Agendamentos que ocupam a agenda no dia (cancelados e faltas não ocupam). */
export const ocupadosNoDia = async (env: Env, profId: string, data: string, ignorar: string | null = null) =>
  (
    await env.DB.prepare(
      `SELECT inicio_min AS inicio, fim_min AS fim FROM agendamentos WHERE profissional_id = ? AND data = ? AND status IN ('marcado', 'concluido') AND id IS NOT ?`,
    )
      .bind(profId, data, ignorar)
      .all<Intervalo>()
  ).results;

export async function intervalosDe(env: Env, profId: string, data: string) {
  const [semana, folgas] = await Promise.all([
    lerSemana(env, profId),
    env.DB.prepare(`SELECT de, ate FROM folgas WHERE profissional_id = ? AND de <= ? AND ate >= ?`).bind(profId, data, data).all<{ de: string; ate: string }>(),
  ]);
  return { intervalos: intervalosDoDia(semana, folgas.results, data), folga: folgas.results.length > 0, temSemana: semana.length > 0 };
}
