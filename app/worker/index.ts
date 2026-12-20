import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { modoGoogle, modoPagamentos, type AppEnv, type Env, type Profissional } from "./env";
import { urlApp } from "./env";
import { cifrar, conferirSenha, decifrar, gerarHashSenha, sha256Hex } from "../../admin/worker/lib/cripto";
import { registrarSistema } from "../../admin/worker/lib/auditoria";
import { lerConfig } from "../../admin/worker/lib/config";
import { enviarRedefinicao } from "../../admin/worker/lib/redefinicao";
import { emailValido, somenteDigitos, whatsappValido } from "../../admin/worker/lib/regras";
import { cadastrar, hoje, problemaNaSenha, publico } from "./lib/conta";
import { concluir, contaSimulada, inicio, type ContaGoogle } from "./lib/google";
import { criarSessao, criarSessaoVerComo, encerrarOutrasSessoes, encerrarSessao, lerSessao } from "./lib/sessao";
import assinatura from "./rotas/assinatura";
import agenda from "./rotas/agenda";
import pagina from "./rotas/pagina";
import pesquisas from "./rotas/pesquisas";
import paginaPublica from "./rotas/publico";

// Após 5 senhas erradas seguidas, o login da conta fica bloqueado por 15 minutos.
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;

const app = new Hono<AppEnv>().basePath("/api");

const erro = (c: Context<AppEnv>, status: 400 | 401 | 403 | 404 | 409 | 429, mensagem: string, codigo?: string) =>
  c.json({ erro: mensagem, codigo }, status);
const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
async function corpo(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// 1. IP e aparelho de cada requisição. Respostas da API nunca ficam em cache.
app.use("*", async (c, next) => {
  c.set("ip", c.req.header("CF-Connecting-IP") ?? "local");
  c.set("aparelho", (c.req.header("User-Agent") ?? "").slice(0, 300));
  await next();
  c.header("Cache-Control", "no-store");
});

// 2. Proteção contra CSRF: o que grava só é aceito se vier do próprio app.
app.use("*", async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD") return next();
  const origem = c.req.header("Origin");
  const permitidas = [new URL(c.req.url).origin];
  if (c.env.AMBIENTE === "local") permitidas.push("http://localhost:5174");
  if (!origem || !permitidas.includes(origem)) return erro(c, 403, "Origem não permitida.");
  return next();
});

// ---------- Rotas públicas ----------

app.get("/estado", async (c) => {
  const [s, cfg] = await Promise.all([lerSessao(c), lerConfig(c.env)]);
  return c.json({
    ambiente: c.env.AMBIENTE === "local" ? "local" : "producao",
    google: modoGoogle(c.env),
    logado: !!s,
    diasTeste: cfg.dias_teste,
    precoCentavos: cfg.preco_centavos,
  });
});

app.post("/cadastro", async (c) => {
  const b = await corpo(c);
  const r = await cadastrar(c.env, {
    nome: texto(b.nome, 120),
    email: texto(b.email, 200),
    cpf: texto(b.cpf, 20),
    telefone: texto(b.telefone, 30),
    senha: typeof b.senha === "string" ? b.senha.slice(0, 201) : "",
    aceitouTermos: b.aceitouTermos === true,
    semTeste: b.semTeste === true,
  });
  if (!r.ok) return erro(c, r.status, r.erro, r.codigo);
  await criarSessao(c, r.id);
  return c.json({ ok: true }, 201);
});

// Conta sem senha para comparar quando o e-mail não existe, para a resposta demorar o mesmo tanto.
let hashFalso: Promise<string> | null = null;

