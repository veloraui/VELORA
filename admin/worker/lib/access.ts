import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Env } from "../env";

// Confere o token que o Cloudflare Access põe em cada requisição (cabeçalho Cf-Access-Jwt-Assertion).
// Sem ele, ou com ele inválido, a API recusa a requisição.

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksDominio = "";

export async function emailDoAccess(req: Request, env: Env): Promise<string | null> {
  const token = req.headers.get("Cf-Access-Jwt-Assertion");
  const dominio = env.ACCESS_TEAM_DOMAIN?.replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!token || !dominio || !env.ACCESS_AUD) return null;

  if (!jwks || jwksDominio !== dominio) {
    jwks = createRemoteJWKSet(new URL(`https://${dominio}/cdn-cgi/access/certs`));
    jwksDominio = dominio;
  }
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://${dominio}`,
      audience: env.ACCESS_AUD,
    });
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}
