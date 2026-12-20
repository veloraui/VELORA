import { useCallback, useEffect, useState } from "react";
import { CalendarOff, Plus, Trash2, X } from "lucide-react";
import { api, dia, DIAS, paraHora, type Folga, type IntervaloSemana } from "../api";
import { Aviso, Botao, BotaoSecundario, Campo, Erro, Janela } from "../ui";
import { Voltar } from "./Servicos";

type Linha = { inicio: string; fim: string };
const SUGESTAO: Linha[] = [
  { inicio: "09:00", fim: "12:00" },
  { inicio: "13:00", fim: "18:00" },
];
// Segunda primeiro, como a maioria pensa a semana.
const ORDEM = [1, 2, 3, 4, 5, 6, 0];

export function Horarios({ somenteLeitura }: { somenteLeitura: boolean }) {
  const [semana, setSemana] = useState<Linha[][] | null>(null);
  const [vazia, setVazia] = useState(false);
  const [folgas, setFolgas] = useState<Folga[]>([]);
  const [hoje, setHoje] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [novaFolga, setNovaFolga] = useState(false);

  const carregar = useCallback(() => {
    api<{ semana: IntervaloSemana[]; folgas: Folga[]; hoje: string }>("/horarios")
      .then((r) => {
        const s: Linha[][] = Array.from({ length: 7 }, () => []);
        for (const h of r.semana) s[h.dia].push({ inicio: paraHora(h.inicio), fim: paraHora(h.fim) });
        setSemana(s);
        setVazia(r.semana.length === 0);
        setFolgas(r.folgas);
        setHoje(r.hoje);
      })
      .catch((e) => setErro((e as Error).message));
  }, []);
  useEffect(carregar, [carregar]);

  const mudar = (d: number, novo: Linha[]) => {
    setSalvo(false);
    setSemana((s) => s && s.map((l, i) => (i === d ? novo : l)));
  };

  async function salvar() {
    if (!semana) return;
    setEnviando(true);
    setErro(null);
    try {
      await api("/horarios", { corpo: { semana: semana.flatMap((l, d) => l.map((x) => ({ dia: d, ...x }))) } });
      setSalvo(true);
      setVazia(false);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (!semana) return erro ? <Erro mensagem={erro} /> : <p className="text-marinho/60">Carregando…</p>;

  return (
    <div className="space-y-5 entrar-suave">
      <Voltar />
      <h1 className="font-titulo text-4xl font-semibold">Horários</h1>
      {vazia && (
        <Aviso>
          <p className="mb-2">Diga em que dias e horas você atende. O intervalo entre dois horários vira a sua pausa (almoço, por exemplo).</p>
          {!somenteLeitura && (
            <button
              className="font-semibold underline underline-offset-4"
              onClick={() => setSemana(Array.from({ length: 7 }, (_, d) => (d === 0 ? [] : SUGESTAO.map((x) => ({ ...x })))))}
            >
              Usar sugestão: segunda a sábado, 9h às 18h, pausa das 12h às 13h
            </button>
          )}
        </Aviso>
      )}

      <section className="vidro rounded-3xl p-5 space-y-1">
        <h2 className="font-semibold mb-2">Semana de atendimento</h2>
        {ORDEM.map((d) => (
          <div key={d} className="py-3 border-b border-marinho/10 last:border-0 flex flex-wrap items-start gap-3">
            <label className="w-28 flex items-center gap-2 pt-2 font-medium">
              <input
                type="checkbox"
                className="w-4 h-4 accent-marinho"
                disabled={somenteLeitura}
                checked={semana[d].length > 0}
                onChange={(e) => mudar(d, e.target.checked ? SUGESTAO.map((x) => ({ ...x })) : [])}
              />
              {DIAS[d]}
            </label>
            <div className="flex-1 space-y-2 min-w-[18rem]">
              {semana[d].length === 0 && <p className="pt-2 text-sm text-marinho/50">Não atende</p>}
              {semana[d].map((iv, i) => (
                <div key={i} className="flex items-center gap-2">
                  <HoraInput valor={iv.inicio} desativado={somenteLeitura} aoMudar={(v) => mudar(d, semana[d].map((x, j) => (j === i ? { ...x, inicio: v } : x)))} />
                  <span className="text-marinho/50 text-sm">às</span>
                  <HoraInput valor={iv.fim} desativado={somenteLeitura} aoMudar={(v) => mudar(d, semana[d].map((x, j) => (j === i ? { ...x, fim: v } : x)))} />
                  {!somenteLeitura && (
                    <button aria-label="Tirar este horário" className="p-1.5 text-marinho/40 hover:text-red-700" onClick={() => mudar(d, semana[d].filter((_, j) => j !== i))}>
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              {!somenteLeitura && semana[d].length > 0 && semana[d].length < 4 && (
                <button
                  className="text-sm font-medium text-dourado-escuro hover:underline underline-offset-4 inline-flex items-center gap-1"
                  onClick={() => {
                    const ultimo = semana[d][semana[d].length - 1];
                    mudar(d, [...semana[d], { inicio: ultimo.fim, fim: ultimo.fim < "23:00" ? `${String(Number(ultimo.fim.slice(0, 2)) + 1).padStart(2, "0")}${ultimo.fim.slice(2)}` : "23:59" }]);
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Mais um horário (depois de uma pausa)
                </button>
              )}
            </div>
          </div>
        ))}
        <div className="pt-3">
          <Erro mensagem={erro} />
          {salvo && (
            <div className="mb-3">
              <Aviso tom="verde">Horários salvos.</Aviso>
            </div>
          )}
          {!somenteLeitura && (
            <Botao onClick={salvar} disabled={enviando}>
              {enviando ? "Salvando…" : "Salvar horários"}
            </Botao>
          )}
        </div>
      </section>

      <section className="vidro rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-semibold flex items-center gap-2">
            <CalendarOff className="w-5 h-5 text-dourado-escuro" /> Folgas, férias e feriados
          </h2>
          {!somenteLeitura && (
            <BotaoSecundario onClick={() => setNovaFolga(true)}>
              <Plus className="w-4 h-4" /> Folga
            </BotaoSecundario>
          )}
        </div>
        {folgas.length === 0 ? (
          <p className="text-sm text-marinho/60">Nenhuma folga marcada. Nos dias de folga, a agenda não oferece horários.</p>
        ) : (
          <ul className="divide-y divide-marinho/10 text-sm">
            {folgas.map((f) => (
              <li key={f.id} className="flex items-center justify-between py-2.5 gap-3">
                <span>
                  <strong>{f.de === f.ate ? dia(f.de) : `${dia(f.de)} a ${dia(f.ate)}`}</strong>
                  {f.motivo && <span className="text-marinho/60"> · {f.motivo}</span>}
                </span>
                {!somenteLeitura && (
                  <button aria-label="Apagar folga" className="p-1.5 text-marinho/40 hover:text-red-700" onClick={() => api(`/folgas/${f.id}/apagar`, { corpo: {} }).then(carregar)}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {novaFolga && (
        <JanelaFolga
          hoje={hoje}
          aoFechar={() => setNovaFolga(false)}
          aoSalvar={() => {
            setNovaFolga(false);
            carregar();
          }}
        />
      )}
    </div>
  );
}

function HoraInput({ valor, aoMudar, desativado }: { valor: string; aoMudar: (v: string) => void; desativado: boolean }) {
  return (
    <input
      type="time"
      step={300}
      value={valor}
      disabled={desativado}
      onChange={(e) => aoMudar(e.target.value)}
      className="w-[8rem] rounded-xl border border-white/80 bg-white/70 px-3 py-2 outline-none focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
    />
  );
}

function JanelaFolga({ hoje, aoFechar, aoSalvar }: { hoje: string; aoFechar: () => void; aoSalvar: () => void }) {
  const [de, setDe] = useState(hoje);
  const [ate, setAte] = useState(hoje);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<number | null>(null);

  async function salvar() {
    setErro(null);
    try {
      const r = await api<{ marcadosNoPeriodo: number }>("/folgas", { corpo: { de, ate: ate < de ? de : ate, motivo } });
      if (r.marcadosNoPeriodo > 0) setAviso(r.marcadosNoPeriodo);
      else aoSalvar();
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  if (aviso !== null)
    return (
      <Janela titulo="Folga marcada" aoFechar={aoSalvar}>
        <p className="text-sm text-marinho/75 mb-4">
          Atenção: você tem {aviso} {aviso === 1 ? "horário marcado" : "horários marcados"} nesses dias. Eles continuam na agenda: remarque ou cancele pela Agenda.
        </p>
        <Botao onClick={aoSalvar}>Entendi</Botao>
      </Janela>
    );

  return (
    <Janela titulo="Nova folga" aoFechar={aoFechar}>
      <Erro mensagem={erro} />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="De" type="date" min={hoje} value={de} onChange={(e) => setDe(e.target.value)} />
        <Campo rotulo="Até" type="date" min={de} value={ate} onChange={(e) => setAte(e.target.value)} />
      </div>
      <Campo rotulo="Motivo (opcional)" placeholder="Ex.: Natal, férias, curso" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <div className="flex gap-3">
        <BotaoSecundario onClick={aoFechar} className="flex-1">
          Cancelar
        </BotaoSecundario>
        <div className="flex-1">
          <Botao onClick={salvar}>Marcar folga</Botao>
        </div>
      </div>
    </Janela>
  );
}
