import type { Env } from "../env";

// Configuração de Minha página. Sem linha na tabela, valem os padrões.

export const CORES_PAGINA: Record<string, string> = {
  marinho: "#0b1f3a",
  dourado: "#8a6d12",
  rosa: "#b0476b",
  vinho: "#7a1f3d",
  lilas: "#6b4fa0",
  verde: "#2f6b4f",
  terracota: "#b4583a",
  grafite: "#2b2b2b",
};

export type Pagina = {
  ativa: number;
  titulo: string | null;
  apresentacao: string | null;
  endereco: string | null;
  instagram: string | null;
  cor: string;
  foto: string | null;
  antecedencia_horas: number;
  dias_a_frente: number;
  cancelar_ate_horas: number;
};

export const PAGINA_PADRAO: Pagina = {
  ativa: 1,
  titulo: null,
  apresentacao: null,
  endereco: null,
  instagram: null,
  cor: "marinho",
  foto: null,
  antecedencia_horas: 2,
  dias_a_frente: 30,
  cancelar_ate_horas: 12,
};

export async function lerPagina(env: Env, profId: string): Promise<Pagina> {
  const p = await env.DB.prepare(
    `SELECT ativa, titulo, apresentacao, endereco, instagram, cor, foto, antecedencia_horas, dias_a_frente, cancelar_ate_horas FROM paginas WHERE profissional_id = ?`,
  )
    .bind(profId)
    .first<Pagina>();
  return p ?? PAGINA_PADRAO;
}

/** Foto da página: só JPEG, PNG ou WebP em base64, pequena (o app reduz para 400 px antes de enviar). */
export const fotoValida = (v: string) => v.length <= 200_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v);

/** "@studio.ana", "studio.ana" ou o link do Instagram viram "studio.ana". */
export function limparInstagram(v: string): string | null {
  const t = v
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
  if (!t) return "";
  return /^[A-Za-z0-9._]{1,30}$/.test(t) ? t.toLowerCase() : null;
}
