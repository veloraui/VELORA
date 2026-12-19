import { useCallback, useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { Copy, KeyRound, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { api, dataRecife, ErroApi } from "../api";
import { Botao, BotaoSecundario, Campo, Erro, Janela } from "../ui";
import type { Regras } from "../simulador";

type Limite = { min: number; max: number; nome: string };
type Resposta = {
  valores: Regras;
  limites: Record<keyof Regras, Limite>;
  conta: { email: string; atualizadaEm: string; codigosRestantes: number };
};

const AJUDA: Record<keyof Regras, string> = {
  preco_centavos: "Mensalidade cobrada por Pix.",
  dias_teste: "Teste grátis de quem se cadastra (um por CPF).",
  dias_carencia: "Dias Em atraso antes de suspender. O Pix vale até o fim da carência.",
  dias_antecedencia: "Quantos dias antes do vencimento o Pix é gerado e enviado.",
  dias_suspensa_ate_cancelar: "Depois desses dias suspensa, a conta vira Cancelada.",
  dias_retencao: "Dias com os dados guardados após o cancelamento. Depois, são apagados de vez.",
};

export function Configuracoes({ aoExpirar, aoMudarRegras }: { aoExpirar: () => void; aoMudarRegras: () => void }) {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(() => {
    api<Resposta>("/configuracoes")
      .then(setDados)
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [aoExpirar]);
  useEffect(carregar, [carregar]);

  if (erro) return <p className="vidro rounded-2xl p-6">{erro}</p>;
  if (!dados) return <p className="text-marinho/60">Carregando…</p>;

  return (
    <div className="entrar-suave">
      <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">Configurações</h1>
      <p className="text-marinho/60 mb-6">Mudanças valem para o que for gerado depois delas e ficam na auditoria.</p>
      <div className="grid gap-5 xl:grid-cols-2 items-start">
        <FormRegras
          dados={dados}
          aoSalvar={() => {
            carregar();
            aoMudarRegras();
          }}
          aoExpirar={aoExpirar}
        />
        <Conta dados={dados} aoMudar={carregar} aoExpirar={aoExpirar} />
      </div>
    </div>
  );
}

function FormRegras({ dados, aoSalvar, aoExpirar }: { dados: Resposta; aoSalvar: () => void; aoExpirar: () => void }) {
  const inicial = () =>
    Object.fromEntries(
      Object.entries(dados.valores).map(([k, v]) => [k, k === "preco_centavos" ? (v / 100).toFixed(2).replace(".", ",") : String(v)]),
    ) as Record<keyof Regras, string>;
  const [campos, setCampos] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setOk(null);
    const valores: Record<string, number> = {};
    for (const [k, v] of Object.entries(campos)) {
      valores[k] = k === "preco_centavos" ? Math.round(Number(v.replace(/\./g, "").replace(",", ".")) * 100) : Number(v);
    }
    setEnviando(true);
    try {
      const r = await api<{ alterado: boolean }>("/configuracoes", { corpo: { valores } });
      setOk(r.alterado ? "Salvo. Vale a partir de agora." : "Nada mudou.");
      aoSalvar();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="vidro rounded-3xl p-6">
      <h3 className="font-semibold mb-4 flex items-center gap-2">
        <SlidersHorizontal className="w-4 h-4 text-dourado-escuro" /> Cobrança e prazos
      </h3>
      <Erro mensagem={erro} />
      <div className="grid gap-x-4 sm:grid-cols-2">
        {(Object.keys(campos) as (keyof Regras)[]).map((k) => (
          <div key={k}>
            <Campo
              rotulo={k === "preco_centavos" ? "Preço (R$)" : dados.limites[k].nome}
              inputMode={k === "preco_centavos" ? "decimal" : "numeric"}
              required
              value={campos[k]}
              onChange={(e) => setCampos({ ...campos, [k]: e.target.value })}
            />
            <p className="-mt-3 mb-4 text-xs text-marinho/55">{AJUDA[k]}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-marinho/55 mb-4">
        Um Pix já gerado continua com o valor e a validade de quando foi criado. As credenciais do Mercado Pago ficam como segredos no
        Cloudflare e não aparecem aqui.
      </p>
      {ok && <p className="mb-3 text-sm text-emerald-800">{ok}</p>}
      <Botao disabled={enviando}>{enviando ? "Salvando…" : "Salvar"}</Botao>
    </form>
  );
}

function Conta({ dados, aoMudar, aoExpirar }: { dados: Resposta; aoMudar: () => void; aoExpirar: () => void }) {
  const [janela, setJanela] = useState<"senha" | "2fa" | "codigos" | null>(null);
  const c = dados.conta;
  return (
    <section className="vidro rounded-3xl p-6">
      <h3 className="font-semibold mb-4 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-dourado-escuro" /> Conta do admin
      </h3>
      <ul className="space-y-2 text-sm mb-5">
        <li className="rounded-xl bg-white/60 px-3 py-2">
          <span className="block text-[11px] uppercase tracking-wide text-marinho/50">E-mail do login</span>
          {c.email}
        </li>
        <li className="rounded-xl bg-white/60 px-3 py-2">
          <span className="block text-[11px] uppercase tracking-wide text-marinho/50">Última mudança na conta</span>
          {c.atualizadaEm ? dataRecife(c.atualizadaEm).slice(0, 17) : "—"}
        </li>
        <li className={`rounded-xl px-3 py-2 ${c.codigosRestantes <= 3 ? "bg-red-50 text-red-800" : "bg-white/60"}`}>
          <span className="block text-[11px] uppercase tracking-wide opacity-60">Códigos de recuperação</span>
          {c.codigosRestantes} de 10 ainda não usados
        </li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <BotaoSecundario onClick={() => setJanela("senha")}>Trocar senha</BotaoSecundario>
        <BotaoSecundario onClick={() => setJanela("2fa")}>Refazer 2FA</BotaoSecundario>
        <BotaoSecundario onClick={() => setJanela("codigos")}>
          <KeyRound className="w-4 h-4" /> Gerar novos códigos
        </BotaoSecundario>
      </div>
      <p className="text-xs text-marinho/55 mt-4">
        Trocar a senha ou o 2FA encerra as outras sessões abertas. Os sócios precisam entrar de novo nos outros aparelhos.
      </p>
      {janela === "senha" && <JanelaSenha aoFechar={() => setJanela(null)} aoConcluir={aoMudar} aoExpirar={aoExpirar} />}
      {janela === "2fa" && <Janela2fa aoFechar={() => setJanela(null)} aoConcluir={aoMudar} aoExpirar={aoExpirar} />}
      {janela === "codigos" && <JanelaCodigos aoFechar={() => setJanela(null)} aoConcluir={aoMudar} aoExpirar={aoExpirar} />}
    </section>
  );
}

type PropsJanela = { aoFechar: () => void; aoConcluir: () => void; aoExpirar: () => void };

function useEnvio(aoExpirar: () => void) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enviar = async <T,>(caminho: string, corpo: unknown): Promise<T | null> => {
    setErro(null);
    setEnviando(true);
    try {
      return await api<T>(caminho, { corpo });
    } catch (e) {
      // 401 aqui pode ser senha errada; só sai se a sessão acabou.
      if (e instanceof ErroApi && e.status === 401 && /sessão/i.test(e.message)) aoExpirar();
      else setErro((e as Error).message);
      return null;
    } finally {
      setEnviando(false);
    }
  };
  return { erro, enviando, enviar };
}

function JanelaSenha({ aoFechar, aoConcluir, aoExpirar }: PropsJanela) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");
  const [pronto, setPronto] = useState(false);
  const { erro, enviando, enviar } = useEnvio(aoExpirar);
  return (
    <Janela titulo="Trocar senha" aoFechar={aoFechar}>
      {pronto ? (
        <>
          <p className="text-sm mb-4">Senha trocada. As outras sessões foram encerradas.</p>
          <Botao onClick={aoFechar}>Fechar</Botao>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (nova !== repetir) return;
            if (await enviar("/conta/senha", { senhaAtual: atual, novaSenha: nova })) {
              setPronto(true);
              aoConcluir();
            }
          }}
        >
          <Erro mensagem={erro} />
          <Campo rotulo="Senha atual" type="password" required autoFocus autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} />
          <Campo rotulo="Senha nova" type="password" required autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} />
          <Campo rotulo="Repita a senha nova" type="password" required autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
          {repetir && nova !== repetir && <p className="-mt-2 mb-4 text-xs text-red-700">As senhas não são iguais.</p>}
          <p className="text-xs text-marinho/55 mb-4">Pelo menos 12 caracteres, com 3 destes: minúscula, maiúscula, número e símbolo.</p>
          <div className="flex gap-3">
            <BotaoSecundario onClick={aoFechar} className="flex-1">
              Cancelar
            </BotaoSecundario>
            <div className="flex-1">
              <Botao disabled={enviando || !nova || nova !== repetir}>{enviando ? "Salvando…" : "Trocar"}</Botao>
            </div>
          </div>
        </form>
      )}
    </Janela>
  );
}

