import { Hono } from "hono";
import type { Context } from "hono";
import { modoEmails, modoPagamentos, type AppEnv } from "../env";
import { registrar } from "../lib/auditoria";
import { rodarAutomacoes } from "../lib/automacoes";
import { confirmarPagamento, dadosEmailCobranca, gerarCobranca, type Cobranca, type ProfissionalCobranca } from "../lib/cobranca";
import { enviarEmail } from "../lib/email";
import { modelos } from "../lib/modelos-email";
import { lerConfig } from "../lib/config";
import { hojeRecife } from "../lib/regras";

// Rotas da Fase 3 que exigem sessão: cobrança manual, caixa de saída e simulador (só no computador).

const rotas = new Hono<AppEnv>();
const erro = (c: Context<AppEnv>, status: 400 | 404 | 409 | 502, mensagem: string) => c.json({ erro: mensagem }, status);
const diaValido = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

async function corpo(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  try {
    return ((await c.req.json()) as Record<string, unknown>) ?? {};
  } catch {
    return {};
  }
}

rotas.get("/config", async (c) =>
  c.json({
    pagamentos: modoPagamentos(c.env),
    emails: modoEmails(c.env),
    simulador: c.env.AMBIENTE === "local",
    hoje: hojeRecife(),
    regras: await lerConfig(c.env),
  }),
);

// Cobrança manual (fora do calendário), por exemplo para reativar uma conta suspensa.
rotas.post("/profissionais/:id/cobrancas", async (c) => {
  const prof = await c.env.DB.prepare(`SELECT * FROM profissionais WHERE id = ?`).bind(c.req.param("id")).first<ProfissionalCobranca>();
  if (!prof) return erro(c, 404, "Profissional não encontrada.");
  if ((prof as { excluida_em?: string | null }).excluida_em) return erro(c, 409, "Essa conta foi excluída de vez.");
  const b = await corpo(c);
  const motivo = typeof b.motivo === "string" ? b.motivo.trim().slice(0, 500) : "";
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo da cobrança manual.");
  const pendente = await c.env.DB.prepare(`SELECT 1 FROM cobrancas WHERE profissional_id = ? AND status = 'pendente'`).bind(prof.id).first();
  if (pendente) return erro(c, 409, "Ela já tem um Pix pendente. Use esse, ou espere ele expirar.");

  // No simulador, o "hoje" pode ser outro dia.
  const hoje = c.env.AMBIENTE === "local" && diaValido(b.dia) ? b.dia : hojeRecife();
  const agoraIso = hoje === hojeRecife() ? new Date().toISOString() : `${hoje}T15:00:00.000Z`;
  try {
    const { cobranca } = await gerarCobranca(c.env, prof, { tipo: "manual", vencimento: hoje, motivo, agoraIso });
    const m = modelos.cobranca(prof, dadosEmailCobranca(cobranca));
    await enviarEmail(c.env, { chave: `cobranca:${cobranca.id}`, profissionalId: prof.id, para: prof.email, assunto: m.assunto, html: m.html }, agoraIso);
    await registrar(c, "cobranca_gerada", { profissionalId: prof.id, depois: { cobranca: cobranca.id, tipo: "manual" }, motivo });
    return c.json({ ok: true, id: cobranca.id }, 201);
  } catch (e) {
    console.error(e);
    return erro(c, 502, `Não consegui gerar o Pix: ${String((e as Error).message ?? e).slice(0, 200)}`);
  }
});

// ---------- Caixa de saída ----------

rotas.get("/emails", async (c) => {
  const porPagina = 30;
  const pagina = Math.max(1, Number(c.req.query("pagina")) || 1);
  const [itens, total] = await Promise.all([
    c.env.DB.prepare(
      `SELECT e.id, e.para, e.assunto, e.modo, e.status, e.erro, e.criado_em, e.profissional_id, p.nome AS profissional
       FROM emails e LEFT JOIN profissionais p ON p.id = e.profissional_id ORDER BY e.id DESC LIMIT ? OFFSET ?`,
    )
      .bind(porPagina, (pagina - 1) * porPagina)
      .all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM emails`).first<{ n: number }>(),
  ]);
  return c.json({ itens: itens.results, total: total?.n ?? 0, pagina, porPagina, modo: modoEmails(c.env) });
});

rotas.get("/emails/:id", async (c) => {
  const e = await c.env.DB.prepare(`SELECT html FROM emails WHERE id = ?`).bind(Number(c.req.param("id"))).first<{ html: string }>();
  if (!e) return erro(c, 404, "E-mail não encontrado.");
  return c.json(e);
});

// ---------- Simulador (só no computador) ----------

rotas.use("/simulador/*", async (c, next) => {
  if (c.env.AMBIENTE !== "local") return erro(c, 404, "Rota não encontrada.");
  return next();
});

rotas.post("/simulador/rodar", async (c) => {
  const b = await corpo(c);
  if (!diaValido(b.dia)) return erro(c, 400, "Escolha um dia.");
  return c.json(await rodarAutomacoes(c.env, b.dia, "simulador"));
});

rotas.post("/simulador/pagar/:cobranca", async (c) => {
  const cob = await c.env.DB.prepare(`SELECT * FROM cobrancas WHERE id = ?`).bind(c.req.param("cobranca")).first<Cobranca>();
  if (!cob) return erro(c, 404, "Cobrança não encontrada.");
  if (cob.status !== "pendente") return erro(c, 409, "Só um Pix pendente pode ser pago.");
  const b = await corpo(c);
  const dia = diaValido(b.dia) ? b.dia : hojeRecife();
  if (dia > cob.valida_ate) return erro(c, 409, `Esse Pix só valia até ${cob.valida_ate.split("-").reverse().join("/")}.`);
  const resultado = await confirmarPagamento(c.env, cob.id, "simulador", dia === hojeRecife() ? new Date().toISOString() : `${dia}T15:00:00.000Z`, dia);
  return c.json({ ok: true, resultado });
});

export default rotas;
