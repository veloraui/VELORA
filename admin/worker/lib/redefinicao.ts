import type { Env } from "../env";
import { bytesAleatorios, paraBase64Url, sha256Hex } from "./cripto";
import { enviarEmail } from "./email";
import { modelos } from "./modelos-email";

// Links de "criar ou redefinir senha" do app da profissional. Usado pelo app (Esqueci a senha)
// e pelo admin (botão "Enviar redefinição de senha" da ficha).

/** Validade do link: 1 hora quando ela mesma pede, 2 dias quando os sócios enviam. */
export const HORAS_VALIDADE = { app: 1, admin: 48 } as const;
/** No máximo 3 links por hora para a mesma conta, para ninguém lotar a caixa dela. */
const MAX_POR_HORA = 3;

type Prof = { id: string; nome: string; email: string; senha_hash: string | null };

export async function enviarRedefinicao(
  env: Env,
  prof: Prof,
  origem: "app" | "admin",
  urlApp: string,
): Promise<{ resultado: "enviado" | "limite" | "falhou"; link: string | null }> {
  const agora = Date.now();
  const recentes = await env.DB.prepare(`SELECT COUNT(*) AS n FROM redefinicoes_senha WHERE profissional_id = ? AND criada_em > ?`)
    .bind(prof.id, new Date(agora - 60 * 60 * 1000).toISOString())
    .first<{ n: number }>();
  if ((recentes?.n ?? 0) >= MAX_POR_HORA) return { resultado: "limite", link: null };

  const token = paraBase64Url(bytesAleatorios(32));
  const hash = await sha256Hex(token);
  const horas = HORAS_VALIDADE[origem];
  await env.DB.prepare(
    `INSERT INTO redefinicoes_senha (token_hash, profissional_id, origem, criada_em, expira_em) VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(hash, prof.id, origem, new Date(agora).toISOString(), new Date(agora + horas * 60 * 60 * 1000).toISOString())
    .run();

  const link = `${urlApp.replace(/\/$/, "")}/#/redefinir/${token}`;
  const m = modelos.redefinirSenha(prof, link, !prof.senha_hash, horas);
  const r = await enviarEmail(env, { chave: `redefinir:${hash}`, profissionalId: prof.id, para: prof.email, assunto: m.assunto, html: m.html });
  return { resultado: r === "falhou" ? "falhou" : "enviado", link };
}
