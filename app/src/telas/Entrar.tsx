import { useState, type FormEvent } from "react";
import { api, ErroApi, type Estado } from "../api";
import { Aviso, Botao, BotaoGoogle, Campo, Cartao, Erro, Separador } from "../ui";

const AVISOS: Record<string, string> = {
  "erro-google": "Não deu para entrar com o Google. Tente de novo.",
  "conta-excluida": "Essa conta foi excluída. Crie uma conta nova para voltar ao Vélora.",
  "google-desligado": "O login com Google ainda não está disponível. Entre com e-mail e senha.",
  "ver-como-invalido": "Esse link do Ver como já foi usado ou passou de 1 minuto. Volte ao admin e clique de novo.",
  "ver-como-fim": "O Ver como terminou. Para ver de novo, volte ao admin.",
};

export function Entrar({ estado, aviso, aoEntrar }: { estado: Estado; aviso?: string; aoEntrar: () => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(aviso ? (AVISOS[aviso] ?? null) : null);
  const [semSenha, setSemSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSemSenha(false);
    setEnviando(true);
    try {
      await api("/entrar", { corpo: { email, senha } });
      aoEntrar();
    } catch (e) {
      setErro((e as Error).message);
      setSemSenha(e instanceof ErroApi && e.codigo === "sem_senha");
      setSenha("");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Cartao titulo="Vélora" subtitulo="Seu espaço de beleza, organizado.">
      {estado.google !== "desligado" && (
        <>
          <BotaoGoogle />
          <Separador texto="ou com e-mail" />
        </>
      )}
      <form onSubmit={entrar}>
        <Erro mensagem={erro} />
        {semSenha && (
          <div className="mb-4">
            <Aviso>
              <a href="#/esqueci" className="font-semibold underline underline-offset-4">Criar minha senha</a>
            </Aviso>
          </div>
        )}
        <Campo rotulo="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Campo rotulo="Senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        <Botao disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</Botao>
      </form>
      <div className="text-center mt-4 space-y-3 text-sm">
        <a href="#/esqueci" className="block font-medium text-dourado-escuro hover:underline underline-offset-4">
          Esqueci a senha
        </a>
        <p className="text-marinho/70">
          Ainda não tem conta?{" "}
          <a href="#/cadastro" className="font-semibold text-marinho hover:underline underline-offset-4">
            Teste {estado.diasTeste} dias grátis
          </a>
        </p>
      </div>
    </Cartao>
  );
}
