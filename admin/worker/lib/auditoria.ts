import type { Context } from "hono";
import type { AppEnv } from "../env";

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
  | "anotacao_criada";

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
