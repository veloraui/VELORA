import type { Env, Profissional } from "../env";
import { urlApp } from "../env";
import { registrarSistema } from "../../../admin/worker/lib/auditoria";
import { lerConfig } from "../../../admin/worker/lib/config";
import { gerarHashSenha, hashCpf } from "../../../admin/worker/lib/cripto";
import { enviarEmail } from "../../../admin/worker/lib/email";
import { modelos } from "../../../admin/worker/lib/modelos-email";
import {
  cpfValido,
  datasIniciais,
  emailValido,
  hojeRecife,
  problemaNoSlug,
  slugDe,
  somenteDigitos,
  whatsappValido,
} from "../../../admin/worker/lib/regras";

// Cadastro feito pela própria profissional no app (com e-mail e senha, ou com o Google).

/** Senha do app: pelo menos 8 caracteres, com letra e número. */
export function problemaNaSenha(senha: string): string | null {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (senha.length > 200) return "A senha pode ter no máximo 200 caracteres.";
  if (!/[a-zA-Z\u00C0-\u017F]/.test(senha) || !/\d/.test(senha)) return "Misture letras e números na senha.";
  return null;
}

/**
 * "Hoje" em Recife. No computador, se o simulador de dias do admin já avançou o calendário,
 * o app usa o mesmo dia simulado, para as datas baterem com as do admin.
 */
export async function hoje(env: Env): Promise<string> {
  const real = hojeRecife();
  if (env.AMBIENTE !== "local") return real;
  const r = await env.DB.prepare(`SELECT MAX(dia) AS dia FROM execucoes_automacoes WHERE origem = 'simulador'`).first<{ dia: string | null }>();
  return r?.dia && r.dia > real ? r.dia : real;
}

/** Hora para gravar: a de agora, ou o meio da tarde do dia simulado. */
export const agoraDe = (dia: string) => (dia === hojeRecife() ? new Date().toISOString() : `${dia}T15:00:00.000Z`);

/** Endereço livre a partir do nome (ela poderá trocar depois, em Minha página). */
export async function slugLivre(env: Env, nome: string): Promise<string> {
  let base = slugDe(nome);
  if (base.length < 3) base = `${base}-studio`.replace(/^-/, "");
  if (problemaNoSlug(base)) base = `${base}-studio`.slice(0, 40);
  const ocupado = async (s: string) => !!(await env.DB.prepare(`SELECT 1 FROM profissionais WHERE slug = ?`).bind(s).first());
  let slug = base;
  for (let n = 2; await ocupado(slug); n++) slug = `${base.slice(0, 36)}-${n}`;
  return slug;
}

export type DadosCadastro = {
  nome: string;
  email: string;
  cpf: string;
  telefone: string;
  senha?: string | null;
  googleSub?: string | null;
  aceitouTermos: boolean;
  semTeste: boolean;
};

export type Resultado =
  | { ok: true; id: string }
  | { ok: false; status: 400 | 409; erro: string; codigo?: string };

const falha = (status: 400 | 409, erro: string, codigo?: string): Resultado => ({ ok: false, status, erro, codigo });

