import { useState, type FormEvent } from "react";
import { api } from "../api";
import { Aviso, Botao, Campo, Cartao, Erro } from "../ui";

// Só no computador, sem as credenciais do Google: faz de conta que o Google confirmou esta conta.
export function GoogleSimulado({ aoEntrar }: { aoEntrar: () => void }) {
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const r = await api<{ destino: string }>("/google/simulado", { corpo: { email, nome } });
      window.location.hash = r.destino.replace(/^\/#/, "#");
      aoEntrar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Cartao titulo="Google de teste" subtitulo="No computador, sem as chaves do Google, esta tela faz o papel da conta Google.">
      <div className="mb-4">
        <Aviso>Digite qualquer e-mail e nome. Em produção, aqui aparece a tela de escolher conta do Google.</Aviso>
      </div>
      <form onSubmit={enviar}>
        <Erro mensagem={erro} />
        <Campo rotulo="E-mail da conta Google" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Campo rotulo="Nome na conta Google" required value={nome} onChange={(e) => setNome(e.target.value)} />
        <Botao disabled={enviando}>{enviando ? "Entrando…" : "Continuar"}</Botao>
      </form>
      <p className="text-center mt-5 text-sm">
        <a href="#/entrar" className="font-medium text-dourado-escuro hover:underline underline-offset-4">
          Voltar
        </a>
      </p>
    </Cartao>
  );
}
