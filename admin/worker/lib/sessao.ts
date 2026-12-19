import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv } from "../env";
import { bytesAleatorios, paraBase64Url, sha256Hex } from "./cripto";

// Sessão de 8 horas, que também acaba depois de 30 minutos sem uso.
export const DURACAO_MAXIMA_MS = 8 * 60 * 60 * 1000;
export const INATIVIDADE_MS = 30 * 60 * 1000;
// Para não gravar no banco a cada clique, o "último uso" só é atualizado de minuto em minuto.
const ATUALIZAR_USO_MS = 60 * 1000;

function nomeCookie(c: Context<AppEnv>): string {
  // O prefixo __Host- obriga Secure, Path=/ e nenhum Domain: o cookie fica preso a admin.veloraui.com.br.
  return c.env.AMBIENTE === "local" ? "velora_admin" : "__Host-velora_admin";
}

export async function criarSessao(c: Context<AppEnv>): Promise<void> {
  const token = paraBase64Url(bytesAleatorios(32));
  const agora = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO sessoes (token_hash, criada_em, ultimo_uso_em, expira_em, ip, aparelho)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      await sha256Hex(token),
      new Date(agora).toISOString(),
      new Date(agora).toISOString(),
      new Date(agora + DURACAO_MAXIMA_MS).toISOString(),
      c.get("ip"),
      c.get("aparelho"),
    )
    .run();
  setCookie(c, nomeCookie(c), token, {
    httpOnly: true,
    // No computador o painel roda em http://localhost, sem HTTPS.
    secure: c.env.AMBIENTE !== "local",
    sameSite: "Strict",
    path: "/",
    maxAge: DURACAO_MAXIMA_MS / 1000,
  });
}

/** Confere o cookie. Devolve true se a sessão é válida (e renova o "último uso"). */
export async function sessaoValida(c: Context<AppEnv>): Promise<boolean> {
  const token = getCookie(c, nomeCookie(c));
  if (!token) return false;
  const hash = await sha256Hex(token);
  const s = await c.env.DB.prepare(`SELECT ultimo_uso_em, expira_em FROM sessoes WHERE token_hash = ?`)
    .bind(hash)
    .first<{ ultimo_uso_em: string; expira_em: string }>();
  if (!s) return false;

  const agora = Date.now();
  const ultimoUso = Date.parse(s.ultimo_uso_em);
  if (agora > Date.parse(s.expira_em) || agora - ultimoUso > INATIVIDADE_MS) {
    await c.env.DB.prepare(`DELETE FROM sessoes WHERE token_hash = ?`).bind(hash).run();
    return false;
  }
  if (agora - ultimoUso > ATUALIZAR_USO_MS) {
    await c.env.DB.prepare(`UPDATE sessoes SET ultimo_uso_em = ? WHERE token_hash = ?`)
      .bind(new Date(agora).toISOString(), hash)
      .run();
  }
  return true;
}

export async function encerrarSessao(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, nomeCookie(c));
  if (token) {
    await c.env.DB.prepare(`DELETE FROM sessoes WHERE token_hash = ?`).bind(await sha256Hex(token)).run();
  }
  deleteCookie(c, nomeCookie(c), { path: "/", secure: c.env.AMBIENTE !== "local" });
}

/** Apaga sessões vencidas. Chamado a cada login, para a tabela não crescer à toa. */
export async function limparSessoesVencidas(c: Context<AppEnv>): Promise<void> {
  const limiteInatividade = new Date(Date.now() - INATIVIDADE_MS).toISOString();
  await c.env.DB.prepare(`DELETE FROM sessoes WHERE expira_em < ? OR ultimo_uso_em < ?`)
    .bind(new Date().toISOString(), limiteInatividade)
    .run();
}

/** Depois de trocar a senha ou o 2FA: derruba as outras sessões abertas e mantém só a atual. */
export async function encerrarOutrasSessoes(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, nomeCookie(c));
  await c.env.DB.prepare(`DELETE FROM sessoes WHERE token_hash != ?`).bind(token ? await sha256Hex(token) : "").run();
}
