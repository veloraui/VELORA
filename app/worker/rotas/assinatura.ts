import { Hono } from "hono";
import type { Context } from "hono";
import { modoPagamentos, type AppEnv, type Profissional } from "../env";
import { registrarSistema } from "../../../admin/worker/lib/auditoria";
import { confirmarPagamento, gerarCobranca, type Cobranca } from "../../../admin/worker/lib/cobranca";
import { lerConfig } from "../../../admin/worker/lib/config";
import { somarDias } from "../../../admin/worker/lib/regras";
import { agoraDe, hoje } from "../lib/conta";

// Tela "Minha assinatura": situação, Pix para pagar, pagamentos feitos e pedido de cancelamento.

const rotas = new Hono<AppEnv>();
const erro = (c: Context<AppEnv>, status: 400 | 404 | 409 | 502, mensagem: string) => c.json({ erro: mensagem }, status);

/** Quantos dias antes do vencimento ela mesma pode gerar o Pix (antes disso, espera o automático). */
export const DIAS_PARA_PAGAR_ANTES = 7;

/** Pode gerar um Pix agora? Devolve o vencimento que ele cobre, ou null. */
export function vencimentoParaPagar(p: Pick<Profissional, "status" | "proximo_vencimento" | "cancelar_no_vencimento">, dia: string): string | null {
  if (p.cancelar_no_vencimento) return null;
  // Suspensa ou cancelada: paga uma mensalidade, que vence hoje (e o dia do pagamento vira o novo dia de vencimento).
  if (p.status === "suspensa" || p.status === "cancelada") return dia;
  if (p.status === "em_atraso") return p.proximo_vencimento;
  return p.proximo_vencimento <= somarDias(dia, DIAS_PARA_PAGAR_ANTES) ? p.proximo_vencimento : null;
}

const pixPendente = (c: Context<AppEnv>, profId: string, dia: string) =>
  c.env.DB.prepare(
    `SELECT id, valor_centavos, vencimento, valida_ate, pix_copia_cola, pix_qr_base64, pix_link, gateway
     FROM cobrancas WHERE profissional_id = ? AND status = 'pendente' AND valida_ate >= ? ORDER BY vencimento DESC, criada_em DESC LIMIT 1`,
  )
    .bind(profId, dia)
    .first<Pick<Cobranca, "id" | "valor_centavos" | "vencimento" | "valida_ate" | "pix_copia_cola" | "pix_link" | "gateway"> & { pix_qr_base64: string | null }>();

rotas.get("/", async (c) => {
  const p = c.get("prof");
  const dia = await hoje(c.env);
  const [cfg, pendente, pagamentos] = await Promise.all([
    lerConfig(c.env),
    pixPendente(c, p.id, dia),
    c.env.DB.prepare(
      `SELECT id, competencia, valor_centavos, paga_em FROM cobrancas WHERE profissional_id = ? AND status = 'paga' ORDER BY paga_em DESC LIMIT 24`,
    )
      .bind(p.id)
      .all<{ id: string; competencia: string; valor_centavos: number; paga_em: string }>(),
  ]);
  return c.json({
    hoje: dia,
    status: p.status,
    fimDoTeste: p.fim_do_teste,
    proximoVencimento: p.proximo_vencimento,
    diaAncora: p.dia_ancora,
    cancelarNoVencimento: !!p.cancelar_no_vencimento,
    apagarEm: p.apagar_em,
    criadaEm: p.criada_em,
    precoCentavos: cfg.preco_centavos,
    diasTeste: cfg.dias_teste,
    diasCarencia: cfg.dias_carencia,
    diasAntecedencia: cfg.dias_antecedencia,
    pendente,
    podeGerarPix: !pendente && !!vencimentoParaPagar(p, dia),
    simulado: modoPagamentos(c.env) === "simulado",
    pagamentos: pagamentos.results,
  });
});

rotas.post("/pix", async (c) => {
  const p = c.get("prof");
  const dia = await hoje(c.env);
  const existente = await pixPendente(c, p.id, dia);
  if (existente) return c.json({ ok: true, id: existente.id });
  const vencimento = vencimentoParaPagar(p, dia);
  if (!vencimento) return erro(c, 409, "Ainda não é hora de pagar. O Pix aparece aqui alguns dias antes do vencimento.");
  try {
    const { cobranca } = await gerarCobranca(c.env, p, { tipo: "manual", vencimento, motivo: "Gerado pela profissional no app", agoraIso: agoraDe(dia) });
    return c.json({ ok: true, id: cobranca.id }, 201);
  } catch (e) {
    console.error(e);
    return erro(c, 502, "Não consegui gerar o Pix agora. Tente de novo em alguns minutos.");
  }
});

// Ela pede para cancelar: usa até o fim do período (teste ou mês pago) e a conta vira Cancelada no vencimento.
rotas.post("/cancelar", async (c) => {
  const p = c.get("prof");
  let motivo = "";
  try {
    const b = (await c.req.json()) as { motivo?: unknown };
    motivo = typeof b.motivo === "string" ? b.motivo.trim().slice(0, 500) : "";
  } catch {}
  if (p.status !== "em_teste" && p.status !== "ativa") return erro(c, 409, "Só dá para pedir o cancelamento com a conta Em teste ou Ativa.");
  if (p.cancelar_no_vencimento) return erro(c, 409, "O cancelamento já está agendado.");
  const agora = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE profissionais SET cancelar_no_vencimento = 1, atualizada_em = ? WHERE id = ?`).bind(agora, p.id),
    // O Pix do próximo vencimento, se já saiu, deixa de valer.
    c.env.DB.prepare(`UPDATE cobrancas SET status = 'cancelada' WHERE profissional_id = ? AND status = 'pendente'`).bind(p.id),
  ]);
  const dataBr = p.proximo_vencimento.split("-").reverse().join("/");
  await registrarSistema(
    c.env,
    "cancelamento_agendado",
    { email: p.email, profissionalId: p.id, depois: { cancela_em: p.proximo_vencimento }, motivo: `Pedido pela profissional no app${motivo ? `: ${motivo}` : ""} (cancela em ${dataBr})` },
    "app",
  );
  return c.json({ ok: true, cancelaEm: p.proximo_vencimento });
});

rotas.post("/manter", async (c) => {
  const p = c.get("prof");
  if (!p.cancelar_no_vencimento) return erro(c, 409, "Não há cancelamento agendado.");
  await c.env.DB.prepare(`UPDATE profissionais SET cancelar_no_vencimento = 0, atualizada_em = ? WHERE id = ?`).bind(new Date().toISOString(), p.id).run();
  await registrarSistema(c.env, "cancelamento_desfeito", { email: p.email, profissionalId: p.id, motivo: "A profissional desistiu de cancelar, no app" }, "app");
  return c.json({ ok: true });
});

// Só no computador, com Pix simulado: faz de conta que o banco pagou.
rotas.post("/simular-pagamento", async (c) => {
  if (c.env.AMBIENTE !== "local" || modoPagamentos(c.env) !== "simulado") return erro(c, 404, "Indisponível.");
  const p = c.get("prof");
  const dia = await hoje(c.env);
  const pendente = await pixPendente(c, p.id, dia);
  if (!pendente) return erro(c, 404, "Não há Pix pendente.");
  await confirmarPagamento(c.env, pendente.id, "simulador", agoraDe(dia), dia);
  return c.json({ ok: true });
});

export default rotas;
