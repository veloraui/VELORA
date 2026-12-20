import type { Env as EnvAdmin } from "../../admin/worker/env";
export { modoEmails, modoPagamentos } from "../../admin/worker/env";

// O app usa as mesmas regras e o mesmo banco do admin (admin/worker/lib), mais o login com Google.
export type Env = EnvAdmin & {
  /** Endereço do próprio app, ex.: https://app.veloraui.com.br */
  URL_APP?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Domínio das páginas públicas: <slug>.veloraui.com.br */
  DOMINIO_PAGINAS?: string;
};

export const dominioPaginas = (env: Env) => (env.DOMINIO_PAGINAS || "veloraui.com.br").replace(/^\.+|\/+$/g, "");

/** Endereço da página pública da profissional. No computador fica dentro do próprio app. */
export const urlPagina = (env: Env, slug: string) =>
  env.AMBIENTE === "local" ? `http://localhost:8788/#/p/${slug}` : `https://${slug}.${dominioPaginas(env)}`;

/** Endereço de uma tela dentro da página pública, ex.: pesquisa/<token>. */
export const urlNaPagina = (env: Env, slug: string, caminho: string) =>
  env.AMBIENTE === "local" ? `${urlPagina(env, slug)}/${caminho}` : `${urlPagina(env, slug)}/#/${caminho}`;

/** "google" com as credenciais, "simulado" no computador sem elas, "desligado" em produção sem elas. */
export const modoGoogle = (env: Env): "google" | "simulado" | "desligado" =>
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? "google" : env.AMBIENTE === "local" ? "simulado" : "desligado";

/** No computador, o app roda sempre em localhost:8788 (npm run dev). */
export const urlApp = (env: Env) =>
  env.AMBIENTE === "local" ? "http://localhost:8788" : (env.URL_APP || "https://app.veloraui.com.br").replace(/\/$/, "");

export type Profissional = {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  telefone: string | null;
  slug: string;
  status: "em_teste" | "ativa" | "em_atraso" | "suspensa" | "cancelada";
  origem: "admin" | "site";
  fim_do_teste: string;
  dia_ancora: number;
  proximo_vencimento: string;
  suspensa_em: string | null;
  cancelada_em: string | null;
  apagar_em: string | null;
  cancelar_no_vencimento: number;
  excluida_em: string | null;
  senha_hash: string | null;
  google_sub: string | null;
  falhas_login: number;
  login_bloqueado_ate: string | null;
  ultimo_acesso_em: string | null;
  criada_em: string;
};

export type Variaveis = {
  ip: string;
  aparelho: string;
  prof: Profissional;
  somenteLeitura: boolean;
  /** Fim da sessão do "Ver como" (só nela). */
  verComoAte: string | null;
};

export type AppEnv = { Bindings: Env; Variables: Variaveis };
