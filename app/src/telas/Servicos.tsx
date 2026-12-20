import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Clock, Plus, Scissors } from "lucide-react";
import { api, centavosDe, duracao, reais, valorEmTexto, type Servico } from "../api";
import { Aviso, Botao, BotaoSecundario, Campo, Caixa, Erro, Janela } from "../ui";

const DURACOES = [15, 20, 30, 40, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360, 480];

export function Servicos({ somenteLeitura }: { somenteLeitura: boolean }) {
  const [itens, setItens] = useState<Servico[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<Servico | "novo" | null>(null);

  const carregar = useCallback(() => {
    api<{ itens: Servico[] }>("/servicos")
      .then((r) => setItens(r.itens))
      .catch((e) => setErro((e as Error).message));
  }, []);
  useEffect(carregar, [carregar]);

  return (
    <div className="space-y-5 entrar-suave">
      <Voltar />
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-titulo text-4xl font-semibold">Serviços</h1>
        {!somenteLeitura && (
          <BotaoSecundario onClick={() => setEditando("novo")}>
            <Plus className="w-4 h-4" /> Novo serviço
          </BotaoSecundario>
        )}
      </div>
      <Erro mensagem={erro} />
      {itens && itens.length === 0 && (
        <Aviso tom="neutro">
          Cadastre o que você faz, com quanto tempo leva e o preço. Exemplos: Corte feminino (1h, R$ 80), Escova (45 min, R$ 50), Pé e mão (1h30, R$ 60).
        </Aviso>
      )}
      <ul className="space-y-2.5">
        {itens?.map((s) => (
          <li key={s.id}>
            <button
              onClick={() => !somenteLeitura && setEditando(s)}
              className={`vidro w-full rounded-2xl px-4 py-3.5 flex items-center gap-3 text-left transition hover:bg-white/80 ${s.ativo ? "" : "opacity-55"}`}
            >
              <div className="w-10 h-10 rounded-xl bg-marinho/5 flex items-center justify-center shrink-0">
                <Scissors className="w-5 h-5 text-dourado-escuro" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{s.nome}</p>
                <p className="text-sm text-marinho/60 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {duracao(s.duracao_min)}
                  {!s.ativo && " · desativado"}
                </p>
              </div>
              <span className="font-semibold">{reais(s.preco_centavos)}</span>
            </button>
          </li>
        ))}
      </ul>
      {editando && (
        <JanelaServico
          servico={editando === "novo" ? null : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            carregar();
          }}
        />
      )}
    </div>
  );
}

export function Voltar({ para = "conta", rotulo = "Conta" }: { para?: string; rotulo?: string }) {
  return (
    <a href={`#/${para}`} className="inline-block text-sm text-marinho/60 hover:text-marinho">
      ← {rotulo}
    </a>
  );
}

function JanelaServico({ servico, aoFechar, aoSalvar }: { servico: Servico | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = useState(servico?.nome ?? "");
  const [dur, setDur] = useState(servico?.duracao_min ?? 60);
  const [preco, setPreco] = useState(servico ? valorEmTexto(servico.preco_centavos) : "");
  const [ativo, setAtivo] = useState(servico ? !!servico.ativo : true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const opcoes = DURACOES.includes(dur) ? DURACOES : [...DURACOES, dur].sort((a, b) => a - b);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const precoCentavos = centavosDe(preco);
    if (precoCentavos === null) return setErro("Confira o preço, por exemplo 45,00.");
    setEnviando(true);
    setErro(null);
    try {
      await api(servico ? `/servicos/${servico.id}` : "/servicos", { corpo: { nome, duracaoMin: dur, precoCentavos, ativo } });
      aoSalvar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Janela titulo={servico ? "Editar serviço" : "Novo serviço"} aoFechar={aoFechar}>
      <form onSubmit={salvar}>
        <Erro mensagem={erro} />
        <Campo rotulo="Nome" required autoFocus placeholder="Ex.: Corte feminino" value={nome} onChange={(e) => setNome(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <label className="block mb-4">
            <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">Duração</span>
            <select
              value={dur}
              onChange={(e) => setDur(Number(e.target.value))}
              className="w-full rounded-xl border border-white/80 bg-white/70 px-3 py-2.5 outline-none focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
            >
              {opcoes.map((d) => (
                <option key={d} value={d}>
                  {duracao(d)}
                </option>
              ))}
            </select>
          </label>
          <Campo rotulo="Preço (R$)" inputMode="decimal" placeholder="80,00" value={preco} onChange={(e) => setPreco(e.target.value)} />
        </div>
        {servico && (
          <Caixa marcado={ativo} aoMudar={setAtivo}>
            Ativo (aparece na hora de marcar). Desative em vez de apagar: o histórico das clientes continua certo.
          </Caixa>
        )}
        <div className="flex gap-3">
          <BotaoSecundario onClick={aoFechar} className="flex-1">
            Cancelar
          </BotaoSecundario>
          <div className="flex-1">
            <Botao disabled={enviando}>{enviando ? "Salvando…" : "Salvar"}</Botao>
          </div>
        </div>
      </form>
    </Janela>
  );
}
