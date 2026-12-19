import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { registrar } from "../lib/auditoria";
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
} from "../lib/cripto";
import { encerrarOutrasSessoes } from "../lib/sessao";

// Conta do admin (tela Configurações): trocar senha, refazer o 2FA e gerar novos códigos de recuperação.
// Tudo exige sessão e a senha atual.

type Conta = { email: string; senha_hash: string; totp_segredo_cifrado: string; totp_ultimo_passo: number; totp_novo_cifrado: string | null };

const rotas = new Hono<AppEnv>();
const erro = (c: Context<AppEnv>, status: 400 | 401 | 409, mensagem: string) => c.json({ erro: mensagem }, status);
const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");

async function corpo(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  try {
    return ((await c.req.json()) as Record<string, unknown>) ?? {};
  } catch {
    return {};
  }
}

const lerConta = (c: Context<AppEnv>) =>
  c.env.DB.prepare(`SELECT email, senha_hash, totp_segredo_cifrado, totp_ultimo_passo, totp_novo_cifrado FROM conta_admin WHERE id = 1`).first<Conta>();

/** Confere a senha atual. Devolve a conta, ou null se a senha estiver errada. */
async function comSenha(c: Context<AppEnv>, senha: unknown): Promise<Conta | null> {
  const conta = await lerConta(c);
  if (!conta || !(await conferirSenha(texto(senha, 201), conta.senha_hash))) return null;
  return conta;
}

async function novosCodigos(c: Context<AppEnv>): Promise<string[]> {
  const codigos = gerarCodigosRecuperacao(10);
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM codigos_recuperacao`),
    ...(await Promise.all(
      codigos.map(async (cod) =>
        c.env.DB.prepare(`INSERT INTO codigos_recuperacao (hash) VALUES (?)`).bind(await sha256Hex(normalizarCodigoRecuperacao(cod))),
      ),
    )),
  ]);
  return codigos;
}

rotas.post("/senha", async (c) => {
  const b = await corpo(c);
  const conta = await comSenha(c, b.senhaAtual);
  if (!conta) return erro(c, 401, "A senha atual está errada.");
  const nova = texto(b.novaSenha, 201);
  const problema = problemaNaSenha(nova);
  if (problema) return erro(c, 400, problema);
  if (await conferirSenha(nova, conta.senha_hash)) return erro(c, 400, "A senha nova precisa ser diferente da atual.");
  await c.env.DB.prepare(`UPDATE conta_admin SET senha_hash = ?, atualizada_em = ? WHERE id = 1`)
    .bind(await gerarHashSenha(nova), new Date().toISOString())
    .run();
  await encerrarOutrasSessoes(c);
  await registrar(c, "senha_trocada", { motivo: "Outras sessões abertas foram encerradas" });
  return c.json({ ok: true });
});

// Refazer o 2FA, passo 1: gera um segredo novo. O antigo continua valendo até a confirmação.
rotas.post("/2fa/iniciar", async (c) => {
  const b = await corpo(c);
  const conta = await comSenha(c, b.senhaAtual);
  if (!conta) return erro(c, 401, "A senha atual está errada.");
  const segredo = novoSegredoTotp();
  await c.env.DB.prepare(`UPDATE conta_admin SET totp_novo_cifrado = ? WHERE id = 1`).bind(await cifrar(segredo, c.env.CHAVE_CRIPTO)).run();
  return c.json({ segredo, otpauth: linkOtpauth(segredo, conta.email) });
});

// Passo 2: confirma com um código do segredo novo, troca o 2FA e gera novos códigos de recuperação.
rotas.post("/2fa/confirmar", async (c) => {
  const conta = await lerConta(c);
  if (!conta?.totp_novo_cifrado) return erro(c, 409, "Comece de novo pelo botão Refazer 2FA.");
  const segredo = await decifrar(conta.totp_novo_cifrado, c.env.CHAVE_CRIPTO);
  const passo = await conferirTotp(segredo, texto((await corpo(c)).codigo, 20), 0);
  if (passo === null) return erro(c, 400, "Código incorreto. Confira se o relógio do celular está certo e tente de novo.");
  await c.env.DB.prepare(
    `UPDATE conta_admin SET totp_segredo_cifrado = totp_novo_cifrado, totp_novo_cifrado = NULL, totp_ultimo_passo = ?, atualizada_em = ? WHERE id = 1`,
  )
    .bind(passo, new Date().toISOString())
    .run();
  const codigos = await novosCodigos(c);
  await encerrarOutrasSessoes(c);
  await registrar(c, "dois_fatores_refeito", { motivo: "Novos códigos de recuperação gerados e outras sessões encerradas" });
  return c.json({ codigosRecuperacao: codigos });
});

rotas.post("/codigos", async (c) => {
  if (!(await comSenha(c, (await corpo(c)).senhaAtual))) return erro(c, 401, "A senha atual está errada.");
  const codigos = await novosCodigos(c);
  await registrar(c, "codigos_recuperacao_novos", { motivo: "Os códigos antigos deixaram de valer" });
  return c.json({ codigosRecuperacao: codigos });
});

export default rotas;
