import type { Env } from "../env";
import { registrarSistema } from "./auditoria";
import { confirmarPagamento, dadosEmailCobranca, gerarCobranca, type Cobranca, type ProfissionalCobranca } from "./cobranca";
import { enviarEmail } from "./email";
import { modelos } from "./modelos-email";
import { gateway } from "./pix";
import { DIAS_CARENCIA, hojeRecife, somarDias, type Status } from "./regras";

// Automações diárias (Cron Trigger às 08:00 de Recife). Cada passo pode rodar de novo sem duplicar nada.
// "hoje" vem de fora para o simulador do painel poder testar qualquer dia.

const DIAS_ANTECEDENCIA = 3;
const DIAS_SUSPENSA_ATE_CANCELAR = 30;
const DIAS_RETENCAO = 120;

export type Resumo = {
  dia: string;
  pagamentosConferidos: number;
  emAtraso: number;
  suspensas: number;
  canceladas: number;
  cobrancasGeradas: number;
  cobrancasExpiradas: number;
  emails: number;
  erros: string[];
};

type Prof = ProfissionalCobranca & { fim_do_teste: string; suspensa_em: string | null };

export async function rodarAutomacoes(env: Env, hoje: string, origem: "cron" | "simulador"): Promise<Resumo> {
  // Na simulação, as datas gravadas usam o meio-dia do dia simulado; no cron, a hora real.
  const agoraIso = origem === "simulador" ? `${hoje}T15:00:00.000Z` : new Date().toISOString();
  const r: Resumo = {
    dia: hoje,
    pagamentosConferidos: 0,
    emAtraso: 0,
    suspensas: 0,
    canceladas: 0,
    cobrancasGeradas: 0,
    cobrancasExpiradas: 0,
    emails: 0,
    erros: [],
  };
  const execucao = await env.DB.prepare(`INSERT INTO execucoes_automacoes (dia, origem, inicio) VALUES (?, ?, ?) RETURNING id`)
    .bind(hoje, origem, new Date().toISOString())
    .first<{ id: number }>();

  const email = async (chave: string, prof: Prof, m: { assunto: string; html: string }) => {
    const s = await enviarEmail(env, { chave, profissionalId: prof.id, para: prof.email, assunto: m.assunto, html: m.html }, agoraIso);
    if (s === "enviado") r.emails++;
    if (s === "falhou") r.erros.push(`E-mail "${m.assunto}" para ${prof.email} falhou`);
  };
  const tentar = async (rotulo: string, f: () => Promise<void>) => {
    try {
      await f();
    } catch (e) {
      console.error(rotulo, e);
      r.erros.push(`${rotulo}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    }
  };
  const mudarStatus = async (prof: Prof, para: Status, motivo: string, extra = "", binds: unknown[] = []) => {
    await env.DB.batch([
      env.DB.prepare(`UPDATE profissionais SET status = ?, atualizada_em = ?${extra} WHERE id = ? AND status = ?`).bind(
        para,
        agoraIso,
        ...binds,
        prof.id,
        prof.status,
      ),
      env.DB.prepare(
        `INSERT INTO historico_status (profissional_id, de, para, quando, origem, motivo) VALUES (?, ?, ?, ?, 'automatico', ?)`,
      ).bind(prof.id, prof.status, para, agoraIso, motivo),
    ]);
    await registrarSistema(env, "status_automatico", {
      profissionalId: prof.id,
      antes: { status: prof.status },
      depois: { status: para },
      motivo,
    }, origem);
  };
  const cobrancaPendente = (profId: string, vencimento: string) =>
    env.DB.prepare(`SELECT * FROM cobrancas WHERE profissional_id = ? AND vencimento = ? AND status = 'pendente' ORDER BY criada_em DESC LIMIT 1`)
      .bind(profId, vencimento)
      .first<Cobranca>();
  const listar = async (sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).all<Prof>()).results;

  // 1. Conferir no Mercado Pago as cobranças pendentes, caso um webhook tenha se perdido.
  const gw = gateway(env);
  if (gw.modo === "mercadopago") {
    const pendentes = (
      await env.DB.prepare(`SELECT * FROM cobrancas WHERE status = 'pendente' AND id_pagamento_mp IS NOT NULL AND gateway = 'mercadopago'`).all<Cobranca>()
    ).results;
    for (const c of pendentes) {
      await tentar(`Conferir pagamento ${c.id_pagamento_mp}`, async () => {
        const consulta = await gw.consultar(c.id_pagamento_mp!);
        if (consulta.aprovado && consulta.valorCentavos >= c.valor_centavos && consulta.referencia === c.id) {
          if ((await confirmarPagamento(env, c.id, "reconciliacao", agoraIso, hoje)) === "confirmado") r.pagamentosConferidos++;
        }
      });
    }
  }

  // 2. Um dia depois do vencimento sem pagamento: Em atraso.
  for (const prof of await listar(`SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa') AND proximo_vencimento < ?`, hoje)) {
    await tentar(`Atraso de ${prof.nome}`, async () => {
      await mudarStatus(prof, "em_atraso", `Vencimento de ${prof.proximo_vencimento.split("-").reverse().join("/")} sem pagamento`);
      r.emAtraso++;
      const cob = await cobrancaPendente(prof.id, prof.proximo_vencimento);
      const fimCarencia = somarDias(prof.proximo_vencimento, DIAS_CARENCIA);
      const diasRestantes = Math.max(1, Math.round((Date.parse(fimCarencia) - Date.parse(hoje)) / 86400000) + 1);
      if (cob) await email(`atraso:${prof.id}:${prof.proximo_vencimento}`, prof, modelos.emAtraso(prof, dadosEmailCobranca(cob), diasRestantes));
    });
  }

  // 3. No 6º dia depois do vencimento: Suspensa.
  for (const prof of await listar(`SELECT * FROM profissionais WHERE status = 'em_atraso'`)) {
    if (hoje <= somarDias(prof.proximo_vencimento, DIAS_CARENCIA)) continue;
    await tentar(`Suspensão de ${prof.nome}`, async () => {
      await mudarStatus(prof, "suspensa", `Carência de ${DIAS_CARENCIA} dias acabou sem pagamento`, ", suspensa_em = ?", [agoraIso]);
      r.suspensas++;
      await email(`suspensa:${prof.id}:${prof.proximo_vencimento}`, prof, modelos.suspensa(prof));
    });
  }

  // 4. Depois de 30 dias suspensa: Cancelada, com os dados guardados por 120 dias.
  for (const prof of await listar(`SELECT * FROM profissionais WHERE status = 'suspensa' AND suspensa_em IS NOT NULL`)) {
    const diaSuspensao = hojeRecife(new Date(prof.suspensa_em!));
    if (hoje < somarDias(diaSuspensao, DIAS_SUSPENSA_ATE_CANCELAR)) continue;
    await tentar(`Cancelamento de ${prof.nome}`, async () => {
      await mudarStatus(prof, "cancelada", `${DIAS_SUSPENSA_ATE_CANCELAR} dias suspensa`, ", cancelada_em = ?, apagar_em = ?", [
        agoraIso,
        somarDias(hoje, DIAS_RETENCAO),
      ]);
      r.canceladas++;
    });
  }

  // 5. Pix vencidos (fim da carência) deixam de valer.
  const expiradas = await env.DB.prepare(`UPDATE cobrancas SET status = 'expirada' WHERE status = 'pendente' AND valida_ate < ?`).bind(hoje).run();
  r.cobrancasExpiradas = expiradas.meta.changes;

  // 6. Gerar o Pix 3 dias antes do vencimento (ou logo, se o vencimento já estiver perto) e mandar por e-mail.
  for (const prof of await listar(
    `SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa', 'em_atraso') AND proximo_vencimento <= ?`,
    somarDias(hoje, DIAS_ANTECEDENCIA),
  )) {
    // Em atraso só ganha Pix se o vencimento ainda estiver dentro da carência.
    if (somarDias(prof.proximo_vencimento, DIAS_CARENCIA) < hoje) continue;
    await tentar(`Cobrança de ${prof.nome}`, async () => {
      const { cobranca, nova } = await gerarCobranca(env, prof, { tipo: "automatica", vencimento: prof.proximo_vencimento, agoraIso });
      if (nova) r.cobrancasGeradas++;
      if (cobranca.status === "pendente") await email(`cobranca:${cobranca.id}`, prof, modelos.cobranca(prof, dadosEmailCobranca(cobranca)));
    });
  }

  // 7. Lembrete no dia do vencimento.
  for (const prof of await listar(`SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa') AND proximo_vencimento = ?`, hoje)) {
    await tentar(`Lembrete de ${prof.nome}`, async () => {
      const cob = await cobrancaPendente(prof.id, hoje);
      if (cob) await email(`vence_hoje:${prof.id}:${hoje}`, prof, modelos.venceHoje(prof, dadosEmailCobranca(cob)));
    });
  }

  // 8. Avisos de fim do teste, 3 dias e 1 dia antes.
  for (const dias of [3, 1]) {
    for (const prof of await listar(`SELECT * FROM profissionais WHERE status = 'em_teste' AND fim_do_teste = ?`, somarDias(hoje, dias))) {
      await tentar(`Aviso de fim do teste de ${prof.nome}`, () =>
        email(`fim_teste_${dias}:${prof.id}:${prof.fim_do_teste}`, prof, modelos.fimDoTeste(prof, dias, prof.fim_do_teste)),
      );
    }
  }

  await env.DB.prepare(`UPDATE execucoes_automacoes SET fim = ?, resumo = ? WHERE id = ?`)
    .bind(new Date().toISOString(), JSON.stringify(r), execucao?.id ?? 0)
    .run();
  await registrarSistema(env, "automacoes_rodadas", { depois: r, motivo: `dia ${hoje.split("-").reverse().join("/")}` }, origem);
  return r;
}
