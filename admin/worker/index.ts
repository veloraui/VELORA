import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "./env";
import { emailDoAccess } from "./lib/access";
import { registrar } from "./lib/auditoria";
import {
  cifrar,
  conferirSenha,
  conferirTotp,
  decifrar,
  gerarCodigosRecuperacao,
  gerarHashSenha,
  linkOtpauth,
  normalizarCodigoRecuperacao,
  novoSegredoTotp,
  problemaNaSenha,
  sha256Hex,
} from "./lib/cripto";
import profissionais from "./rotas/profissionais";
import cobrancas from "./rotas/cobrancas";
import webhooks from "./rotas/webhooks";
import gestao, { arquivoCsv, csv } from "./rotas/gestao";
import conta from "./rotas/conta";
import { enviarEmail } from "./lib/email";
import { modelos } from "./lib/modelos-email";
import { rodarAutomacoes } from "./lib/automacoes";
import { hojeRecife } from "./lib/regras";
import type { Env } from "./env";
import { criarSessao, encerrarSessao, limparSessoesVencidas, sessaoValida } from "./lib/sessao";

// Após 5 tentativas erradas seguidas, o login fica bloqueado por 15 minutos.
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;

type Conta = {
  email: string;
  senha_hash: string;
  totp_segredo_cifrado: string;
  totp_ativo: number;
  totp_ultimo_passo: number;
  falhas_seguidas: number;
  bloqueada_ate: string | null;
};

const app = new Hono<AppEnv>().basePath("/api");

const erro = (c: Context<AppEnv>, status: 400 | 401 | 403 | 404 | 409 | 429, mensagem: string) =>
  c.json({ erro: mensagem }, status);

// 1. Contexto de cada requisição: IP e aparelho vão para a auditoria. Respostas da API nunca ficam em cache.
app.use("*", async (c, next) => {
  c.set("ip", c.req.header("CF-Connecting-IP") ?? "local");
  c.set("aparelho", (c.req.header("User-Agent") ?? "").slice(0, 300));
  c.set("emailAccess", "");
  await next();
  c.header("Cache-Control", "no-store");
});

// 2. Cloudflare Access: fora do computador local, toda chamada precisa do token do Access.
// O webhook do Mercado Pago não passa pelo Access nem pela checagem de origem (tem assinatura própria).
const ehWebhook = (caminho: string) => caminho.startsWith("/api/webhooks/");

app.use("*", async (c, next) => {
  if (c.env.AMBIENTE === "local" || ehWebhook(c.req.path)) return next();
  const email = await emailDoAccess(c.req.raw, c.env);
  if (!email) return erro(c, 403, "Acesso negado pelo Cloudflare Access.");
  c.set("emailAccess", email);
  return next();
});

// 3. Proteção contra CSRF: o que grava só é aceito se vier do próprio painel.
app.use("*", async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD" || ehWebhook(c.req.path)) return next();
  const origem = c.req.header("Origin");
  const permitidas = [new URL(c.req.url).origin];
  // No computador, "npm run dev:telas" abre as telas em localhost:5173 e repassa a API para cá.
  if (c.env.AMBIENTE === "local") permitidas.push("http://localhost:5173");
  if (!origem || !permitidas.includes(origem)) return erro(c, 403, "Origem não permitida.");
  return next();
});

async function lerConta(c: Context<AppEnv>): Promise<Conta | null> {
  return c.env.DB.prepare(
    `SELECT email, senha_hash, totp_segredo_cifrado, totp_ativo, totp_ultimo_passo, falhas_seguidas, bloqueada_ate
     FROM conta_admin WHERE id = 1`,
  ).first<Conta>();
}

