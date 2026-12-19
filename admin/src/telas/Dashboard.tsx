import { useEffect, useState } from "react";
import { CalendarClock, TrendingUp } from "lucide-react";
import { api, dia, ErroApi, NOMES_STATUS, reais, type Status } from "../api";
import { Anel, SeloStatus } from "../ui";
import { ir } from "../rota";

type Resposta = {
  hoje: string;
  porStatus: Record<Status, number>;
  receitaRecorrente: number;
  precoCentavos: number;
  recebidoMes: number;
  pagamentosMes: number;
  conversao: { acabaram: number; pagaram: number };
  vencimentos: { id: string; nome: string; status: Status; proximo_vencimento: string; pix_pendente: number }[];
  cancelamentosAgendados: { id: string; nome: string; proximo_vencimento: string }[];
};

const ORDEM: Status[] = ["em_teste", "ativa", "em_atraso", "suspensa", "cancelada"];

function abrirLista(status: Status) {
  sessionStorage.setItem("filtro-status", status);
  ir("profissionais");
}

/** Números do negócio na tela Início. Com o simulador, usa o dia simulado. */
export function Dashboard({ dia: diaSimulado, aoExpirar }: { dia: string | null; aoExpirar: () => void }) {
  const [d, setD] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api<Resposta>(`/painel${diaSimulado ? `?dia=${diaSimulado}` : ""}`)
      .then((r) => {
        setD(r);
        setErro(null);
      })
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [diaSimulado, aoExpirar]);

  if (erro) return <p className="vidro rounded-2xl p-4 mb-5 text-sm text-red-800">{erro}</p>;
  const taxa = d && d.conversao.acabaram > 0 ? d.conversao.pagaram / d.conversao.acabaram : 0;
  const mesAtual = d
    ? new Date(`${d.hoje}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" })
    : "";

  return (
    <>
      <div className="grid gap-5 xl:grid-cols-3 mb-5">
        <section className="vidro-marinho rounded-3xl p-6 sm:p-7 xl:col-span-2 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
          <div className="flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amarelo mb-4">
              <TrendingUp className="w-3.5 h-3.5" /> Receita recorrente
            </span>
            <p className="font-titulo text-5xl sm:text-6xl font-semibold leading-none mb-2">{d ? reais(d.receitaRecorrente) : "–"}</p>
            <p className="text-sm text-white/70 mb-5">
              por mês: {d?.porStatus.ativa ?? 0} {d?.porStatus.ativa === 1 ? "conta ativa" : "contas ativas"} ×{" "}
              {d ? reais(d.precoCentavos) : ""}
            </p>
            <div className="flex flex-wrap gap-8 text-sm">
              <div>
                <p className="text-2xl font-semibold">{d ? reais(d.recebidoMes) : "–"}</p>
                <p className="text-white/60 text-xs">recebido em {mesAtual}</p>
              </div>
              <div>
                <p className="text-2xl font-semibold">{d?.pagamentosMes ?? "–"}</p>
                <p className="text-white/60 text-xs">pagamentos no mês</p>
              </div>
            </div>
          </div>
          <div className="self-center text-center">
            <Anel valor={taxa} rotulo="conversão" tamanho={128} />
            <p className="text-xs text-white/60 mt-2 max-w-36">
              {d ? `${d.conversao.pagaram} de ${d.conversao.acabaram} pagaram depois do teste` : ""}
            </p>
          </div>
        </section>

        <section className="vidro rounded-3xl p-5">
          <h3 className="font-semibold mb-3 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-dourado-escuro" /> Vencimentos em 7 dias
          </h3>
          <ul className="space-y-2 max-h-72 overflow-y-auto">
            {d?.vencimentos.map((v) => (
              <li key={v.id}>
                <a href={`#/profissionais/${v.id}`} className="flex items-center gap-3 rounded-xl bg-white/60 px-3 py-2 hover:bg-white/90">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium truncate">{v.nome}</span>
                    <span className="block text-[11px] text-marinho/50">
                      {v.proximo_vencimento < d.hoje ? "Venceu" : "Vence"} {dia(v.proximo_vencimento)}
                      {v.pix_pendente ? " · Pix enviado" : ""}
                    </span>
                  </span>
                  <SeloStatus status={v.status} nome={NOMES_STATUS[v.status]} />
                </a>
              </li>
            ))}
            {d && d.vencimentos.length === 0 && <li className="text-sm text-marinho/50">Nenhum vencimento nos próximos 7 dias.</li>}
          </ul>
          {d && d.cancelamentosAgendados.length > 0 && (
            <>
              <p className="text-[11px] uppercase tracking-wide text-marinho/50 mt-4 mb-2">Cancelamentos agendados</p>
              <ul className="space-y-1 text-sm">
                {d.cancelamentosAgendados.map((c) => (
                  <li key={c.id}>
                    <a href={`#/profissionais/${c.id}`} className="hover:underline">
                      {c.nome}
                    </a>{" "}
                    <span className="text-marinho/50">em {dia(c.proximo_vencimento)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <div className="grid gap-4 grid-cols-2 md:grid-cols-5 mb-5">
        {ORDEM.map((s) => (
          <button
            key={s}
            onClick={() => abrirLista(s)}
            className={`text-left rounded-3xl p-5 transition hover:-translate-y-0.5 ${s === "em_atraso" && (d?.porStatus[s] ?? 0) > 0 ? "vidro-marinho" : "vidro"}`}
          >
            <p className="text-3xl font-semibold">{d?.porStatus[s] ?? "–"}</p>
            <p className="text-sm font-medium">{NOMES_STATUS[s]}</p>
            <p className={`text-xs ${s === "em_atraso" && (d?.porStatus[s] ?? 0) > 0 ? "text-white/60" : "text-marinho/50"}`}>ver lista</p>
          </button>
        ))}
      </div>
    </>
  );
}
