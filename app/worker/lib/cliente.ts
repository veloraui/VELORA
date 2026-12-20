import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, Env } from "../env";
import { dominioPaginas } from "../env";
import { bytesAleatorios, paraBase64Url, sha256Hex } from "../../../admin/worker/lib/cripto";

// Conta da cliente final (quem agenda pela página pública). Entra com o Google e informa o WhatsApp.
// Em produção o cookie vale para todo *.veloraui.com.br: ela entra uma vez e agenda com qualquer profissional.

export type ContaCliente = { id: string; google_sub: string; email: string; nome: string; telefone: string | null };

const DURACAO_MS = 90 * 24 * 60 * 60 * 1000;
const RENOVAR_MS = 24 * 60 * 60 * 1000;
export const COOKIE_CLIENTE = "velora_cliente";

/** Opções dos cookies da cliente: no computador só localhost; em produção, o domínio inteiro das páginas. */
export const opcoesCookie = (env: Env, path = "/") =>
  env.AMBIENTE === "local"
    ? { path, secure: false }
    : { path, secure: true, domain: `.${dominioPaginas(env)}` };

function gravar(c: Context<AppEnv>, token: string) {
  setCookie(c, COOKIE_CLIENTE, token, { ...opcoesCookie(c.env), httpOnly: true, sameSite: "Lax", maxAge: DURACAO_MS / 1000 });
}

export async function criarSessaoCliente(c: Context<AppEnv>, contaId: string): Promise<void> {
  const token = paraBase64Url(bytesAleatorios(32));
  const agora = Date.now();
  const iso = new Date(agora).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO sessoes_cliente (token_hash, conta_id, criada_em, ultimo_uso_em, expira_em) VALUES (?, ?, ?, ?, ?)`).bind(
      await sha256Hex(token),
      contaId,
      iso,
      iso,
      new Date(agora + DURACAO_MS).toISOString(),
    ),
    c.env.DB.prepare(`UPDATE contas_cliente SET ultimo_acesso_em = ? WHERE id = ?`).bind(iso, contaId),
    c.env.DB.prepare(`DELETE FROM sessoes_cliente WHERE expira_em < ?`).bind(iso),
  ]);
  gravar(c, token);
}

export async function lerSessaoCliente(c: Context<AppEnv>): Promise<ContaCliente | null> {
  const token = getCookie(c, COOKIE_CLIENTE);
  if (!token || token.length > 100) return null;
  const hash = await sha256Hex(token);
  const s = await c.env.DB.prepare(`SELECT conta_id, ultimo_uso_em, expira_em FROM sessoes_cliente WHERE token_hash = ?`)
    .bind(hash)
    .first<{ conta_id: string; ultimo_uso_em: string; expira_em: string }>();
  if (!s) return null;
  const agora = Date.now();
  if (agora > Date.parse(s.expira_em)) {
    await c.env.DB.prepare(`DELETE FROM sessoes_cliente WHERE token_hash = ?`).bind(hash).run();
    return null;
  }
  const conta = await c.env.DB.prepare(`SELECT id, google_sub, email, nome, telefone FROM contas_cliente WHERE id = ?`).bind(s.conta_id).first<ContaCliente>();
  if (!conta) return null;
  if (agora - Date.parse(s.ultimo_uso_em) > RENOVAR_MS) {
    const iso = new Date(agora).toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE sessoes_cliente SET ultimo_uso_em = ?, expira_em = ? WHERE token_hash = ?`).bind(iso, new Date(agora + DURACAO_MS).toISOString(), hash),
      c.env.DB.prepare(`UPDATE contas_cliente SET ultimo_acesso_em = ? WHERE id = ?`).bind(iso, conta.id),
    ]);
    gravar(c, token);
  }
  return conta;
}

export async function encerrarSessaoCliente(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, COOKIE_CLIENTE);
  if (token) await c.env.DB.prepare(`DELETE FROM sessoes_cliente WHERE token_hash = ?`).bind(await sha256Hex(token)).run();
  deleteCookie(c, COOKIE_CLIENTE, opcoesCookie(c.env));
}

/** Acha (pelo Google) ou cria a conta da cliente. */
export async function contaDoGoogle(env: Env, g: { sub: string; email: string; nome: string }): Promise<ContaCliente> {
  const existente = await env.DB.prepare(`SELECT id, google_sub, email, nome, telefone FROM contas_cliente WHERE google_sub = ?`).bind(g.sub).first<ContaCliente>();
  if (existente) {
    if (existente.email !== g.email) await env.DB.prepare(`UPDATE contas_cliente SET email = ? WHERE id = ?`).bind(g.email, existente.id).run();
    return { ...existente, email: g.email };
  }
  const conta: ContaCliente = { id: crypto.randomUUID(), google_sub: g.sub, email: g.email, nome: g.nome.slice(0, 120), telefone: null };
  await env.DB.prepare(`INSERT INTO contas_cliente (id, google_sub, email, nome, telefone, criada_em) VALUES (?, ?, ?, ?, NULL, ?)`)
    .bind(conta.id, conta.google_sub, conta.email, conta.nome, new Date().toISOString())
    .run();
  return conta;
}
