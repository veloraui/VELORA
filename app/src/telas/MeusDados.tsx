import { useState, type FormEvent } from "react";
import { KeyRound, UserRound } from "lucide-react";
import { api, formatarTelefone, mascararTelefone, type Eu } from "../api";
import { Aviso, Botao, Campo, Erro } from "../ui";

export function MeusDados({ eu, aoMudar }: { eu: Eu; aoMudar: () => void }) {
  return (
    <div className="space-y-5 entrar-suave">
      <h1 className="font-titulo text-4xl font-semibold">Meus dados</h1>
      <Dados eu={eu} aoMudar={aoMudar} />
      <Senha eu={eu} aoMudar={aoMudar} />
    </div>
  );
}

function Dados({ eu, aoMudar }: { eu: Eu; aoMudar: () => void }) {
  const [nome, setNome] = useState(eu.nome);
  const [telefone, setTelefone] = useState(formatarTelefone(eu.telefone));
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    setEnviando(true);
    try {
      await api("/eu/dados", { corpo: { nome, telefone } });
      setSalvo(true);
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="vidro rounded-3xl p-6">
      <h2 className="font-semibold flex items-center gap-2 mb-4">
        <UserRound className="w-5 h-5 text-dourado-escuro" /> Seus dados
      </h2>
      <form onSubmit={salvar}>
        <Erro mensagem={erro} />
        {salvo && (
          <div className="mb-4">
            <Aviso tom="verde">Dados salvos.</Aviso>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Campo rotulo="Nome" required value={nome} onChange={(e) => setNome(e.target.value)} disabled={eu.somenteLeitura} />
          <Campo
            rotulo="WhatsApp"
            inputMode="tel"
            required
            value={telefone}
            onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
            disabled={eu.somenteLeitura}
          />
        </div>
        <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-3 text-sm mb-5">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-marinho/60">E-mail</dt>
            <dd className="break-all">{eu.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-marinho/60">CPF</dt>
            <dd>{eu.cpf}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-marinho/60">Endereço da sua página</dt>
            <dd>{eu.slug}.veloraui.com.br <a href="#/pagina" className="text-dourado-escuro hover:underline">(trocar em Minha página)</a></dd>
          </div>
        </dl>
        <p className="text-xs text-marinho/50 mb-4">Para trocar o e-mail ou o CPF, fale com o suporte do Vélora.</p>
        {!eu.somenteLeitura && <Botao disabled={enviando}>{enviando ? "Salvando…" : "Salvar"}</Botao>}
      </form>
    </section>
  );
}

function Senha({ eu, aoMudar }: { eu: Eu; aoMudar: () => void }) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    setEnviando(true);
    try {
      await api("/eu/senha", { corpo: { atual, nova } });
      setSalvo(true);
      setAtual("");
      setNova("");
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="vidro rounded-3xl p-6">
      <h2 className="font-semibold flex items-center gap-2 mb-1">
        <KeyRound className="w-5 h-5 text-dourado-escuro" /> Como você entra
      </h2>
      <p className="text-sm text-marinho/70 mb-4">
        {eu.temGoogle && eu.temSenha && "Com o Google ou com e-mail e senha."}
        {eu.temGoogle && !eu.temSenha && "Com a sua conta Google. Se quiser, crie também uma senha."}
        {!eu.temGoogle && "Com e-mail e senha. Também dá para usar Entrar com Google com este mesmo e-mail."}
      </p>
      {!eu.somenteLeitura && (
        <form onSubmit={salvar}>
          <Erro mensagem={erro} />
          {salvo && (
            <div className="mb-4">
              <Aviso tom="verde">Senha salva. Se você estava conectada em outro aparelho, vai precisar entrar de novo lá.</Aviso>
            </div>
          )}
          <input type="email" autoComplete="username" value={eu.email} readOnly hidden />
          <div className="grid sm:grid-cols-2 gap-x-4">
            {eu.temSenha && (
              <Campo rotulo="Senha atual" type="password" autoComplete="current-password" required value={atual} onChange={(e) => setAtual(e.target.value)} />
            )}
            <Campo
              rotulo={eu.temSenha ? "Nova senha" : "Criar senha"}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={nova}
              onChange={(e) => setNova(e.target.value)}
            />
          </div>
          <Botao disabled={enviando}>{enviando ? "Salvando…" : eu.temSenha ? "Trocar senha" : "Criar senha"}</Botao>
        </form>
      )}
    </section>
  );
}
