import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { registrar } from "../lib/auditoria";
import { confirmarPagamento, type Cobranca } from "../lib/cobranca";
import { CHAVES, LIMITES, lerConfig, problemaNaConfig, type Config } from "../lib/config";
import { hojeRecife, somarDias, STATUS } from "../lib/regras";

// Rotas da Fase 4 (com sessão): dashboard, financeiro com CSV, configurações e "marcar como pago".

const rotas = new Hono<AppEnv>();
const erro = (c: Context<AppEnv>, status: 400 | 404 | 409, mensagem: string) => c.json({ erro: mensagem }, status);
const diaValido = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const mesValido = (m: unknown): m is string => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

async function corpo(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  try {
    return ((await c.req.json()) as Record<string, unknown>) ?? {};
  } catch {
    return {};
  }
}

/** No computador, o simulador pode mandar outro "hoje". Em produção vale sempre o dia de Recife. */
const hojeDe = (c: Context<AppEnv>, dia: unknown) => (c.env.AMBIENTE === "local" && diaValido(dia) ? dia : hojeRecife());

// Mês do pagamento no horário de Recife (UTC-3, sem horário de verão).
const MES_PAGO = `substr(datetime(c.paga_em, '-3 hours'), 1, 7)`;

// ---------- Dashboard ----------

rotas.get("/painel", async (c) => {
  const hoje = hojeDe(c, c.req.query("dia"));
  const mes = hoje.slice(0, 7);
  const cfg = await lerConfig(c.env);
  const db = c.env.DB;
  const [porStatus, recebido, conversao, vencimentos, pedidos] = await Promise.all([
    db.prepare(`SELECT status, COUNT(*) AS n FROM profissionais WHERE excluida_em IS NULL GROUP BY status`).all<{ status: string; n: number }>(),
    db
      .prepare(`SELECT COALESCE(SUM(c.valor_centavos), 0) AS total, COUNT(*) AS n FROM cobrancas c WHERE c.status = 'paga' AND ${MES_PAGO} = ?`)
      .bind(mes)
      .first<{ total: number; n: number }>(),
    // Conversão: de quem teve teste grátis e o teste já acabou, quantas pagaram pelo menos uma vez.
    db
      .prepare(
        `SELECT COUNT(*) AS acabaram,
                SUM(CASE WHEN EXISTS (SELECT 1 FROM cobrancas c WHERE c.profissional_id = p.id AND c.status = 'paga') THEN 1 ELSE 0 END) AS pagaram
         FROM profissionais p
         WHERE p.fim_do_teste < ?
           AND EXISTS (SELECT 1 FROM historico_status h WHERE h.profissional_id = p.id AND h.de IS NULL AND h.para = 'em_teste')`,
      )
      .bind(hoje)
      .first<{ acabaram: number; pagaram: number | null }>(),
    db
      .prepare(
        `SELECT p.id, p.nome, p.status, p.proximo_vencimento,
                EXISTS (SELECT 1 FROM cobrancas c WHERE c.profissional_id = p.id AND c.status = 'pendente') AS pix_pendente
         FROM profissionais p
         WHERE p.status IN ('em_teste', 'ativa', 'em_atraso') AND p.cancelar_no_vencimento = 0 AND p.proximo_vencimento <= ?
         ORDER BY p.proximo_vencimento, p.nome LIMIT 50`,
      )
      .bind(somarDias(hoje, 7))
      .all(),
    db
      .prepare(`SELECT id, nome, proximo_vencimento FROM profissionais WHERE cancelar_no_vencimento = 1 AND status IN ('em_teste', 'ativa') ORDER BY proximo_vencimento`)
      .all(),
  ]);
  const contagem = Object.fromEntries(STATUS.map((s) => [s, 0])) as Record<string, number>;
  for (const l of porStatus.results) contagem[l.status] = l.n;
  return c.json({
    hoje,
    porStatus: contagem,
    receitaRecorrente: contagem.ativa * cfg.preco_centavos,
    precoCentavos: cfg.preco_centavos,
    recebidoMes: recebido?.total ?? 0,
    pagamentosMes: recebido?.n ?? 0,
    conversao: { acabaram: conversao?.acabaram ?? 0, pagaram: conversao?.pagaram ?? 0 },
    vencimentos: vencimentos.results,
    cancelamentosAgendados: pedidos.results,
  });
});