async function corpo<T>(c: Context<AppEnv>): Promise<Partial<T>> {
  try {
    return (await c.req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");

// ---------- Rotas públicas ----------

app.get("/estado", async (c) => {
  const conta = await lerConta(c);
  return c.json({
    configurada: !!conta?.totp_ativo,
    logado: await sessaoValida(c),
    ambiente: c.env.AMBIENTE === "local" ? "local" : "producao",
  });
});

// Primeiro acesso, passo 1: e-mail e senha. Gera o segredo do 2FA para cadastrar no celular.
app.post("/primeiro-acesso/iniciar", async (c) => {
  const conta = await lerConta(c);
  if (conta?.totp_ativo) return erro(c, 409, "A conta do admin já foi criada.");

  const b = await corpo<{ email: string; senha: string }>(c);
  const email = texto(b.email, 200).trim().toLowerCase();
  const senha = texto(b.senha, 201);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro(c, 400, "Informe um e-mail válido.");
  const problema = problemaNaSenha(senha);
  if (problema) return erro(c, 400, problema);

  const segredo = novoSegredoTotp();
  const agora = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT OR REPLACE INTO conta_admin
       (id, email, senha_hash, totp_segredo_cifrado, totp_ativo, totp_ultimo_passo, falhas_seguidas, bloqueada_ate, criada_em, atualizada_em)
     VALUES (1, ?, ?, ?, 0, 0, 0, NULL, ?, ?)`,
  )
    .bind(email, await gerarHashSenha(senha), await cifrar(segredo, c.env.CHAVE_CRIPTO), agora, agora)
    .run();

  return c.json({ segredo, otpauth: linkOtpauth(segredo, email) });
});

// Primeiro acesso, passo 2: confirma o código do app autenticador e entrega os códigos de recuperação.
app.post("/primeiro-acesso/confirmar", async (c) => {
  const conta = await lerConta(c);
  if (!conta) return erro(c, 400, "Comece pelo e-mail e senha.");
  if (conta.totp_ativo) return erro(c, 409, "A conta do admin já foi criada.");

  const b = await corpo<{ codigo: string }>(c);
  const segredo = await decifrar(conta.totp_segredo_cifrado, c.env.CHAVE_CRIPTO);
  const passo = await conferirTotp(segredo, texto(b.codigo, 20), conta.totp_ultimo_passo);
  if (passo === null) return erro(c, 400, "Código incorreto. Confira se o relógio do celular está certo e tente de novo.");

  const ativou = await c.env.DB.prepare(
    `UPDATE conta_admin SET totp_ativo = 1, totp_ultimo_passo = ?, atualizada_em = ? WHERE id = 1 AND totp_ativo = 0`,
  )
    .bind(passo, new Date().toISOString())
    .run();
  if (ativou.meta.changes !== 1) return erro(c, 409, "A conta do admin já foi criada.");

  const codigos = gerarCodigosRecuperacao(10);
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM codigos_recuperacao`),
    ...(await Promise.all(
      codigos.map(async (cod) =>
        c.env.DB.prepare(`INSERT INTO codigos_recuperacao (hash) VALUES (?)`).bind(
          await sha256Hex(normalizarCodigoRecuperacao(cod)),
        ),
      ),
    )),
  ]);

  await registrar(c, "conta_criada", { email: c.get("emailAccess") || conta.email });
  await criarSessao(c);
  return c.json({ codigosRecuperacao: codigos });
});

