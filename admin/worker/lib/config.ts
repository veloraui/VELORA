import type { Env } from "../env";

// Valores editáveis na tela Configurações (tabela configuracoes, migração 0004).

export type Config = {
  preco_centavos: number;
  dias_teste: number;
  dias_carencia: number;
  dias_antecedencia: number;
  dias_suspensa_ate_cancelar: number;
  dias_retencao: number;
};

export const PADRAO: Config = {
  preco_centavos: 6990,
  dias_teste: 10,
  dias_carencia: 5,
  dias_antecedencia: 3,
  dias_suspensa_ate_cancelar: 30,
  dias_retencao: 120,
};

/** Limites aceitos em cada campo, para um erro de digitação não parar a cobrança. */
export const LIMITES: Record<keyof Config, { min: number; max: number; nome: string }> = {
  preco_centavos: { min: 100, max: 100000, nome: "Preço" },
  dias_teste: { min: 0, max: 60, nome: "Dias de teste" },
  dias_carencia: { min: 1, max: 30, nome: "Dias de carência" },
  dias_antecedencia: { min: 0, max: 15, nome: "Antecedência da cobrança" },
  dias_suspensa_ate_cancelar: { min: 1, max: 180, nome: "Dias suspensa até cancelar" },
  dias_retencao: { min: 30, max: 365, nome: "Dias de retenção" },
};

export const CHAVES = Object.keys(PADRAO) as (keyof Config)[];

export async function lerConfig(env: Env): Promise<Config> {
  const linhas = (await env.DB.prepare(`SELECT chave, valor FROM configuracoes`).all<{ chave: string; valor: number }>()).results;
  const cfg = { ...PADRAO };
  for (const l of linhas) if (l.chave in cfg) cfg[l.chave as keyof Config] = l.valor;
  return cfg;
}

/** Devolve o problema do primeiro campo inválido, ou null. */
export function problemaNaConfig(valores: Partial<Record<keyof Config, unknown>>): string | null {
  for (const chave of CHAVES) {
    const v = valores[chave];
    if (v === undefined) continue;
    const { min, max, nome } = LIMITES[chave];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
      return chave === "preco_centavos"
        ? `${nome}: use um valor entre R$ ${(min / 100).toFixed(2).replace(".", ",")} e R$ ${(max / 100).toFixed(2).replace(".", ",")}.`
        : `${nome}: use um número inteiro entre ${min} e ${max}.`;
    }
  }
  return null;
}