// ---------- Financeiro ----------

type LinhaFinanceiro = Cobranca & { nome: string; baixa_manual: number; motivo: string | null; mes_pago: string | null };

async function consultarFinanceiro(c: Context<AppEnv>) {
  const hoje = hojeDe(c, c.req.query("dia"));
  const de = mesValido(c.req.query("de")) ? c.req.query("de")! : hoje.slice(0, 7);
  const ate = mesValido(c.req.query("ate")) ? c.req.query("ate")! : de;
  const status = ["pendente", "paga", "expirada", "cancelada"].includes(c.req.query("status") ?? "") ? c.req.query("status")! : null;
  const [ini, fim] = de <= ate ? [de, ate] : [ate, de];
  // Uma cobrança entra no período pelo mês do vencimento, ou pelo mês em que foi paga.
  const filtro = `(substr(c.vencimento, 1, 7) BETWEEN ?1 AND ?2 OR (c.paga_em IS NOT NULL AND ${MES_PAGO} BETWEEN ?1 AND ?2))${status ? " AND c.status = ?3" : ""}`;
  const binds = status ? [ini, fim, status] : [ini, fim];
  const [itens, meses] = await Promise.all([
    c.env.DB.prepare(
      `SELECT c.id, c.profissional_id, p.nome, c.tipo, c.competencia, c.valor_centavos, c.vencimento, c.valida_ate, c.status,
              c.gateway, c.id_pagamento_mp, c.paga_em, c.baixa_manual, c.motivo, ${MES_PAGO} AS mes_pago
       FROM cobrancas c JOIN profissionais p ON p.id = c.profissional_id
       WHERE ${filtro} ORDER BY c.vencimento DESC, p.nome LIMIT 5000`,
    )
      .bind(...binds)
      .all<LinhaFinanceiro>(),
    c.env.DB.prepare(
      `SELECT ${MES_PAGO} AS mes, SUM(c.valor_centavos) AS recebido, COUNT(*) AS pagamentos
       FROM cobrancas c WHERE c.status = 'paga' AND ${MES_PAGO} BETWEEN ? AND ? GROUP BY mes ORDER BY mes`,
    )
      .bind(ini, fim)
      .all<{ mes: string; recebido: number; pagamentos: number }>(),
  ]);
  const totais = { recebido: 0, pendente: 0, expirado: 0 };
  for (const i of itens.results) {
    if (i.status === "paga" && i.mes_pago && i.mes_pago >= ini && i.mes_pago <= fim) totais.recebido += i.valor_centavos;
    if (i.status === "pendente") totais.pendente += i.valor_centavos;
    if (i.status === "expirada") totais.expirado += i.valor_centavos;
  }
  return { de: ini, ate: fim, status, itens: itens.results, meses: meses.results, totais };
}

rotas.get("/financeiro", async (c) => c.json(await consultarFinanceiro(c)));

/** CSV para o Excel em português: separador ";", vírgula decimal e UTF-8 com BOM. */
export function csv(cabecalho: string[], linhas: (string | number | null)[][]): string {
  const campo = (v: string | number | null) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + [cabecalho, ...linhas].map((l) => l.map(campo).join(";")).join("\r\n") + "\r\n";
}
const reais = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");
const dataBr = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const dataHoraBr = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", dateStyle: "short", timeStyle: "short" }) : "";
const NOMES: Record<string, string> = { pendente: "Pendente", paga: "Paga", expirada: "Expirada", cancelada: "Cancelada" };

export const arquivoCsv = (c: Context<AppEnv>, nome: string, conteudo: string) =>
  c.body(conteudo, 200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${nome}"`,
  });

