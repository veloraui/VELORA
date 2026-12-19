import { useState, type FormEvent } from "react";
import { api } from "../api";
import { Botao, BotaoLink, Campo, Cartao, Erro } from "../ui";

export function Login({ aoEntrar }: { aoEntrar: () => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [usarRecuperacao, setUsarRecuperacao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const r = await api<{ ok: true; codigosRecuperacaoRestantes?: number }>("/entrar", {
        corpo: usarRecuperacao ? { email, senha, codigoRecuperacao: codigo } : { email, senha, codigo },
      });
      if (r.codigosRecuperacaoRestantes !== undefined) {
        sessionStorage.setItem("aviso", `Você usou um código de recuperação. Restam ${r.codigosRecuperacaoRestantes}.`);
      }
      aoEntrar();
    } catch (e) {
      setErro((e as Error).message);
      setCodigo("");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Cartao titulo="Entrar">
      <form onSubmit={entrar}>
        <Erro mensagem={erro} />
        <Campo rotulo="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Campo rotulo="Senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        {usarRecuperacao ? (
          <Campo rotulo="Código de recuperação" autoComplete="off" placeholder="XXXXX-XXXXX" required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        ) : (
          <Campo rotulo="Código do app autenticador" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" placeholder="123456" required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        )}
        <Botao disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</Botao>
      </form>
      <div className="text-center mt-4">
        <BotaoLink
          onClick={() => {
            setUsarRecuperacao(!usarRecuperacao);
            setCodigo("");
          }}
        >
          {usarRecuperacao ? "Usar o código do app autenticador" : "Perdi o celular: usar código de recuperação"}
        </BotaoLink>
      </div>
    </Cartao>
  );
}