app.post("/entrar", async (c) => {
  const conta = await lerConta(c);
  if (!conta?.totp_ativo) return erro(c, 409, "A conta do admin ainda não foi criada.");
  const quem = c.get("emailAccess") || conta.email;

  const agora = Date.now();
  if (conta.bloqueada_ate && Date.parse(conta.bloqueada_ate) > agora) {
    const minutos = Math.ceil((Date.parse(conta.bloqueada_ate) - agora) / 60000);
    return erro(c, 429, `Muitas tentativas erradas. Tente de novo em ${minutos} min.`);
  }

  const b = await corpo<{ email: string; senha: string; codigo: string; codigoRecuperacao: string }>(c);
  const emailOk = texto(b.email, 200).trim().toLowerCase() === conta.email;
  // A senha é sempre conferida, mesmo com e-mail errado, para a resposta levar o mesmo tempo.
  const senhaOk = await conferirSenha(texto(b.senha, 201), conta.senha_hash);

  let segundoFatorOk = false;
  let usouRecuperacao = false;
  if (emailOk && senhaOk) {
    const recuperacao = normalizarCodigoRecuperacao(texto(b.codigoRecuperacao, 40));
    if (recuperacao) {
      const r = await c.env.DB.prepare(
        `UPDATE codigos_recuperacao SET usado_em = ? WHERE hash = ? AND usado_em IS NULL`,
      )
        .bind(new Date(agora).toISOString(), await sha256Hex(recuperacao))
        .run();
      segundoFatorOk = r.meta.changes === 1;
      usouRecuperacao = segundoFatorOk;
    } else {
      const segredo = await decifrar(conta.totp_segredo_cifrado, c.env.CHAVE_CRIPTO);
      const passo = await conferirTotp(segredo, texto(b.codigo, 20), conta.totp_ultimo_passo, agora);
      if (passo !== null) {
        // Grava o passo usado: o mesmo código não entra duas vezes.
        const r = await c.env.DB.prepare(
          `UPDATE conta_admin SET totp_ultimo_passo = ? WHERE id = 1 AND totp_ultimo_passo < ?`,
        )
          .bind(passo, passo)
          .run();
        segundoFatorOk = r.meta.changes === 1;
      }
    }
  }

  if (!segundoFatorOk) {
    const r = await c.env.DB.prepare(
      `UPDATE conta_admin SET falhas_seguidas = falhas_seguidas + 1 WHERE id = 1 RETURNING falhas_seguidas`,
    ).first<{ falhas_seguidas: number }>();
    const falhas = r?.falhas_seguidas ?? MAX_FALHAS;
    if (falhas >= MAX_FALHAS) {
      const ate = new Date(agora + BLOQUEIO_MS).toISOString();
      await c.env.DB.prepare(`UPDATE conta_admin SET falhas_seguidas = 0, bloqueada_ate = ? WHERE id = 1`).bind(ate).run();
      await registrar(c, "login_bloqueado", { email: quem, motivo: `${MAX_FALHAS} tentativas erradas seguidas` });
      // Avisa os sócios no e-mail da conta admin (no computador, fica na Caixa de saída).
      const m = modelos.loginBloqueado(ate, c.get("ip"));
      c.executionCtx.waitUntil(
        enviarEmail(c.env, { chave: `bloqueio:${ate}`, profissionalId: null, para: conta.email, assunto: m.assunto, html: m.html }).catch(
          (e) => console.error("Aviso de bloqueio", e),
        ),
      );
      return erro(c, 429, "Muitas tentativas erradas. O login ficou bloqueado por 15 minutos.");
    }
    await registrar(c, "login_falhou", { email: quem });
    const restam = MAX_FALHAS - falhas;
    return erro(
      c,
      401,
      `E-mail, senha ou código incorretos. ${restam === 1 ? "Resta 1 tentativa" : `Restam ${restam} tentativas`} antes do bloqueio.`,
    );
  }

  await c.env.DB.prepare(`UPDATE conta_admin SET falhas_seguidas = 0, bloqueada_ate = NULL WHERE id = 1`).run();
  await limparSessoesVencidas(c);
  await criarSessao(c);
  if (usouRecuperacao) {
    const restantes = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM codigos_recuperacao WHERE usado_em IS NULL`,
    ).first<{ n: number }>();
    await registrar(c, "login_com_codigo_recuperacao", { email: quem, depois: { codigosRestantes: restantes?.n ?? 0 } });
    return c.json({ ok: true, codigosRecuperacaoRestantes: restantes?.n ?? 0 });
  }
  await registrar(c, "login_ok", { email: quem });
  return c.json({ ok: true });
});

app.route("/webhooks", webhooks);

// ---------- Daqui para baixo, só com sessão ----------

app.use("*", async (c, next) => {
  if (!(await sessaoValida(c))) return erro(c, 401, "Sua sessão acabou. Entre de novo.");
  return next();
});

app.post("/sair", async (c) => {
  const conta = await lerConta(c);
  await registrar(c, "saiu", { email: c.get("emailAccess") || conta?.email });
  await encerrarSessao(c);
  return c.json({ ok: true });
});

app.get("/eu", async (c) => {
  const conta = await lerConta(c);
  const rec = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM codigos_recuperacao WHERE usado_em IS NULL`).first<{
    n: number;
  }>();
  return c.json({ email: conta?.email, emailAccess: c.get("emailAccess") || null, codigosRecuperacaoRestantes: rec?.n ?? 0 });
});

