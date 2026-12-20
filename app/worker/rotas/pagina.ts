import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { urlPagina } from "../env";
import { registrarSistema } from "../../../admin/worker/lib/auditoria";
import { problemaNoSlug } from "../../../admin/worker/lib/regras";
import {
  CORES_PAGINA,
  fotoValida,
  lerPagina,
  limparInstagram,
} from "../lib/pagina";

// Fase C: Minha página (o que a cliente final vê e as regras do agendamento online).

const rotas = new Hono<AppEnv>();
type C = Context<AppEnv>;
const erro = (c: C, status: 400 | 409, mensagem: string) =>
  c.json({ erro: mensagem }, status);
const texto = (v: unknown, max: number) =>
  typeof v === "string"
    ? v
        .trim()
        .replace(/[ \t]+/g, " ")
        .slice(0, max)
    : "";
const inteiro = (v: unknown) =>
  typeof v === "number"
    ? v
    : typeof v === "string" && v.trim() !== ""
      ? Number(v)
      : NaN;
async function corpo(c: C): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

rotas.get("/pagina", async (c) => {
  const p = c.get("prof");
  const [pagina, servicos, horarios, online] = await Promise.all([
    lerPagina(c.env, p.id),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM servicos WHERE profissional_id = ? AND ativo = 1`,
    )
      .bind(p.id)
      .first<{ n: number }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM horarios_semana WHERE profissional_id = ?`,
    )
      .bind(p.id)
      .first<{ n: number }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM agendamentos WHERE profissional_id = ? AND origem = 'cliente' AND status = 'marcado'`,
    )
      .bind(p.id)
      .first<{ n: number }>(),
  ]);
  return c.json({
    pagina,
    slug: p.slug,
    url: urlPagina(c.env, p.slug),
    nome: p.nome,
    telefone: p.telefone,
    cores: CORES_PAGINA,
    faltando: {
      servicos: (servicos?.n ?? 0) === 0,
      horarios: (horarios?.n ?? 0) === 0,
    },
    marcadosPelaPagina: online?.n ?? 0,
  });
});

rotas.post("/pagina", async (c) => {
  const p = c.get("prof");
  const b = await corpo(c);
  const atual = await lerPagina(c.env, p.id);

  const slug = texto(b.slug, 60).toLowerCase();
  if (slug !== p.slug) {
    const problema = problemaNoSlug(slug);
    if (problema) return erro(c, 400, problema);
    const ocupado = await c.env.DB.prepare(
      `SELECT 1 FROM profissionais WHERE slug = ? AND id != ?`,
    )
      .bind(slug, p.id)
      .first();
    if (ocupado)
      return erro(c, 409, "Esse endereço já está em uso. Tente outro.");
  }
  const cor =
    typeof b.cor === "string" && b.cor in CORES_PAGINA ? b.cor : "marinho";
  const instagram = limparInstagram(texto(b.instagram, 120));
  if (instagram === null)
    return erro(
      c,
      400,
      "Confira o Instagram: só o nome de usuário, por exemplo @studio.ana.",
    );
  let foto: string | null = atual.foto;
  if (b.foto === null) foto = null;
  else if (typeof b.foto === "string" && b.foto !== atual.foto) {
    if (!fotoValida(b.foto))
      return erro(
        c,
        400,
        "Não deu para usar essa imagem. Tente uma foto em JPG ou PNG.",
      );
    foto = b.foto;
  }
  const antecedencia = inteiro(b.antecedenciaHoras);
  const diasAFrente = inteiro(b.diasAFrente);
  const cancelarAte = inteiro(b.cancelarAteHoras);
  if (!Number.isInteger(antecedencia) || antecedencia < 0 || antecedencia > 72)
    return erro(c, 400, "A antecedência precisa ser de 0 a 72 horas.");
  if (!Number.isInteger(diasAFrente) || diasAFrente < 1 || diasAFrente > 90)
    return erro(c, 400, "A agenda pode abrir de 1 a 90 dias à frente.");
  if (!Number.isInteger(cancelarAte) || cancelarAte < 0 || cancelarAte > 72)
    return erro(c, 400, "O prazo para cancelar precisa ser de 0 a 72 horas.");

  const agora = new Date().toISOString();
  const lotes = [
    c.env.DB.prepare(
      `INSERT INTO paginas (profissional_id, ativa, titulo, apresentacao, endereco, instagram, cor, foto, antecedencia_horas, dias_a_frente, cancelar_ate_horas, atualizada_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (profissional_id) DO UPDATE SET ativa = excluded.ativa, titulo = excluded.titulo, apresentacao = excluded.apresentacao,
         endereco = excluded.endereco, instagram = excluded.instagram, cor = excluded.cor, foto = excluded.foto,
         antecedencia_horas = excluded.antecedencia_horas, dias_a_frente = excluded.dias_a_frente,
         cancelar_ate_horas = excluded.cancelar_ate_horas, atualizada_em = excluded.atualizada_em`,
    ).bind(
      p.id,
      b.ativa === false ? 0 : 1,
      texto(b.titulo, 80) || null,
      typeof b.apresentacao === "string"
        ? b.apresentacao.trim().slice(0, 600) || null
        : null,
      texto(b.endereco, 200) || null,
      instagram || null,
      cor,
      foto,
      antecedencia,
      diasAFrente,
      cancelarAte,
      agora,
    ),
  ];
  if (slug !== p.slug)
    lotes.push(
      c.env.DB.prepare(
        `UPDATE profissionais SET slug = ?, atualizada_em = ? WHERE id = ?`,
      ).bind(slug, agora, p.id),
    );
  await c.env.DB.batch(lotes);
  if (slug !== p.slug) {
    await registrarSistema(
      c.env,
      "profissional_editada",
      {
        email: p.email,
        profissionalId: p.id,
        antes: { slug: p.slug },
        depois: { slug },
        motivo: "Trocou o endereço da página no app",
      },
      "app",
    );
  }
  return c.json({ ok: true, url: urlPagina(c.env, slug) });
});

export default rotas;
