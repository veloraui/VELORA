import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { api, diaCurto } from "../api";
import { Aviso, Erro } from "../ui";

type Item = {
  id: string;
  nota: number;
  comentario: string | null;
  cliente_permite_publicar: number;
  mostrar_na_pagina: number;
  respondida_em: string;
  cliente_nome: string;
  servico_nome: string;
  data: string;
};
type Resposta = {
  total: number;
  media: number | null;
  distribuicao: number[];
  aguardando: number;
  itens: Item[];
};

export function Estrelas({
  nota,
  tamanho = "w-4 h-4",
}: {
  nota: number;
  tamanho?: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-0.5 align-middle"
      aria-label={`${nota} de 5 estrelas`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${tamanho} ${n <= Math.round(nota) ? "fill-amarelo text-dourado" : "text-marinho/20"}`}
        />
      ))}
    </span>
  );
}

export const notaEmTexto = (n: number) => n.toFixed(1).replace(".", ",");

export function Avaliacoes({ somenteLeitura }: { somenteLeitura: boolean }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = () =>
    api<Resposta>("/avaliacoes")
      .then(setR)
      .catch((e) => setErro((e as Error).message));
  useEffect(() => {
    carregar();
  }, []);

  async function mostrar(i: Item, v: boolean) {
    setErro(null);
    try {
      await api(`/avaliacoes/${i.id}`, { corpo: { mostrar: v } });
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  if (!r)
    return erro ? (
      <Erro mensagem={erro} />
    ) : (
      <p className="text-marinho/60">Carregando…</p>
    );
  const maior = Math.max(1, ...r.distribuicao);

  return (
    <div className="space-y-5 entrar-suave">
      <a
        href="#/clientes"
        className="inline-block text-sm text-marinho/60 hover:text-marinho"
      >
        ← Clientes
      </a>
      <div>
        <h1 className="font-titulo text-4xl font-semibold">Avaliações</h1>
        <p className="text-sm text-marinho/60">
          O que as clientes acharam do atendimento.
        </p>
      </div>
      <Erro mensagem={erro} />

      {r.total === 0 ? (
        <Aviso tom="neutro">
          Ainda não há avaliações. Depois de um atendimento, toque no horário na
          Agenda, marque <strong>Atendida</strong> e use{" "}
          <strong>Pedir avaliação pelo WhatsApp</strong>.
          {r.aguardando > 0 &&
            ` ${r.aguardando} ${r.aguardando === 1 ? "pesquisa enviada aguarda" : "pesquisas enviadas aguardam"} resposta.`}
        </Aviso>
      ) : (
        <section className="vidro-marinho text-white rounded-3xl p-5 flex items-center gap-6">
          <div className="text-center shrink-0">
            <p className="text-5xl font-semibold leading-none">
              {notaEmTexto(r.media!)}
            </p>
            <div className="mt-2">
              <Estrelas nota={r.media!} />
            </div>
            <p className="text-xs text-white/60 mt-1">
              {r.total} {r.total === 1 ? "avaliação" : "avaliações"}
            </p>
          </div>
          <div className="flex-1 space-y-1">
            {[5, 4, 3, 2, 1].map((n) => (
              <div key={n} className="flex items-center gap-2 text-xs">
                <span className="w-3 text-white/70">{n}</span>
                <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amarelo to-dourado"
                    style={{
                      width: `${(r.distribuicao[n - 1] / maior) * 100}%`,
                    }}
                  />
                </div>
                <span className="w-5 text-right text-white/70">
                  {r.distribuicao[n - 1]}
                </span>
              </div>
            ))}
            {r.aguardando > 0 && (
              <p className="text-xs text-white/60 pt-1">
                {r.aguardando}{" "}
                {r.aguardando === 1
                  ? "pesquisa aguardando"
                  : "pesquisas aguardando"}{" "}
                resposta
              </p>
            )}
          </div>
        </section>
      )}

      <ul className="space-y-2.5">
        {r.itens.map((i) => (
          <li key={i.id} className="vidro rounded-2xl px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold truncate">{i.cliente_nome}</span>
              <Estrelas nota={i.nota} />
            </div>
            <p className="text-xs text-marinho/50">
              {i.servico_nome} · {diaCurto(i.data)}
            </p>
            {i.comentario && (
              <p className="text-sm mt-2 whitespace-pre-line">
                “{i.comentario}”
              </p>
            )}
            {i.comentario &&
              (i.cliente_permite_publicar ? (
                <label className="mt-2 flex items-center gap-2 text-xs text-marinho/70 cursor-pointer w-fit">
                  <input
                    type="checkbox"
                    className="accent-marinho"
                    disabled={somenteLeitura}
                    checked={!!i.mostrar_na_pagina}
                    onChange={(e) => mostrar(i, e.target.checked)}
                  />
                  Mostrar na minha página (só o primeiro nome dela aparece)
                </label>
              ) : (
                <p className="mt-2 text-xs text-marinho/45">
                  A cliente preferiu não publicar este comentário.
                </p>
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
