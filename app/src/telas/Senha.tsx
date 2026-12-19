import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { ir } from "../rota";
import { Aviso, Botao, Campo, Cartao, Erro } from "../ui";

export function Esqueci() {
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<{ link: string | null } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      setEnviado(await api<{ link: string | null }>("/senha/esqueci", { corpo: { email } }));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Cartao titulo="Esqueci a senha" subtitulo="Também serve para criar a senha de uma conta feita pelo Vélora ou com o Google.">
      {enviado ? (
        <div className="space-y-4">
          <Aviso tom="verde">
            Se existir uma conta com <strong>{email}</strong>, enviamos um link para escolher a senha. Ele vale por 1 hora. Olhe também a
            caixa de spam.
          </Aviso>
          {enviado.link && (
            <Aviso>
              Teste local (o e-mail não sai do computador):{" "}
              <a href={enviado.link} className="font-semibold underline underline-offset-4">
                abrir o link
              </a>
            </Aviso>
          )}
        </div>
      ) : (
        <form onSubmit={enviar}>
          <Erro mensagem={erro} />
          <Campo rotulo="E-mail da conta" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Botao disabled={enviando}>{enviando ? "Enviando…" : "Enviar link"}</Botao>
        </form>
      )}
      <p className="text-center mt-5 text-sm">
        <a href="#/entrar" className="font-medium text-dourado-escuro hover:underline underline-offset-4">
          Voltar para Entrar
        </a>
      </p>
    </Cartao>
  );
}

export function Redefinir({ token, aoEntrar }: { token: string; aoEntrar: () => void }) {
  const [info, setInfo] = useState<{ nome: string; email: string; criar: boolean } | null>(null);
  const [invalido, setInvalido] = useState<string | null>(null);
  const [senha, setSenha] = useState("");
  const [repetir, setRepetir] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api<{ nome: string; email: string; criar: boolean }>(`/senha/redefinir/${encodeURIComponent(token)}`)
      .then(setInfo)
      .catch((e) => setInvalido((e as Error).message));
  }, [token]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (senha !== repetir) return setErro("As duas senhas não são iguais.");
    setErro(null);
    setEnviando(true);
    try {
      await api("/senha/redefinir", { corpo: { token, senha } });
      ir("inicio");
      aoEntrar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (invalido)
    return (
      <Cartao titulo="Link expirado">
        <Erro mensagem={invalido} />
        <a href="#/esqueci" className="block text-center font-semibold text-dourado-escuro hover:underline underline-offset-4">
          Pedir outro link
        </a>
      </Cartao>
    );
  if (!info) return <p className="p-8 text-center text-marinho/60">Carregando…</p>;

  return (
    <Cartao titulo={info.criar ? "Crie sua senha" : "Nova senha"} subtitulo={`Oi, ${info.nome}! Conta ${info.email}`}>
      <form onSubmit={salvar}>
        <Erro mensagem={erro} />
        <input type="email" autoComplete="username" value={info.email} readOnly hidden />
        <Campo
          rotulo="Senha (8 ou mais, com letras e números)"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          autoFocus
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
        <Campo rotulo="Repita a senha" type="password" autoComplete="new-password" required value={repetir} onChange={(e) => setRepetir(e.target.value)} />
        <Botao disabled={enviando}>{enviando ? "Salvando…" : "Salvar e entrar"}</Botao>
      </form>
    </Cartao>
  );
}