export async function cadastrar(env: Env, d: DadosCadastro): Promise<Resultado> {
  const nome = d.nome.trim().replace(/\s+/g, " ").slice(0, 120);
  const email = d.email.trim().toLowerCase().slice(0, 200);
  const cpf = somenteDigitos(d.cpf);
  const telefone = somenteDigitos(d.telefone);
  if (nome.length < 2) return falha(400, "Informe seu nome.");
  if (!emailValido(email)) return falha(400, "Informe um e-mail válido.");
  if (!whatsappValido(telefone)) return falha(400, "Informe seu WhatsApp com DDD, por exemplo (81) 99999-9999.");
  if (!cpfValido(cpf)) return falha(400, "CPF inválido. Confira os números.");
  if (d.senha != null) {
    const problema = problemaNaSenha(d.senha);
    if (problema) return falha(400, problema);
  }
  if (!d.aceitouTermos) return falha(400, "Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.");

  const existente = await env.DB.prepare(`SELECT email, cpf FROM profissionais WHERE email = ? OR cpf = ?`).bind(email, cpf).first<{ email: string; cpf: string }>();
  if (existente?.email === email) return falha(409, "Já existe uma conta com esse e-mail. Entre ou use Esqueci a senha.", "email_em_uso");
  if (existente) return falha(409, "Já existe uma conta com esse CPF. Entre com o e-mail dela ou use Esqueci a senha.", "cpf_em_uso");

  const cpfHash = await hashCpf(cpf, env.CHAVE_CRIPTO);
  const jaTeveTeste = !!(await env.DB.prepare(`SELECT 1 FROM cpfs_com_teste WHERE cpf_hash = ?`).bind(cpfHash).first());
  if (jaTeveTeste && !d.semTeste) {
    return falha(409, "Esse CPF já usou o teste grátis do Vélora. Você pode criar a conta pagando a primeira mensalidade agora.", "cpf_ja_usou_teste");
  }

  const dia = await hoje(env);
  const agora = agoraDe(dia);
  const cfg = await lerConfig(env);
  const comTeste = !jaTeveTeste && !d.semTeste;
  const datas = datasIniciais(dia, comTeste, cfg.dias_teste);
  const id = crypto.randomUUID();
  const slug = await slugLivre(env, nome);
  const senhaHash = d.senha != null ? await gerarHashSenha(d.senha) : null;

  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO profissionais
           (id, nome, email, cpf, telefone, slug, status, origem, fim_do_teste, dia_ancora, proximo_vencimento,
            senha_hash, google_sub, termos_aceitos_em, criada_em, atualizada_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'site', ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, nome, email, cpf, telefone, slug, datas.status, datas.fimDoTeste, datas.diaAncora, datas.proximoVencimento, senhaHash, d.googleSub ?? null, agora, agora, agora),
      env.DB.prepare(
        `INSERT INTO historico_status (profissional_id, de, para, quando, origem, motivo) VALUES (?, NULL, ?, ?, 'profissional', ?)`,
      ).bind(id, datas.status, agora, comTeste ? "Cadastrou-se pelo app" : "Cadastrou-se pelo app, sem teste grátis (CPF já usou)"),
      ...(comTeste ? [env.DB.prepare(`INSERT OR IGNORE INTO cpfs_com_teste (cpf_hash, primeiro_teste_em) VALUES (?, ?)`).bind(cpfHash, agora)] : []),
    ]);
  } catch (e) {
    // Duas abas cadastrando ao mesmo tempo: o banco recusa o repetido.
    if (String(e).includes("UNIQUE")) return falha(409, "Já existe uma conta com esses dados. Tente entrar.");
    throw e;
  }

  await registrarSistema(
    env,
    "profissional_cadastrada",
    {
      email,
      profissionalId: id,
      depois: { nome, email, slug, status: datas.status, fim_do_teste: datas.fimDoTeste, origem: "site", google: !!d.googleSub },
      motivo: "Cadastro pelo app",
    },
    "app",
  );
  const m = modelos.boasVindas({ nome }, comTeste ? datas.fimDoTeste : null, urlApp(env));
  await enviarEmail(env, { chave: `boas_vindas:${id}`, profissionalId: id, para: email, assunto: m.assunto, html: m.html }, agora);
  return { ok: true, id };
}

/** Dados da conta que vão para as telas (sem senha, CPF completo nem IDs do Google). */
export function publico(p: Profissional) {
  return {
    id: p.id,
    nome: p.nome,
    email: p.email,
    cpf: `***.${p.cpf.slice(3, 6)}.${p.cpf.slice(6, 9)}-**`,
    telefone: p.telefone,
    slug: p.slug,
    status: p.status,
    temSenha: !!p.senha_hash,
    temGoogle: !!p.google_sub,
  };
}
