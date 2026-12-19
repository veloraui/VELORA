export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  AMBIENTE: "local" | "producao";
  CHAVE_CRIPTO: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
};

export type Variaveis = {
  /** E-mail que o Cloudflare Access confirmou (vazio no modo local). */
  emailAccess: string;
  ip: string;
  aparelho: string;
};

export type AppEnv = { Bindings: Env; Variables: Variaveis };