app.post("/entrar", async (c) => {
  const b = await corpo(c);
  const email = texto(b.email, 200).toLowerCase();
  const senha = typeof b.senha === "string" ? b.senha.slice(0, 201) : "";
  const prof = await c.env.DB.prepare(`SELECT * FROM profissionais WHERE email = ? AND excluida_em IS NULL`).bind(email).first<Profissional>();

  if (prof?.login_bloqueado_ate && Date.parse(prof.login_bloqueado_ate) > Date.now()) {
    const hora = new Date(prof.login_bloqueado_ate).toLocaleTimeString("pt-BR", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit" });
    return erro(c, 429, `Muitas tentativas erradas. Tente de novo depois das ${hora}, ou use Esqueci a senha.`);
  }
  if (prof && !prof.senha_hash) {
    return erro(c, 400, prof.google_sub ? "Essa conta entra com o Google. Use o botão Entrar com Google." : "Essa conta ainda não tem senha. Use Esqueci a senha para criar uma.", "sem_senha");
  }
  hashFalso ??= gerarHashSenha("senha-que-nao-existe-1");
  const certa = await conferirSenha(senha, prof?.senha_hash ?? (await hashFalso));
  if (!prof || !certa) {
    if (prof) {
      const falhas = prof.falhas_login + 1;
      const bloquear = falhas >= MAX_FALHAS;
      await c.env.DB.prepare(`UPDATE profissionais SET falhas_login = ?, login_bloqueado_ate = ? WHERE id = ?`)
        .bind(bloquear ? 0 : falhas, bloquear ? new Date(Date.now() + BLOQUEIO_MS).toISOString() : null, prof.id)
        .run();
      if (bloquear) return erro(c, 429, "Muitas tentativas erradas. O login desta conta ficou bloqueado por 15 minutos.");
    }
    return erro(c, 401, "E-mail ou senha incorretos.");
  }
  await criarSessao(c, prof.id);
  return c.json({ ok: true });
});

app.post("/sair", async (c) => {
  const s = await lerSessao(c);
  if (s?.somenteLeitura) {
    await registrarSistema(c.env, "ver_como_encerrado", { email: s.adminEmail, profissionalId: s.prof.id, motivo: "Saiu pelo botão da faixa" }, "app");
  }
  await encerrarSessao(c);
  return c.json({ ok: true });
});

// "Ver como a profissional": o admin manda um código de uso único (60 s) e o app abre uma sessão
// somente leitura de 15 minutos. A trava de gravação fica no middleware de sessão, mais abaixo.
app.get("/ver-como", async (c) => {
  const codigo = c.req.query("codigo") ?? "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(codigo)) return c.redirect("/#/entrar/ver-como-invalido");
  const hash = await sha256Hex(codigo);
  const agora = new Date().toISOString();
  const r = await c.env.DB.prepare(
    `UPDATE codigos_ver_como SET usado_em = ? WHERE codigo_hash = ? AND usado_em IS NULL AND expira_em >= ? RETURNING profissional_id, admin_email`,
  )
    .bind(agora, hash, agora)
    .first<{ profissional_id: string; admin_email: string }>();
  if (!r) return c.redirect("/#/entrar/ver-como-invalido");
  const prof = await c.env.DB.prepare(`SELECT id FROM profissionais WHERE id = ? AND excluida_em IS NULL`).bind(r.profissional_id).first();
  if (!prof) return c.redirect("/#/entrar/ver-como-invalido");
  await criarSessaoVerComo(c, r.profissional_id, r.admin_email);
  return c.redirect("/#/inicio");
});

// ---------- Esqueci a senha ----------

app.post("/senha/esqueci", async (c) => {
  const email = texto((await corpo(c)).email, 200).toLowerCase();
  if (!emailValido(email)) return erro(c, 400, "Informe um e-mail válido.");
  const prof = await c.env.DB.prepare(`SELECT * FROM profissionais WHERE email = ? AND excluida_em IS NULL`).bind(email).first<Profissional>();
  // A resposta é sempre a mesma, para ninguém descobrir quais e-mails têm conta.
  let link: string | null = null;
  if (prof) link = (await enviarRedefinicao(c.env, prof, "app", urlApp(c.env))).link;
  return c.json({ ok: true, link: c.env.AMBIENTE === "local" ? link : null });
});

type Redefinicao = { profissional_id: string; expira_em: string; usada_em: string | null };

async function lerRedefinicao(c: Context<AppEnv>, token: string): Promise<{ r: Redefinicao; hash: string; prof: Profissional } | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const hash = await sha256Hex(token);
  const r = await c.env.DB.prepare(`SELECT profissional_id, expira_em, usada_em FROM redefinicoes_senha WHERE token_hash = ?`).bind(hash).first<Redefinicao>();
  if (!r || r.usada_em || Date.parse(r.expira_em) < Date.now()) return null;
  const prof = await c.env.DB.prepare(`SELECT * FROM profissionais WHERE id = ? AND excluida_em IS NULL`).bind(r.profissional_id).first<Profissional>();
  return prof ? { r, hash, prof } : null;
}

