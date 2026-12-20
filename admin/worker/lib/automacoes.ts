import type { Env } from "../env";
import { registrarSistema } from "./auditoria";
import { confirmarPagamento, dadosEmailCobranca, gerarCobranca, type Cobranca, type ProfissionalCobranca } from "./cobranca";
import { enviarEmail } from "./email";
import { modelos } from "./modelos-email";
import { gateway } from "./pix";
import { lerConfig } from "./config";
import { hojeRecife, somarDias, type Status } from "./regras";

// Automações diárias (Cron Trigger às 08:00 de Recife). Cada passo pode rodar de novo sem duplicar nada.
// "hoje" vem de fora para o simulador do painel poder testar qualquer dia.


export type Resumo = {
  dia: string;
  pagamentosConferidos: number;
  emAtraso: number;
  suspensas: number;
  canceladas: number;
  excluidas: number;
  cobrancasGeradas: number;
  cobrancasExpiradas: number;
  emails: number;
  erros: string[];
};

type Prof = ProfissionalCobranca & {
  fim_do_teste: string;
  suspensa_em: string | null;
  cancelar_no_vencimento: number;
  apagar_em: string | null;
};

export async function rodarAutomacoes(env: Env, hoje: string, origem: "cron" | "simulador"): Promise<Resumo> {
  // Na simulação, as datas gravadas usam o meio-dia do dia simulado; no cron, a hora real.
  const agoraIso = origem === "simulador" ? `${hoje}T15:00:00.000Z` : new Date().toISOString();
  const r: Resumo = {
    dia: hoje,
    pagamentosConferidos: 0,
    emAtraso: 0,
    suspensas: 0,
    canceladas: 0,
    excluidas: 0,
    cobrancasGeradas: 0,
    cobrancasExpiradas: 0,
    emails: 0,
    erros: [],
  };
  const cfg = await lerConfig(env);
  const DIAS_CARENCIA = cfg.dias_carencia;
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

  // 2a. Pediu para cancelar: no dia do vencimento seguinte, vira Cancelada sem gerar cobrança.
  for (const prof of await listar(
    `SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa') AND cancelar_no_vencimento = 1 AND proximo_vencimento <= ?`,
    hoje,
  )) {
    await tentar(`Cancelamento pedido por ${prof.nome}`, async () => {
      await mudarStatus(prof, "cancelada", "Cancelamento pedido, no fim do período pago", ", cancelada_em = ?, apagar_em = ?, cancelar_no_vencimento = 0", [
        agoraIso,
        somarDias(hoje, cfg.dias_retencao),
      ]);
      await env.DB.prepare(`UPDATE cobrancas SET status = 'cancelada' WHERE profissional_id = ? AND status = 'pendente'`).bind(prof.id).run();
      r.canceladas++;
    });
  }

  // 2b. Um dia depois do vencimento sem pagamento: Em atraso.
  for (const prof of await listar(
    `SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa') AND cancelar_no_vencimento = 0 AND proximo_vencimento < ?`,
    hoje,
  )) {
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

  // 4. Depois de N dias suspensa (30 por padrão): Cancelada, com os dados guardados por 120 dias.
  for (const prof of await listar(`SELECT * FROM profissionais WHERE status = 'suspensa' AND suspensa_em IS NOT NULL`)) {
    const diaSuspensao = hojeRecife(new Date(prof.suspensa_em!));
    if (hoje < somarDias(diaSuspensao, cfg.dias_suspensa_ate_cancelar)) continue;
    await tentar(`Cancelamento de ${prof.nome}`, async () => {
      await mudarStatus(prof, "cancelada", `${cfg.dias_suspensa_ate_cancelar} dias suspensa`, ", cancelada_em = ?, apagar_em = ?", [
        agoraIso,
        somarDias(hoje, cfg.dias_retencao),
      ]);
      r.canceladas++;
    });
  }

  // 4b. Fim da retenção: apaga de vez os dados pessoais. Ficam os valores pagos (contabilidade) e o hash do CPF.
  for (const prof of await listar(
    `SELECT * FROM profissionais WHERE status = 'cancelada' AND excluida_em IS NULL AND apagar_em IS NOT NULL AND apagar_em <= ?`,
    hoje,
  )) {
    await tentar(`Exclusão de ${prof.id}`, async () => {
      await excluirDados(env, prof.id, agoraIso);
      await registrarSistema(env, "conta_excluida", {
        profissionalId: prof.id,
        motivo: `Fim da retenção (apagar em ${prof.apagar_em!.split("-").reverse().join("/")})`,
      }, origem);
      r.excluidas++;
    });
  }

  // 5. Pix vencidos (fim da carência) deixam de valer.
  const expiradas = await env.DB.prepare(`UPDATE cobrancas SET status = 'expirada' WHERE status = 'pendente' AND valida_ate < ?`).bind(hoje).run();
  r.cobrancasExpiradas = expiradas.meta.changes;

  // 6. Gerar o Pix alguns dias antes do vencimento (3 por padrão, ou logo, se já estiver perto) e mandar por e-mail.
  for (const prof of await listar(
    `SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa', 'em_atraso') AND cancelar_no_vencimento = 0 AND proximo_vencimento <= ?`,
    somarDias(hoje, cfg.dias_antecedencia),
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
  for (const prof of await listar(`SELECT * FROM profissionais WHERE status IN ('em_teste', 'ativa') AND cancelar_no_vencimento = 0 AND proximo_vencimento = ?`, hoje)) {
    await tentar(`Lembrete de ${prof.nome}`, async () => {
      const cob = await cobrancaPendente(prof.id, hoje);
      if (cob) await email(`vence_hoje:${prof.id}:${hoje}`, prof, modelos.venceHoje(prof, dadosEmailCobranca(cob)));
    });
  }

  // 8. Avisos de fim do teste, 3 dias e 1 dia antes.
  for (const dias of [3, 1]) {
    for (const prof of await listar(`SELECT * FROM profissionais WHERE status = 'em_teste' AND cancelar_no_vencimento = 0 AND fim_do_teste = ?`, somarDias(hoje, dias))) {
      await tentar(`Aviso de fim do teste de ${prof.nome}`, () =>
        email(`fim_teste_${dias}:${prof.id}:${prof.fim_do_teste}`, prof, modelos.fimDoTeste(prof, dias, prof.fim_do_teste, cfg.preco_centavos)),
      );
    }
  }

  await env.DB.prepare(`UPDATE execucoes_automacoes SET fim = ?, resumo = ? WHERE id = ?`)
    .bind(new Date().toISOString(), JSON.stringify(r), execucao?.id ?? 0)
    .run();
  await registrarSistema(env, "automacoes_rodadas", { depois: r, motivo: `dia ${hoje.split("-").reverse().join("/")}` }, origem);
  return r;
}

/**
 * Exclusão definitiva (LGPD): apaga nome, e-mail, CPF, telefone, anotações e e-mails enviados.
 * A linha fica só com o status, as datas e as cobranças (valor, data, ID do Mercado Pago), sem dados pessoais.
 */
export async function excluirDados(env: Env, profissionalId: string, agoraIso: string): Promise<void> {
  const curto = profissionalId.slice(0, 8);
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE profissionais SET nome = 'Conta excluída', email = ?, cpf = ?, telefone = NULL, slug = ?,
         senha_hash = NULL, google_sub = NULL, excluida_em = ?, atualizada_em = ? WHERE id = ? AND excluida_em IS NULL`,
    ).bind(`excluida-${profissionalId}@excluida.invalid`, `excluida-${profissionalId}`, `excluida-${curto}-${profissionalId.slice(-4)}`, agoraIso, agoraIso, profissionalId),
    env.DB.prepare(`DELETE FROM anotacoes WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM sessoes_profissional WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM redefinicoes_senha WHERE profissional_id = ?`).bind(profissionalId),
    // Agenda: clientes finais, agendamentos, serviços, horários e folgas saem de vez.
    env.DB.prepare(`DELETE FROM pesquisas WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM agendamentos WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM clientes WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM servicos WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM horarios_semana WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM folgas WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM paginas WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`DELETE FROM emails WHERE profissional_id = ?`).bind(profissionalId),
    env.DB.prepare(`UPDATE historico_status SET motivo = NULL WHERE profissional_id = ? AND origem = 'socio'`).bind(profissionalId),
    env.DB.prepare(
      `UPDATE cobrancas SET pix_copia_cola = NULL, pix_qr_base64 = NULL, pix_link = NULL,
         status = CASE WHEN status = 'pendente' THEN 'cancelada' ELSE status END WHERE profissional_id = ?`,
    ).bind(profissionalId),
  ]);
}