rotas.get("/financeiro.csv", async (c) => {
  const f = await consultarFinanceiro(c);
  const periodo = f.de === f.ate ? f.de : `${f.de}_a_${f.ate}`;
  if (c.req.query("tipo") === "meses") {
    return arquivoCsv(
      c,
      `velora-recebido-por-mes-${periodo}.csv`,
      csv(
        ["Mês", "Recebido (R$)", "Pagamentos"],
        f.meses.map((m) => [m.mes.split("-").reverse().join("/"), reais(m.recebido), m.pagamentos]),
      ),
    );
  }
  return arquivoCsv(
    c,
    `velora-cobrancas-${periodo}.csv`,
    csv(
      ["Vencimento", "Competência", "Profissional", "Status", "Valor (R$)", "Paga em", "Tipo", "Baixa manual", "Motivo", "ID Mercado Pago"],
      f.itens.map((i) => [
        dataBr(i.vencimento),
        i.competencia.split("-").reverse().join("/"),
        i.nome,
        NOMES[i.status] ?? i.status,
        reais(i.valor_centavos),
        dataHoraBr(i.paga_em),
        i.tipo === "manual" ? "Manual" : "Automática",
        i.baixa_manual ? "Sim" : "Não",
        i.motivo,
        i.id_pagamento_mp,
      ]),
    ),
  );
});

// ---------- Marcar como pago (pagamento recebido fora do sistema) ----------

rotas.post("/cobrancas/:id/marcar-paga", async (c) => {
  const cob = await c.env.DB.prepare(`SELECT * FROM cobrancas WHERE id = ?`).bind(c.req.param("id")).first<Cobranca>();
  if (!cob) return erro(c, 404, "Cobrança não encontrada.");
  if (cob.status !== "pendente") return erro(c, 409, "Só um Pix pendente pode ser marcado como pago.");
  const b = await corpo(c);
  const motivo = typeof b.motivo === "string" ? b.motivo.trim().slice(0, 500) : "";
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo, por exemplo como o pagamento foi recebido.");
  const excluida = await c.env.DB.prepare(`SELECT excluida_em FROM profissionais WHERE id = ?`).bind(cob.profissional_id).first<{ excluida_em: string | null }>();
  if (excluida?.excluida_em) return erro(c, 409, "Essa conta foi excluída de vez.");

  const dia = hojeDe(c, b.dia);
  const agoraIso = dia === hojeRecife() ? new Date().toISOString() : `${dia}T15:00:00.000Z`;
  const quem =
    c.get("emailAccess") || (await c.env.DB.prepare(`SELECT email FROM conta_admin WHERE id = 1`).first<{ email: string }>())?.email || "sócio";
  const resultado = await confirmarPagamento(c.env, cob.id, "manual", agoraIso, dia, { quem, motivo });
  if (resultado !== "confirmado") return erro(c, 409, "Essa cobrança já estava paga.");
  await registrar(c, "pagamento_marcado", {
    profissionalId: cob.profissional_id,
    depois: { cobranca: cob.id, valor_centavos: cob.valor_centavos },
    motivo,
  });
  return c.json({ ok: true });
});

// ---------- Configurações ----------

rotas.get("/configuracoes", async (c) => {
  const [valores, conta, codigos] = await Promise.all([
    lerConfig(c.env),
    c.env.DB.prepare(`SELECT email, atualizada_em FROM conta_admin WHERE id = 1`).first<{ email: string; atualizada_em: string }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM codigos_recuperacao WHERE usado_em IS NULL`).first<{ n: number }>(),
  ]);
  return c.json({ valores, limites: LIMITES, conta: { email: conta?.email, atualizadaEm: conta?.atualizada_em, codigosRestantes: codigos?.n ?? 0 } });
});

rotas.post("/configuracoes", async (c) => {
  const b = await corpo(c);
  const novos = (b.valores ?? {}) as Partial<Record<keyof Config, unknown>>;
  const problema = problemaNaConfig(novos);
  if (problema) return erro(c, 400, problema);
  const atuais = await lerConfig(c.env);
  const antes: Partial<Config> = {};
  const depois: Partial<Config> = {};
  for (const k of CHAVES) {
    const v = novos[k];
    if (typeof v === "number" && v !== atuais[k]) {
      antes[k] = atuais[k];
      depois[k] = v;
    }
  }
  if (Object.keys(depois).length === 0) return c.json({ ok: true, alterado: false });
  const agora = new Date().toISOString();
  await c.env.DB.batch(
    Object.entries(depois).map(([k, v]) =>
      c.env.DB.prepare(
        `INSERT INTO configuracoes (chave, valor, atualizada_em) VALUES (?, ?, ?)
         ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizada_em = excluded.atualizada_em`,
      ).bind(k, v, agora),
    ),
  );
  await registrar(c, "configuracoes_alteradas", { antes, depois, motivo: "Vale para o que for gerado depois desta mudança" });
  return c.json({ ok: true, alterado: true });
});

export default rotas;