// Números da tela inicial: atividade de acesso dos últimos 7 dias.
app.get("/resumo", async (c) => {
  const desde = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const contar = (acoes: string[]) =>
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM auditoria WHERE quando >= ? AND acao IN (${acoes.map(() => "?").join(",")})`,
    )
      .bind(desde, ...acoes)
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0);
  const [entradas, erros, bloqueios, sessoes, recentes] = await Promise.all([
    contar(["login_ok", "login_com_codigo_recuperacao", "conta_criada"]),
    contar(["login_falhou"]),
    contar(["login_bloqueado"]),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM sessoes WHERE expira_em > ? AND ultimo_uso_em > ?`)
      .bind(new Date().toISOString(), new Date(Date.now() - 30 * 60 * 1000).toISOString())
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0),
    c.env.DB.prepare(`SELECT id, quando, acao, ip FROM auditoria ORDER BY id DESC LIMIT 6`).all(),
  ]);
  return c.json({ entradas, erros, bloqueios, sessoes, recentes: recentes.results });
});

// Filtros da auditoria: ação, período (dias de Recife) e profissional.
function filtroAuditoria(c: Context<AppEnv>) {
  const partes: string[] = [];
  const params: unknown[] = [];
  const acao = c.req.query("acao");
  if (acao) {
    partes.push("acao = ?");
    params.push(acao);
  }
  const dia = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const de = dia(c.req.query("de"));
  const ate = dia(c.req.query("ate"));
  if (de) {
    partes.push("substr(datetime(quando, '-3 hours'), 1, 10) >= ?");
    params.push(de);
  }
  if (ate) {
    partes.push("substr(datetime(quando, '-3 hours'), 1, 10) <= ?");
    params.push(ate);
  }
  const prof = c.req.query("profissional");
  if (prof) {
    partes.push("profissional_id = ?");
    params.push(prof);
  }
  return { filtro: partes.length ? `WHERE ${partes.join(" AND ")}` : "", params };
}

app.get("/auditoria.csv", async (c) => {
  const { filtro, params } = filtroAuditoria(c);
  const linhas = await c.env.DB.prepare(
    `SELECT a.quando, a.email, a.acao, a.profissional_id, p.nome, a.motivo, a.antes, a.depois, a.ip
     FROM auditoria a LEFT JOIN profissionais p ON p.id = a.profissional_id ${filtro.replace(/\b(acao|quando|profissional_id)\b/g, "a.$1")}
     ORDER BY a.id DESC LIMIT 20000`,
  )
    .bind(...params)
    .all<Record<string, string | null>>();
  const quando = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", dateStyle: "short", timeStyle: "medium" }) : "";
  return arquivoCsv(
    c,
    `velora-auditoria-${hojeRecife()}.csv`,
    csv(
      ["Quando", "Quem", "Ação", "Profissional", "ID da profissional", "Motivo", "Antes", "Depois", "IP"],
      linhas.results.map((l) => [quando(l.quando), l.email, l.acao, l.nome, l.profissional_id, l.motivo, l.antes, l.depois, l.ip]),
    ),
  );
});

app.get("/auditoria", async (c) => {
  const porPagina = 50;
  const pagina = Math.max(1, Number(c.req.query("pagina")) || 1);
  const { filtro, params } = filtroAuditoria(c);
  const [itens, total] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, quando, email, acao, profissional_id, antes, depois, motivo, ip, aparelho
       FROM auditoria ${filtro} ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
      .bind(...params, porPagina, (pagina - 1) * porPagina)
      .all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM auditoria ${filtro}`)
      .bind(...params)
      .first<{ n: number }>(),
  ]);
  return c.json({ itens: itens.results, total: total?.n ?? 0, pagina, porPagina });
});

app.route("/profissionais", profissionais);
app.route("/conta", conta);
app.route("/", gestao);
app.route("/", cobrancas);

app.notFound((c) => erro(c, 404, "Rota não encontrada."));
app.onError((e, c) => {
  console.error(e);
  // Banco sem as tabelas mais novas: acontece quando o código foi atualizado e as migrações não rodaram.
  if (/no such (table|column)/i.test(String(e?.message ?? e))) {
    const comando = c.env.AMBIENTE === "local" ? "npm run db:migrar" : "npm run db:migrar:producao";
    return c.json({ erro: `O banco está desatualizado. Rode "${comando}" no Terminal e recarregue a página.` }, 500);
  }
  return c.json({ erro: "Erro interno. Tente de novo." }, 500);
});

export default {
  fetch: app.fetch,
  // Cron Trigger diário (wrangler.jsonc): 11:00 UTC = 08:00 em Recife.
  async scheduled(_evento: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(rodarAutomacoes(env, hojeRecife(), "cron"));
  },
} satisfies ExportedHandler<Env>;