app.get("/senha/redefinir/:token", async (c) => {
  const l = await lerRedefinicao(c, c.req.param("token"));
  if (!l) return erro(c, 404, "Este link não vale mais: já foi usado ou passou do prazo. Peça outro em Esqueci a senha.");
  return c.json({ nome: l.prof.nome.split(" ")[0], email: l.prof.email, criar: !l.prof.senha_hash });
});

app.post("/senha/redefinir", async (c) => {
  const b = await corpo(c);
  const l = await lerRedefinicao(c, texto(b.token, 200));
  if (!l) return erro(c, 404, "Este link não vale mais: já foi usado ou passou do prazo. Peça outro em Esqueci a senha.");
  const senha = typeof b.senha === "string" ? b.senha.slice(0, 201) : "";
  const problema = problemaNaSenha(senha);
  if (problema) return erro(c, 400, problema);
  const agora = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE profissionais SET senha_hash = ?, falhas_login = 0, login_bloqueado_ate = NULL, atualizada_em = ? WHERE id = ?`).bind(
      await gerarHashSenha(senha),
      agora,
      l.prof.id,
    ),
    // Este link e os outros que ainda estavam abertos deixam de valer. As sessões abertas caem.
    c.env.DB.prepare(`UPDATE redefinicoes_senha SET usada_em = ? WHERE profissional_id = ? AND usada_em IS NULL`).bind(agora, l.prof.id),
    c.env.DB.prepare(`DELETE FROM sessoes_profissional WHERE profissional_id = ?`).bind(l.prof.id),
  ]);
  await registrarSistema(c.env, "senha_redefinida", { email: l.prof.email, profissionalId: l.prof.id, motivo: l.prof.senha_hash ? "Pelo link do e-mail" : "Criou a senha pelo link do e-mail" }, "app");
  await criarSessao(c, l.prof.id);
  return c.json({ ok: true });
});

// ---------- Entrar com Google ----------

const COOKIE_ESTADO = "velora_google_estado";
const COOKIE_NOVO = "velora_google_novo";
const cookieCurto = (c: Context<AppEnv>, nome: string, valor: string, minutos: number) =>
  setCookie(c, nome, valor, { httpOnly: true, secure: c.env.AMBIENTE !== "local", sameSite: "Lax", path: "/api/google", maxAge: minutos * 60 });

/**
 * Depois que o Google confirmou quem ela é: entra se a conta já existe (pelo Google ou pelo mesmo e-mail),
 * ou guarda os dados num cookie cifrado e manda completar o cadastro (CPF e WhatsApp).
 */
async function tratarContaGoogle(c: Context<AppEnv>, g: ContaGoogle): Promise<string> {
  const porSub = await c.env.DB.prepare(`SELECT * FROM profissionais WHERE google_sub = ?`).bind(g.sub).first<Profissional>();
  const prof = porSub ?? (await c.env.DB.prepare(`SELECT * FROM profissionais WHERE email = ?`).bind(g.email).first<Profissional>());
  if (prof?.excluida_em) return "/#/entrar/conta-excluida";
  if (prof) {
    // O Google já confirmou o e-mail: liga a conta Google à conta que ela já tinha.
    if (!prof.google_sub) await c.env.DB.prepare(`UPDATE profissionais SET google_sub = ? WHERE id = ?`).bind(g.sub, prof.id).run();
    await criarSessao(c, prof.id);
    return "/#/inicio";
  }
  const pacote = await cifrar(JSON.stringify({ ...g, exp: Date.now() + 30 * 60 * 1000 }), c.env.CHAVE_CRIPTO);
  cookieCurto(c, COOKIE_NOVO, pacote, 30);
  return "/#/completar-cadastro";
}

app.get("/google/entrar", async (c) => {
  const modo = modoGoogle(c.env);
  if (modo === "desligado") return c.redirect("/#/entrar/google-desligado");
  if (modo === "simulado") return c.redirect("/#/google-simulado");
  const { url, estado, verificador } = await inicio(c.env);
  cookieCurto(c, COOKIE_ESTADO, `${estado}.${verificador}`, 10);
  return c.redirect(url);
});

app.get("/google/retorno", async (c) => {
  const [estado, verificador] = (getCookie(c, COOKIE_ESTADO) ?? "").split(".");
  deleteCookie(c, COOKIE_ESTADO, { path: "/api/google", secure: c.env.AMBIENTE !== "local" });
  const codigo = c.req.query("code");
  if (c.req.query("error") === "access_denied") return c.redirect("/#/entrar");
  if (!estado || !verificador || !codigo || c.req.query("state") !== estado || modoGoogle(c.env) !== "google") {
    return c.redirect("/#/entrar/erro-google");
  }
  const g = await concluir(c.env, codigo, verificador);
  if (!g) return c.redirect("/#/entrar/erro-google");
  return c.redirect(await tratarContaGoogle(c, g));
});

// Só no computador, sem credenciais do Google: a tela "Google de mentira" manda o e-mail e o nome.
app.post("/google/simulado", async (c) => {
  if (modoGoogle(c.env) !== "simulado") return erro(c, 404, "Indisponível.");
  const b = await corpo(c);
  const email = texto(b.email, 200).toLowerCase();
  const nome = texto(b.nome, 120);
  if (!emailValido(email)) return erro(c, 400, "Informe um e-mail válido.");
  if (nome.length < 2) return erro(c, 400, "Informe o nome.");
  return c.json({ destino: await tratarContaGoogle(c, await contaSimulada(email, nome)) });
});

async function lerNovoGoogle(c: Context<AppEnv>): Promise<ContaGoogle | null> {
  const pacote = getCookie(c, COOKIE_NOVO);
  if (!pacote) return null;
  try {
    const d = JSON.parse(await decifrar(pacote, c.env.CHAVE_CRIPTO)) as ContaGoogle & { exp: number };
    return d.exp > Date.now() ? { sub: d.sub, email: d.email, nome: d.nome } : null;
  } catch {
    return null;
  }
}

app.get("/google/novo", async (c) => {
  const g = await lerNovoGoogle(c);
  if (!g) return erro(c, 404, "O tempo para completar o cadastro acabou. Entre com o Google de novo.");
  return c.json({ email: g.email, nome: g.nome });
});

app.post("/google/completar", async (c) => {
  const g = await lerNovoGoogle(c);
  if (!g) return erro(c, 404, "O tempo para completar o cadastro acabou. Entre com o Google de novo.");
  const b = await corpo(c);
  const r = await cadastrar(c.env, {
    nome: texto(b.nome, 120) || g.nome,
    email: g.email,
    cpf: texto(b.cpf, 20),
    telefone: texto(b.telefone, 30),
    senha: null,
    googleSub: g.sub,
    aceitouTermos: b.aceitouTermos === true,
    semTeste: b.semTeste === true,
  });
  if (!r.ok) return erro(c, r.status, r.erro, r.codigo);
  deleteCookie(c, COOKIE_NOVO, { path: "/api/google", secure: c.env.AMBIENTE !== "local" });
  await criarSessao(c, r.id);
  return c.json({ ok: true }, 201);
});

// Página pública da profissional e login da cliente final (sem a sessão da profissional).
app.route("/", paginaPublica);

// ---------- Daqui para baixo, só com sessão ----------

app.use("*", async (c, next) => {
  const s = await lerSessao(c);
  if (!s) return erro(c, 401, "Sua sessão acabou. Entre de novo.");
  c.set("prof", s.prof);
  c.set("somenteLeitura", s.somenteLeitura);
  c.set("verComoAte", s.somenteLeitura ? s.expiraEm : null);
  // "Ver como a profissional" (admin): a trava de somente leitura fica aqui, no servidor.
  if (s.somenteLeitura && c.req.method !== "GET" && c.req.path !== "/api/sair") {
    return erro(c, 403, "Modo somente leitura: nada pode ser alterado.");
  }
  return next();
});

app.get("/eu", async (c) => {
  const p = c.get("prof");
  return c.json({ ...publico(p), somenteLeitura: c.get("somenteLeitura"), verComoAte: c.get("verComoAte"), hoje: await hoje(c.env), pagamentos: modoPagamentos(c.env) });
});

app.post("/eu/dados", async (c) => {
  const p = c.get("prof");
  const b = await corpo(c);
  const nome = texto(b.nome, 120).replace(/\s+/g, " ");
  const telefone = somenteDigitos(texto(b.telefone, 30));
  if (nome.length < 2) return erro(c, 400, "Informe seu nome.");
  if (!whatsappValido(telefone)) return erro(c, 400, "Informe seu WhatsApp com DDD, por exemplo (81) 99999-9999.");
  if (nome === p.nome && telefone === p.telefone) return c.json({ ok: true });
  await c.env.DB.prepare(`UPDATE profissionais SET nome = ?, telefone = ?, atualizada_em = ? WHERE id = ?`)
    .bind(nome, telefone, new Date().toISOString(), p.id)
    .run();
  await registrarSistema(
    c.env,
    "profissional_editada",
    { email: p.email, profissionalId: p.id, antes: { nome: p.nome, telefone: p.telefone }, depois: { nome, telefone }, motivo: "Pela profissional no app" },
    "app",
  );
  return c.json({ ok: true });
});

app.post("/eu/senha", async (c) => {
  const p = c.get("prof");
  const b = await corpo(c);
  const nova = typeof b.nova === "string" ? b.nova.slice(0, 201) : "";
  if (p.senha_hash && !(await conferirSenha(typeof b.atual === "string" ? b.atual.slice(0, 201) : "", p.senha_hash))) {
    return erro(c, 400, "A senha atual não confere.");
  }
  const problema = problemaNaSenha(nova);
  if (problema) return erro(c, 400, problema);
  await c.env.DB.prepare(`UPDATE profissionais SET senha_hash = ?, atualizada_em = ? WHERE id = ?`).bind(await gerarHashSenha(nova), new Date().toISOString(), p.id).run();
  await encerrarOutrasSessoes(c, p.id);
  await registrarSistema(c.env, "senha_redefinida", { email: p.email, profissionalId: p.id, motivo: p.senha_hash ? "Trocou a senha no app" : "Criou a senha no app" }, "app");
  return c.json({ ok: true });
});

app.route("/assinatura", assinatura);
app.route("/", agenda);
app.route("/", pagina);
app.route("/", pesquisas);

app.onError((e, c) => {
  console.error(e);
  const msg = String(e);
  if (c.env.AMBIENTE === "local" && /no such (table|column)/.test(msg)) {
    return c.json({ erro: "O banco local está desatualizado. Pare o app (Ctrl + C) e rode: npm run db:migrar" }, 500);
  }
  return c.json({ erro: "Erro interno. Tente de novo." }, 500);
});

export default { fetch: app.fetch } satisfies ExportedHandler<Env>;
