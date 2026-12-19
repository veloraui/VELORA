import type { Env } from "../env";
import { registrarSistema } from "./auditoria";
import { enviarEmail } from "./email";
import { modelos } from "./modelos-email";
import { gateway } from "./pix";
import { lerConfig } from "./config";
import { somarDias, somarMeses, type Status } from "./regras";

export type ProfissionalCobranca = {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  status: Status;
  dia_ancora: number;
  proximo_vencimento: string;
};

export type Cobranca = {
  id: string;
  profissional_id: string;
  tipo: "automatica" | "manual";
  competencia: string;
  valor_centavos: number;
  vencimento: string;
  valida_ate: string;
  status: "pendente" | "paga" | "expirada" | "cancelada";
  gateway: "simulado" | "mercadopago";
  id_pagamento_mp: string | null;
  pix_copia_cola: string | null;
  pix_link: string | null;
  paga_em: string | null;
};

export const dadosEmailCobranca = (c: Cobranca) => ({
  valorCentavos: c.valor_centavos,
  vencimento: c.vencimento,
  validaAte: c.valida_ate,
  copiaCola: c.pix_copia_cola ?? "",
  link: c.pix_link,
});

/**
 * Cria a cobrança e o Pix. Automática: uma por vencimento (se já existir, devolve a existente).
 * Manual: vence no dia informado e vale até o fim da carência.
 */