function ListaCodigos({ codigos, aoFechar }: { codigos: string[]; aoFechar: () => void }) {
  return (
    <>
      <p className="text-sm mb-3">
        Guarde estes 10 códigos num lugar seguro, fora do computador. Cada um entra uma vez, se o celular do 2FA sumir. Os códigos antigos
        deixaram de valer.
      </p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm mb-4">
        {codigos.map((c) => (
          <li key={c} className="rounded-lg bg-white/80 px-3 py-1.5 text-center">
            {c}
          </li>
        ))}
      </ul>
      <div className="flex gap-3">
        <BotaoSecundario onClick={() => navigator.clipboard?.writeText(codigos.join("\n"))} className="flex-1">
          <Copy className="w-4 h-4" /> Copiar
        </BotaoSecundario>
        <div className="flex-1">
          <Botao onClick={aoFechar}>Já guardei</Botao>
        </div>
      </div>
    </>
  );
}

function Janela2fa({ aoFechar, aoConcluir, aoExpirar }: PropsJanela) {
  const [senha, setSenha] = useState("");
  const [qr, setQr] = useState("");
  const [segredo, setSegredo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const { erro, enviando, enviar } = useEnvio(aoExpirar);

  return (
    <Janela titulo="Refazer 2FA" aoFechar={codigos ? () => {} : aoFechar}>
      {codigos ? (
        <ListaCodigos codigos={codigos} aoFechar={aoFechar} />
      ) : !qr ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await enviar<{ segredo: string; otpauth: string }>("/conta/2fa/iniciar", { senhaAtual: senha });
            if (r) {
              setSegredo(r.segredo);
              setQr(await QRCode.toDataURL(r.otpauth, { margin: 1, width: 200, color: { dark: "#0B1F3A" } }));
            }
          }}
        >
          <p className="text-sm text-marinho/75 mb-4">
            Use quando trocar de celular. O 2FA antigo continua valendo até você confirmar o novo.
          </p>
          <Erro mensagem={erro} />
          <Campo rotulo="Senha atual" type="password" required autoFocus autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
          <Botao disabled={enviando || !senha}>{enviando ? "Conferindo…" : "Continuar"}</Botao>
        </form>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await enviar<{ codigosRecuperacao: string[] }>("/conta/2fa/confirmar", { codigo });
            if (r) {
              setCodigos(r.codigosRecuperacao);
              aoConcluir();
            }
          }}
        >
          <p className="text-sm text-marinho/75 mb-3">Leia o QR Code no app autenticador do celular novo e digite o código de 6 dígitos.</p>
          <img src={qr} alt="QR Code do 2FA" className="w-[180px] h-[180px] mx-auto rounded-xl bg-white p-2 mb-2" />
          <p className="text-center font-mono text-xs break-all text-marinho/60 mb-4">{segredo}</p>
          <Erro mensagem={erro} />
          <Campo
            rotulo="Código do app"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            autoFocus
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
          />
          <Botao disabled={enviando || codigo.length !== 6}>{enviando ? "Conferindo…" : "Confirmar"}</Botao>
        </form>
      )}
    </Janela>
  );
}

function JanelaCodigos({ aoFechar, aoConcluir, aoExpirar }: PropsJanela) {
  const [senha, setSenha] = useState("");
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const { erro, enviando, enviar } = useEnvio(aoExpirar);
  return (
    <Janela titulo="Novos códigos de recuperação" aoFechar={codigos ? () => {} : aoFechar}>
      {codigos ? (
        <ListaCodigos codigos={codigos} aoFechar={aoFechar} />
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await enviar<{ codigosRecuperacao: string[] }>("/conta/codigos", { senhaAtual: senha });
            if (r) {
              setCodigos(r.codigosRecuperacao);
              aoConcluir();
            }
          }}
        >
          <p className="text-sm text-marinho/75 mb-4">Gera 10 códigos novos. Os antigos, usados ou não, deixam de valer.</p>
          <Erro mensagem={erro} />
          <Campo rotulo="Senha atual" type="password" required autoFocus autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
          <Botao disabled={enviando || !senha}>{enviando ? "Gerando…" : "Gerar"}</Botao>
        </form>
      )}
    </Janela>
  );
}
