export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  AMBIENTE: "local" | "producao";
  CHAVE_CRIPTO: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** "simulado" (padrão no computador) ou "mercadopago". */
  PAGAMENTOS?: "simulado" | "mercadopago";
  /** "simulado" (padrão no computador) ou "resend". */
  EMAILS?: "simulado" | "resend";
  MP_ACCESS_TOKEN?: string;
  MP_WEBHOOK_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_REMETENTE?: string;
  /** Endereço público do painel, ex.: https://admin.veloraui.com.br (para o webhook do Mercado Pago). */
  URL_PUBLICA?: string;
  /** Endereço do app da profissional, ex.: https://app.veloraui.com.br (links de criar ou redefinir senha). */
  URL_APP?: string;
};

// No computador, sem credenciais no .dev.vars, tudo fica simulado (mesmo com o wrangler.jsonc pedindo o real).
export const modoPagamentos = (env: Env): "simulado" | "mercadopago" =>
  env.AMBIENTE === "local" && !env.MP_ACCESS_TOKEN ? "simulado" : (env.PAGAMENTOS ?? "mercadopago");
export const modoEmails = (env: Env): "simulado" | "resend" =>
  env.AMBIENTE === "local" && !env.RESEND_API_KEY ? "simulado" : (env.EMAILS ?? "resend");

export type Variaveis = {
  /** E-mail que o Cloudflare Access confirmou (vazio no modo local). */
  emailAccess: string;
  ip: string;
  aparelho: string;
};

export type AppEnv = { Bindings: Env; Variables: Variaveis };
