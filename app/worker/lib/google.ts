import { decodeJwt } from "jose";
import type { Env } from "../env";
import { urlApp } from "../env";
import { bytesAleatorios, paraBase64Url, sha256Hex } from "../../../admin/worker/lib/cripto";

// Login com o Google (OAuth 2.0 / OpenID Connect, fluxo com código e PKCE).
// O app troca o código pelo id_token direto com o Google, por HTTPS, então pode confiar no conteúdo dele.

export type ContaGoogle = { sub: string; email: string; nome: string };

export const retorno = (env: Env) => `${urlApp(env)}/api/google/retorno`;

/** Monta o endereço de login do Google e devolve o que precisa ficar guardado no cookie (estado e verificador). */
export async function inicio(env: Env, urlRetorno = retorno(env)): Promise<{ url: string; estado: string; verificador: string }> {
  const estado = paraBase64Url(bytesAleatorios(24));
  const verificador = paraBase64Url(bytesAleatorios(32));
  const desafio = paraBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador))));
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: urlRetorno,
    response_type: "code",
    scope: "openid email profile",
    state: estado,
    code_challenge: desafio,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${p}`, estado, verificador };
}

/** Troca o código pela conta Google. Devolve null se algo não bater. */
export async function concluir(env: Env, codigo: string, verificador: string, urlRetorno = retorno(env)): Promise<ContaGoogle | null> {
  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: codigo,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: urlRetorno,
      grant_type: "authorization_code",
      code_verifier: verificador,
    }),
  });
  if (!resp.ok) return null;
  const { id_token } = (await resp.json()) as { id_token?: string };
  if (!id_token) return null;
  return lerIdToken(id_token, env.GOOGLE_CLIENT_ID!);
}

/** Confere emissor, destinatário, validade e e-mail verificado do id_token. */
export function lerIdToken(idToken: string, clientId: string, agoraS = Math.floor(Date.now() / 1000)): ContaGoogle | null {
  let d: Record<string, unknown>;
  try {
    d = decodeJwt(idToken);
  } catch {
    return null;
  }
  const iss = d.iss;
  if (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") return null;
  if (d.aud !== clientId) return null;
  if (typeof d.exp !== "number" || d.exp < agoraS) return null;
  if (d.email_verified !== true || typeof d.email !== "string" || typeof d.sub !== "string") return null;
  const nome = typeof d.name === "string" ? d.name : d.email.split("@")[0];
  return { sub: d.sub, email: d.email.toLowerCase(), nome };
}

/** No computador, sem credenciais, o "Google" é de mentira: o sub sai do próprio e-mail. */
export async function contaSimulada(email: string, nome: string): Promise<ContaGoogle> {
  return { sub: `simulado-${(await sha256Hex(email.toLowerCase())).slice(0, 24)}`, email: email.toLowerCase(), nome };
}
