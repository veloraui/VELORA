import { Hono } from "hono";
import { modoPagamentos, type AppEnv } from "../env";
import { confirmarPagamento, type Cobranca } from "../lib/cobranca";
import { assinaturaValida, gateway } from "../lib/pix";
import { hojeRecife } from "../lib/regras";

// Webhook do Mercado Pago. É a única rota sem sessão e sem Cloudflare Access:
// no Access, crie uma regra "Bypass" só para /api/webhooks/*. A segurança vem da assinatura
// e, principalmente, de consultar o pagamento na API antes de dar baixa.

const rotas = new Hono<AppEnv>();

rotas.post("/mercadopago", async (c) => {
  if (modoPagamentos(c.env) !== "mercadopago") return c.json({ erro: "Pagamentos simulados" }, 404);

  const corpo = (await c.req.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } };
  const dataId = c.req.query("data.id") ?? (corpo.data?.id !== undefined ? String(corpo.data.id) : "");
  const tipo = c.req.query("type") ?? corpo.type ?? corpo.topic ?? "";
  if (!dataId) return c.json({ ok: true, ignorado: "sem data.id" });
  if (!(await assinaturaValida(c.req.raw, c.env.MP_WEBHOOK_SECRET, dataId))) return c.json({ erro: "Assinatura inválida" }, 401);

  // Ignora notificações repetidas.
  const requestId = c.req.header("x-request-id") ?? `${tipo}:${dataId}:${Date.now()}`;
  const nova = await c.env.DB.prepare(`INSERT OR IGNORE INTO notificacoes_mp (id, recebida_em, tipo, recurso_id) VALUES (?, ?, ?, ?)`)
    .bind(requestId, new Date().toISOString(), tipo, dataId)
    .run();
  if (nova.meta.changes !== 1) return c.json({ ok: true, repetida: true });
  if (tipo !== "payment") return c.json({ ok: true, ignorado: tipo });

  const consulta = await gateway(c.env).consultar(dataId);
  if (!consulta.aprovado || !consulta.referencia) return c.json({ ok: true, status: consulta.status });

  const cob = await c.env.DB.prepare(`SELECT * FROM cobrancas WHERE id = ?`).bind(consulta.referencia).first<Cobranca>();
  // Confere valor e ID antes de dar baixa.
  if (!cob || (cob.id_pagamento_mp && cob.id_pagamento_mp !== dataId) || consulta.valorCentavos < cob.valor_centavos) {
    console.error("Pagamento não confere com a cobrança", { dataId, referencia: consulta.referencia });
    return c.json({ ok: true, ignorado: "não confere" });
  }
  const resultado = await confirmarPagamento(c.env, cob.id, "webhook", new Date().toISOString(), hojeRecife());
  return c.json({ ok: true, resultado });
});

export default rotas;
