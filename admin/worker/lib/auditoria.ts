import type { Context } from "hono";
import type { AppEnv, Env } from "../env";

export type Acao =
  | "conta_criada"
  | "login_ok"
  | "login_falhou"
  | "login_bloqueado"
  | "login_com_codigo_recuperacao"
  | "saiu"
  | "profissional_cadastrada"
  | "profissional_editada"
  | "profissional_suspensa"
  | "profissional_reativada"
  | "anotacao_criada"
  | "cobranca_gerada"
  | "pagamento_confirmado"
  | "status_automatico"
  | "automacoes_rodadas"
  | "conta_excluida"
  | "configuracoes_alteradas"
  | "senha_trocada"
  | "dois_fatores_refeito"
  | "codigos_recuperacao_novos"
  | "teste_estendido"
  | "cortesia_dada"
  | "pagamento_marcado"
  | "cancelamento_agendado"
  | "cancelamento_desfeito"
  | "redefinicao_senha_enviada"
  | "senha_redefinida"
  | "ver_como_iniciado"
  | "ver_como_encerrado";

type Detalhes = {
  email?: string | null;
  profissionalId?: string | null;
  antes?: unknown;
  depois?: unknown;
  motivo?: string | null;
};

/** Grava uma linha na auditoria. A tabela só aceita inclusões (ver migrations/0001_base.sql). */
export async function registrar(c: Context<AppEnv>, acao: Acao, d: Detalhes = {}): Promise<void> {
  const json = (v: unknown) => (v === undefined ? null : JSON.stringify(v));
  // Sem e-mail do Access (teste local), registra o e-mail da conta admin.
  const email =
    d.email ??
    (c.get("emailAccess") ||
      (await c.env.DB.prepare(`SELECT email FROM conta_admin WHERE id = 1`).first<{ email: string }>())?.email ||
      null);
  await c.env.DB.prepare(
    `INSERT INTO auditoria (quando, email, acao, profissional_id, antes, depois, motivo, ip, aparelho)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      new Date().toISOString(),
      email,
      acao,
      d.profissionalId ?? null,
      json(d.antes),
      json(d.depois),
      d.motivo ?? null,
      c.get("ip"),
      c.get("aparelho"),
    )
    .run();
}

/** Auditoria de ações do próprio sistema (automações diárias e webhook), sem sessão nem IP. */
export async function registrarSistema(env: Env, acao: Acao, d: Detalhes = {}, origem = "sistema"): Promise<void> {
  const json = (v: unknown) => (v === undefined ? null : JSON.stringify(v));
  await env.DB.prepare(
    `INSERT INTO auditoria (quando, email, acao, profissional_id, antes, depois, motivo, ip, aparelho)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
  )
    .bind(new Date().toISOString(), d.email ?? origem, acao, d.profissionalId ?? null, json(d.antes), json(d.depois), d.motivo ?? null, origem)
    .run();
}
