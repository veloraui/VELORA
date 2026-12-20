import { useEffect, useState, type FormEvent } from "react";
import { api, ErroApi, mascararCpf, mascararTelefone, reais, type Estado } from "../api";
import { Aviso, Botao, BotaoGoogle, Caixa, Campo, Cartao, Erro, Separador } from "../ui";

type Dados = { nome: string; email: string; telefone: string; cpf: string; senha: string; aceitouTermos: boolean };

/** Campos comuns ao cadastro com e-mail e ao "completar cadastro" depois do Google. */
function useEnvio(rota: string, aoEntrar: () => void) {
  const [erro, setErro] = useState<string | null>(null);
  const [cpfUsado, setCpfUsado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(corpo: Record<string, unknown>, semTeste = false) {
    setErro(null);
    setEnviando(true);
    try {
      await api(rota, { corpo: { ...corpo, semTeste } });
      aoEntrar();
    } catch (e) {
      const usado = e instanceof ErroApi && e.codigo === "cpf_ja_usou_teste";
      setCpfUsado(usado);
      setErro(usado ? null : (e as Error).message);
    } finally {
      setEnviando(false);
    }
  }
  return { erro, cpfUsado, enviando, enviar };
}

function AvisoCpfUsado({ estado, enviando, aoAceitar }: { estado: Estado; enviando: boolean; aoAceitar: () => void }) {
  return (
    <div className="mb-4">
      <Aviso>
        <p className="mb-3">
          Esse CPF já usou o teste grátis do Vélora. Você pode criar a conta mesmo assim e pagar a primeira mensalidade (
          {reais(estado.precoCentavos)}) por Pix logo em seguida.
        </p>
        <button type="button" disabled={enviando} onClick={aoAceitar} className="font-semibold underline underline-offset-4 disabled:opacity-50">
          Criar conta sem teste grátis
        </button>
      </Aviso>
    </div>
  );
}

function Termos({ marcado, aoMudar }: { marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <Caixa marcado={marcado} aoMudar={aoMudar}>
      Li e aceito os{" "}
      <a href="/#/termos" target="_blank" rel="noreferrer" className="underline">
        Termos de Uso
      </a>{" "}
      e a{" "}
      <a href="/#/privacidade" target="_blank" rel="noreferrer" className="underline">
        Política de Privacidade
      </a>{" "}
      do Vélora.
    </Caixa>
  );
}

export function Cadastro({ estado, aoEntrar }: { estado: Estado; aoEntrar: () => void }) {
  const [d, setD] = useState<Dados>({ nome: "", email: "", telefone: "", cpf: "", senha: "", aceitouTermos: false });
  const { erro, cpfUsado, enviando, enviar } = useEnvio("/cadastro", aoEntrar);
  const enviarForm = (e: FormEvent) => {
    e.preventDefault();
    enviar(d);
  };

  return (
    <Cartao titulo="Criar conta" subtitulo={`${estado.diasTeste} dias grátis, sem cartão. Depois, ${reais(estado.precoCentavos)} por mês no Pix.`}>
      {estado.google !== "desligado" && (
        <>
          <BotaoGoogle texto="Criar conta com Google" />
          <Separador texto="ou com e-mail" />
        </>
      )}
      <form onSubmit={enviarForm}>
        <Erro mensagem={erro} />
        {cpfUsado && <AvisoCpfUsado estado={estado} enviando={enviando} aoAceitar={() => enviar(d, true)} />}
        <Campo rotulo="Nome completo" autoComplete="name" required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} />
        <Campo rotulo="E-mail" type="email" autoComplete="email" required value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} />
        <Campo
          rotulo="WhatsApp"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(81) 99999-9999"
          required
          value={d.telefone}
          onChange={(e) => setD({ ...d, telefone: mascararTelefone(e.target.value) })}
        />
        <Campo
          rotulo="CPF"
          inputMode="numeric"
          placeholder="000.000.000-00"
          required
          value={d.cpf}
          onChange={(e) => setD({ ...d, cpf: mascararCpf(e.target.value) })}
        />
        <Campo
          rotulo="Senha (8 ou mais, com letras e números)"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={d.senha}
          onChange={(e) => setD({ ...d, senha: e.target.value })}
        />
        <Termos marcado={d.aceitouTermos} aoMudar={(v) => setD({ ...d, aceitouTermos: v })} />
        <Botao disabled={enviando || !d.aceitouTermos}>{enviando ? "Criando…" : "Criar minha conta"}</Botao>
      </form>
      <p className="text-center mt-4 text-sm text-marinho/70">
        Já tem conta?{" "}
        <a href="#/entrar" className="font-semibold text-marinho hover:underline underline-offset-4">
          Entrar
        </a>
      </p>
    </Cartao>
  );
}

export function CompletarGoogle({ estado, aoEntrar }: { estado: Estado; aoEntrar: () => void }) {
  const [google, setGoogle] = useState<{ nome: string; email: string } | null>(null);
  const [expirou, setExpirou] = useState<string | null>(null);
  const [d, setD] = useState({ nome: "", telefone: "", cpf: "", aceitouTermos: false });
  const { erro, cpfUsado, enviando, enviar } = useEnvio("/google/completar", aoEntrar);

  useEffect(() => {
    api<{ nome: string; email: string }>("/google/novo")
      .then((g) => {
        setGoogle(g);
        setD((x) => ({ ...x, nome: g.nome }));
      })
      .catch((e) => setExpirou((e as Error).message));
  }, []);

  if (expirou)
    return (
      <Cartao titulo="Quase lá">
        <Erro mensagem={expirou} />
        <BotaoGoogle />
      </Cartao>
    );
  if (!google) return <p className="p-8 text-center text-marinho/60">Carregando…</p>;

  return (
    <Cartao
      titulo="Falta pouco"
      subtitulo={
        <>
          Você entrou com o Google como <strong>{google.email}</strong>. Complete seus dados para começar os {estado.diasTeste} dias grátis.
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(d);
        }}
      >
        <Erro mensagem={erro} />
        {cpfUsado && <AvisoCpfUsado estado={estado} enviando={enviando} aoAceitar={() => enviar(d, true)} />}
        <Campo rotulo="Nome completo" autoComplete="name" required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} />
        <Campo
          rotulo="WhatsApp"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(81) 99999-9999"
          required
          autoFocus
          value={d.telefone}
          onChange={(e) => setD({ ...d, telefone: mascararTelefone(e.target.value) })}
        />
        <Campo rotulo="CPF" inputMode="numeric" placeholder="000.000.000-00" required value={d.cpf} onChange={(e) => setD({ ...d, cpf: mascararCpf(e.target.value) })} />
        <Termos marcado={d.aceitouTermos} aoMudar={(v) => setD({ ...d, aceitouTermos: v })} />
        <Botao disabled={enviando || !d.aceitouTermos}>{enviando ? "Criando…" : "Criar minha conta"}</Botao>
      </form>
    </Cartao>
  );
}
