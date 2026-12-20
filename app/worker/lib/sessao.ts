import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, Profissional } from "../env";
import { bytesAleatorios, paraBase64Url, sha256Hex } from "../../../admin/worker/lib/cripto";

// Sessão de 30 dias, renovada enquanto ela usa o app (no celular, ninguém quer entrar toda hora).
export const DURACAO_MS = 30 * 24 * 60 * 60 * 1000;
const RENOVAR_MS = 24 * 60 * 60 * 1000;

const nomeCookie = (c: Context<AppEnv>) => (c.env.AMBIENTE === "local" ? "velora_app" : "__Host-velora_app");

function gravarCookie(c: Context<AppEnv>, token: string) {
  setCookie(c, nomeCookie(c), token, {
    httpOnly: true,
    secure: c.env.AMBIENTE !== "local",
    // Lax (e não Strict) para a sessão valer quando ela volta do Google ou abre um link do e-mail.
    sameSite: "Lax",
    path: "/",
    maxAge: DURACAO_MS / 1000,
  });
}

/** "Ver como a profissional" (admin): sessão somente leitura de 15 minutos, sem renovar. */
export const DURACAO_VER_COMO_MS = 15 * 60 * 1000;

export async function criarSessaoVerComo(c: Context<AppEnv>, profissionalId: string, adminEmail: string): Promise<void> {
  const token = paraBase64Url(bytesAleatorios(32));
  const agora = Date.now();
  const iso = new Date(agora).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO sessoes_profissional (token_hash, profissional_id, criada_em, ultimo_uso_em, expira_em, somente_leitura, admin_email, ip, aparelho)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
  )
    .bind(await sha256Hex(token), profissionalId, iso, iso, new Date(agora + DURACAO_VER_COMO_MS).toISOString(), adminEmail, c.get("ip"), c.get("aparelho"))
    .run();
  setCookie(c, nomeCookie(c), token, {
    httpOnly: true,
    secure: c.env.AMBIENTE !== "local",
    sameSite: "Lax",
    path: "/",
    maxAge: DURACAO_VER_COMO_MS / 1000,
  });
}

export async function criarSessao(c: Context<AppEnv>, profissionalId: string): Promise<void> {
  const token = paraBase64Url(bytesAleatorios(32));
  const agora = Date.now();
  const iso = new Date(agora).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO sessoes_profissional (token_hash, profissional_id, criada_em, ultimo_uso_em, expira_em, ip, aparelho)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(await sha256Hex(token), profissionalId, iso, iso, new Date(agora + DURACAO_MS).toISOString(), c.get("ip"), c.get("aparelho")),
    c.env.DB.prepare(`UPDATE profissionais SET ultimo_acesso_em = ?, falhas_login = 0, login_bloqueado_ate = NULL WHERE id = ?`).bind(iso, profissionalId),
    // Limpa sessões vencidas de todo mundo, para a tabela não crescer à toa.
    c.env.DB.prepare(`DELETE FROM sessoes_profissional WHERE expira_em < ?`).bind(iso),
  ]);
  gravarCookie(c, token);
}

/** Confere o cookie e devolve a profissional dona da sessão (ou null). */
export async function lerSessao(
  c: Context<AppEnv>,
): Promise<{ prof: Profissional; somenteLeitura: boolean; adminEmail: string | null; expiraEm: string } | null> {
  const token = getCookie(c, nomeCookie(c));
  if (!token) return null;
  const hash = await sha256Hex(token);
  const s = await c.env.DB.prepare(
    `SELECT profissional_id, ultimo_uso_em, expira_em, somente_leitura, admin_email FROM sessoes_profissional WHERE token_hash = ?`,
  )
    .bind(hash)
    .first<{ profissional_id: string; ultimo_uso_em: string; expira_em: string; somente_leitura: number; admin_email: string | null }>();
  if (!s) return null;
  const agora = Date.now();
  if (agora > Date.parse(s.expira_em)) {
    await c.env.DB.prepare(`DELETE FROM sessoes_profissional WHERE token_hash = ?`).bind(hash).run();
    return null;
  }
  const prof = await c.env.DB.prepare(`SELECT * FROM profissionais WHERE id = ?`).bind(s.profissional_id).first<Profissional>();
  if (!prof || prof.excluida_em) return null;

  // Renova uma vez por dia: mais 30 dias a partir de agora (só nas sessões normais).
  if (!s.somente_leitura && agora - Date.parse(s.ultimo_uso_em) > RENOVAR_MS) {
    const iso = new Date(agora).toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE sessoes_profissional SET ultimo_uso_em = ?, expira_em = ? WHERE token_hash = ?`).bind(
        iso,
        new Date(agora + DURACAO_MS).toISOString(),
        hash,
      ),
      c.env.DB.prepare(`UPDATE profissionais SET ultimo_acesso_em = ? WHERE id = ?`).bind(iso, prof.id),
    ]);
    gravarCookie(c, token);
  }
  return { prof, somenteLeitura: !!s.somente_leitura, adminEmail: s.admin_email, expiraEm: s.expira_em };
}

export async function encerrarSessao(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, nomeCookie(c));
  if (token) await c.env.DB.prepare(`DELETE FROM sessoes_profissional WHERE token_hash = ?`).bind(await sha256Hex(token)).run();
  deleteCookie(c, nomeCookie(c), { path: "/", secure: c.env.AMBIENTE !== "local" });
}

/** Depois de trocar a senha: derruba as outras sessões dela e mantém só a atual (se houver). */
export async function encerrarOutrasSessoes(c: Context<AppEnv>, profissionalId: string): Promise<void> {
  const token = getCookie(c, nomeCookie(c));
  await c.env.DB.prepare(`DELETE FROM sessoes_profissional WHERE profissional_id = ? AND token_hash != ?`)
    .bind(profissionalId, token ? await sha256Hex(token) : "")
    .run();
}