export async function gerarCobranca(
  env: Env,
  prof: ProfissionalCobranca,
  opcoes: { tipo: "automatica" | "manual"; vencimento: string; motivo?: string | null; agoraIso: string },
): Promise<{ cobranca: Cobranca; nova: boolean }> {
  if (opcoes.tipo === "automatica") {
    const existente = await env.DB.prepare(`SELECT * FROM cobrancas WHERE profissional_id = ? AND vencimento = ? AND tipo = 'automatica'`)
      .bind(prof.id, opcoes.vencimento)
      .first<Cobranca>();
    if (existente) return { cobranca: existente, nova: false };
  }

  const cfg = await lerConfig(env);
  const PRECO_CENTAVOS = cfg.preco_centavos;
  const id = crypto.randomUUID();
  const validaAte = somarDias(opcoes.vencimento, cfg.dias_carencia);
  const competencia = opcoes.vencimento.slice(0, 7);
  const gw = gateway(env);
  const pix = await gw.criarPix({
    id,
    valorCentavos: PRECO_CENTAVOS,
    competencia,
    validaAte,
    pagador: { nome: prof.nome, email: prof.email, cpf: prof.cpf },
  });

  const r = await env.DB.prepare(
    `INSERT OR IGNORE INTO cobrancas
       (id, profissional_id, tipo, competencia, valor_centavos, vencimento, valida_ate, status, gateway,
        id_pagamento_mp, pix_copia_cola, pix_qr_base64, pix_link, motivo, criada_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pendente', ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      prof.id,
      opcoes.tipo,
      competencia,
      PRECO_CENTAVOS,
      opcoes.vencimento,
      validaAte,
      gw.modo,
      pix.idPagamento,
      pix.copiaCola,
      pix.qrBase64,
      pix.link,
      opcoes.motivo ?? null,
      opcoes.agoraIso,
    )
    .run();
  const cobranca = (await env.DB.prepare(
    opcoes.tipo === "automatica"
      ? `SELECT * FROM cobrancas WHERE profissional_id = ? AND vencimento = ? AND tipo = 'automatica'`
      : `SELECT * FROM cobrancas WHERE id = ?`,
  )
    .bind(...(opcoes.tipo === "automatica" ? [prof.id, opcoes.vencimento] : [id]))
    .first<Cobranca>())!;
  const nova = r.meta.changes === 1;
  if (nova) {
    await registrarSistema(env, "cobranca_gerada", {
      profissionalId: prof.id,
      depois: { cobranca: id, tipo: opcoes.tipo, vencimento: opcoes.vencimento, valor_centavos: PRECO_CENTAVOS, gateway: gw.modo },
      motivo: opcoes.motivo ?? null,
    });
  }
  return { cobranca, nova };
}

/**
 * Dá baixa numa cobrança paga: a conta vira Ativa na hora, o próximo vencimento avança um mês
 * no dia âncora e a profissional recebe o recibo. Chamar de novo não muda nada.
 */
export async function confirmarPagamento(
  env: Env,
  cobrancaId: string,
  origem: "webhook" | "simulador" | "reconciliacao" | "manual",
  pagaEmIso: string,
  diaPagamento: string,
  manual?: { quem: string; motivo: string },
): Promise<"confirmado" | "ja_estava_paga" | "nao_encontrada"> {
  const cob = await env.DB.prepare(`SELECT * FROM cobrancas WHERE id = ?`).bind(cobrancaId).first<Cobranca>();
  if (!cob) return "nao_encontrada";
  if (cob.status === "paga") return "ja_estava_paga";
  const prof = await env.DB.prepare(`SELECT * FROM profissionais WHERE id = ?`).bind(cob.profissional_id).first<ProfissionalCobranca>();
  if (!prof) return "nao_encontrada";

  const baixa = await env.DB.prepare(
    `UPDATE cobrancas SET status = 'paga', paga_em = ?, baixa_manual = ?, motivo = COALESCE(?, motivo) WHERE id = ? AND status != 'paga'`,
  )
    .bind(pagaEmIso, manual ? 1 : 0, manual?.motivo ?? null, cob.id)
    .run();
  if (baixa.meta.changes !== 1) return "ja_estava_paga";

  // Quem volta de suspensa ou cancelada passa a vencer no dia em que pagou (decisão dos sócios, 19/12/2026).
  // Nos outros casos o pagamento cobre um mês a partir do vencimento da cobrança, no mesmo dia âncora.
  const voltando = prof.status === "suspensa" || prof.status === "cancelada";
  const ancora = voltando ? Number(diaPagamento.slice(8, 10)) : prof.dia_ancora;
  const coberto = voltando ? somarMeses(diaPagamento, 1, ancora) : somarMeses(cob.vencimento, 1, ancora);
  const proximo = voltando || coberto > prof.proximo_vencimento ? coberto : prof.proximo_vencimento;
  const origemHistorico = origem === "manual" ? "socio" : origem === "reconciliacao" ? "automatico" : "webhook";

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE profissionais SET status = 'ativa', proximo_vencimento = ?, dia_ancora = ?, suspensa_em = NULL, cancelada_em = NULL, apagar_em = NULL,
         cancelar_no_vencimento = 0, atualizada_em = ?
       WHERE id = ?`,
    ).bind(proximo, ancora, pagaEmIso, prof.id),
    // Outras cobranças pendentes do mesmo período ou de antes perdem o sentido.
    env.DB.prepare(`UPDATE cobrancas SET status = 'cancelada' WHERE profissional_id = ? AND status = 'pendente' AND vencimento <= ? AND id != ?`).bind(
      prof.id,
      cob.vencimento,
      cob.id,
    ),
    ...(prof.status !== "ativa"
      ? [
          env.DB.prepare(
            `INSERT INTO historico_status (profissional_id, de, para, quando, origem, motivo) VALUES (?, ?, 'ativa', ?, ?, ?)`,
          ).bind(prof.id, prof.status, pagaEmIso, origemHistorico, manual ? `Marcado como pago: ${manual.motivo}` : `Pix de ${(cob.valor_centavos / 100).toFixed(2).replace(".", ",")} recebido`),
        ]
      : []),
  ]);

  await registrarSistema(
    env,
    "pagamento_confirmado",
    {
      profissionalId: prof.id,
      antes: { status: prof.status, proximo_vencimento: prof.proximo_vencimento, dia_ancora: prof.dia_ancora },
      depois: { status: "ativa", proximo_vencimento: proximo, dia_ancora: ancora, cobranca: cob.id },
      motivo: manual?.motivo ?? (origem === "simulador" ? "pagamento simulado" : origem === "reconciliacao" ? "conferência diária" : null),
    },
    manual?.quem ?? origem,
  );

  const m = modelos.recibo(prof, cob.valor_centavos, cob.competencia, diaPagamento, proximo);
  await enviarEmail(env, { chave: `recibo:${cob.id}`, profissionalId: prof.id, para: prof.email, assunto: m.assunto, html: m.html }, pagaEmIso);
  return "confirmado";
}
