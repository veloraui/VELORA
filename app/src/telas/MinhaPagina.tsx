import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Copy,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import {
  Aviso,
  AreaTexto,
  Botao,
  BotaoSecundario,
  Caixa,
  Campo,
  Erro,
} from "../ui";
import { Voltar } from "./Servicos";

type Pagina = {
  ativa: number;
  titulo: string | null;
  apresentacao: string | null;
  endereco: string | null;
  instagram: string | null;
  cor: string;
  foto: string | null;
  antecedencia_horas: number;
  dias_a_frente: number;
  cancelar_ate_horas: number;
};
type Resposta = {
  pagina: Pagina;
  slug: string;
  url: string;
  nome: string;
  cores: Record<string, string>;
  faltando: { servicos: boolean; horarios: boolean };
  marcadosPelaPagina: number;
};

const NOMES_CORES: Record<string, string> = {
  marinho: "Marinho",
  dourado: "Dourado",
  rosa: "Rosa",
  vinho: "Vinho",
  lilas: "Lilás",
  verde: "Verde",
  terracota: "Terracota",
  grafite: "Grafite",
};
const ANTECEDENCIAS = [0, 1, 2, 3, 4, 6, 12, 24, 48];
const JANELAS = [7, 14, 30, 60, 90];
const CANCELAMENTOS = [0, 2, 4, 6, 12, 24, 48];
const horas = (h: number) =>
  h === 0
    ? "Sem mínimo"
    : h === 1
      ? "1 hora"
      : h % 24 === 0
        ? `${h / 24} ${h === 24 ? "dia" : "dias"}`
        : `${h} horas`;

/** Reduz a foto para no máximo 400 px no celular, antes de enviar (fica leve e rápida de abrir). */
function reduzirFoto(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const lado = 400;
      const escala = Math.min(1, lado / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () =>
      reject(
        new Error(
          "Não deu para abrir essa imagem. Tente uma foto em JPG ou PNG.",
        ),
      );
    img.src = URL.createObjectURL(arquivo);
  });
}

export function MinhaPagina({ somenteLeitura }: { somenteLeitura: boolean }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [f, setF] = useState<(Pagina & { slug: string }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const entradaFoto = useRef<HTMLInputElement>(null);

  const carregar = () =>
    api<Resposta>("/pagina")
      .then((x) => {
        setR(x);
        setF({ ...x.pagina, slug: x.slug });
      })
      .catch((e) => setErro((e as Error).message));
  useEffect(() => {
    carregar();
  }, []);

  if (!r || !f)
    return erro ? (
      <Erro mensagem={erro} />
    ) : (
      <p className="text-marinho/60">Carregando…</p>
    );

  const mudar = (campo: Partial<Pagina & { slug: string }>) => {
    setSalvo(false);
    setF({ ...f, ...campo });
  };
  const cor = r.cores[f.cor] ?? r.cores.marinho;
  const nomeNaPagina = f.titulo?.trim() || r.nome;
  const trocouEndereco = f.slug !== r.slug;

  async function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    try {
      mudar({ foto: await reduzirFoto(arquivo) });
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    setEnviando(true);
    setErro(null);
    try {
      await api("/pagina", {
        corpo: {
          ativa: !!f.ativa,
          titulo: f.titulo ?? "",
          apresentacao: f.apresentacao ?? "",
          endereco: f.endereco ?? "",
          instagram: f.instagram ?? "",
          cor: f.cor,
          foto: f.foto,
          slug: f.slug,
          antecedenciaHoras: f.antecedencia_horas,
          diasAFrente: f.dias_a_frente,
          cancelarAteHoras: f.cancelar_ate_horas,
        },
      });
      setSalvo(true);
      await carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function copiar() {
    await navigator.clipboard?.writeText(r!.url).catch(() => {});
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }
  const textoDivulgar = `Agora você pode marcar seu horário comigo direto pela minha agenda online: ${r.url}`;

  return (
    <div className="space-y-5 entrar-suave">
      <Voltar />
      <div>
        <h1 className="font-titulo text-4xl font-semibold">Minha página</h1>
        <p className="text-sm text-marinho/60">
          Onde suas clientes veem seus serviços e marcam horário sozinhas.
        </p>
      </div>

      <section className="vidro-marinho text-white rounded-3xl p-5">
        <p className="text-xs uppercase tracking-wider text-white/60">
          Seu link
        </p>
        <p className="font-semibold text-lg break-all">
          {r.url.replace(/^https?:\/\//, "")}
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <a
            href={r.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-amarelo text-marinho font-semibold px-4 py-2 text-sm"
          >
            <ExternalLink className="w-4 h-4" /> Ver como cliente
          </a>
          <button
            type="button"
            onClick={copiar}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium hover:bg-white/25"
          >
            <Copy className="w-4 h-4" /> {copiado ? "Copiado!" : "Copiar link"}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(textoDivulgar)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium hover:bg-white/25"
          >
            <MessageCircle className="w-4 h-4" /> Divulgar no WhatsApp
          </a>
        </div>
        {r.marcadosPelaPagina > 0 && (
          <p className="text-sm text-white/75 mt-4">
            {r.marcadosPelaPagina}{" "}
            {r.marcadosPelaPagina === 1
              ? "horário marcado"
              : "horários marcados"}{" "}
            pelas clientes na página.
          </p>
        )}
      </section>

      {(r.faltando.servicos || r.faltando.horarios) && (
        <Aviso>
          <strong>Sua página ainda não aceita agendamentos.</strong> Falta{" "}
          {r.faltando.servicos && (
            <a href="#/servicos" className="underline font-medium">
              cadastrar um serviço
            </a>
          )}
          {r.faltando.servicos && r.faltando.horarios && " e "}
          {r.faltando.horarios && (
            <a href="#/horarios" className="underline font-medium">
              definir seus horários
            </a>
          )}
          .
        </Aviso>
      )}

      <form onSubmit={salvar} className="space-y-5">
        <fieldset disabled={somenteLeitura} className="space-y-5">
          <Bloco titulo="Como aparece">
            <div className="flex items-center gap-4 mb-5">
              {f.foto ? (
                <img
                  src={f.foto}
                  alt=""
                  className="w-20 h-20 rounded-2xl object-cover shadow"
                />
              ) : (
                <div
                  className="w-20 h-20 rounded-2xl flex items-center justify-center text-white text-3xl font-titulo font-semibold shadow"
                  style={{ background: cor }}
                >
                  {nomeNaPagina.trim()[0]?.toUpperCase()}
                </div>
              )}
              <div className="flex flex-col gap-2">
                <BotaoSecundario onClick={() => entradaFoto.current?.click()}>
                  <ImagePlus className="w-4 h-4" />{" "}
                  {f.foto ? "Trocar foto ou logo" : "Colocar foto ou logo"}
                </BotaoSecundario>
                {f.foto && (
                  <button
                    type="button"
                    onClick={() => mudar({ foto: null })}
                    className="inline-flex items-center gap-1.5 text-sm text-red-700 hover:underline"
                  >
                    <Trash2 className="w-4 h-4" /> Tirar foto
                  </button>
                )}
                <input
                  ref={entradaFoto}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => escolherFoto(e.target.files?.[0])}
                />
              </div>
            </div>
            <Campo
              rotulo="Nome na página"
              placeholder={r.nome}
              value={f.titulo ?? ""}
              maxLength={80}
              onChange={(e) => mudar({ titulo: e.target.value })}
            />
            <AreaTexto
              rotulo="Sobre você (opcional)"
              rows={3}
              maxLength={600}
              placeholder="Ex.: Design de sobrancelhas e cílios há 8 anos, no coração de Boa Viagem."
              value={f.apresentacao ?? ""}
              onChange={(e) => mudar({ apresentacao: e.target.value })}
            />
            <Campo
              rotulo="Endereço de atendimento (opcional)"
              placeholder="Rua, número, bairro"
              value={f.endereco ?? ""}
              maxLength={200}
              onChange={(e) => mudar({ endereco: e.target.value })}
            />
            <Campo
              rotulo="Instagram (opcional)"
              placeholder="@seuperfil"
              value={f.instagram ?? ""}
              maxLength={120}
              onChange={(e) => mudar({ instagram: e.target.value })}
            />
            <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-2">
              Cor da página
            </span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(r.cores).map(([id, hex]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => mudar({ cor: id })}
                  title={NOMES_CORES[id] ?? id}
                  aria-label={NOMES_CORES[id] ?? id}
                  aria-pressed={f.cor === id}
                  className={`w-10 h-10 rounded-full shadow transition ${f.cor === id ? "ring-4 ring-amarelo ring-offset-2 ring-offset-white scale-110" : "hover:scale-105"}`}
                  style={{ background: hex }}
                />
              ))}
            </div>
          </Bloco>

          <Bloco titulo="Endereço da página">
            <label className="block">
              <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">
                Seu link
              </span>
              <div className="flex items-center rounded-xl border border-white/80 bg-white/70 focus-within:bg-white focus-within:border-dourado focus-within:ring-4 focus-within:ring-amarelo/30">
                <input
                  value={f.slug}
                  maxLength={40}
                  onChange={(e) =>
                    mudar({
                      slug: e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, ""),
                    })
                  }
                  className="flex-1 min-w-0 bg-transparent px-4 py-2.5 outline-none text-right"
                />
                <span className="pr-4 text-marinho/50 whitespace-nowrap">
                  .veloraui.com.br
                </span>
              </div>
            </label>
            {trocouEndereco && (
              <p className="text-sm text-amber-900 mt-2">
                Ao salvar, o link antigo ({r.slug}.veloraui.com.br) para de
                funcionar. Avise suas clientes do novo.
              </p>
            )}
          </Bloco>

          <Bloco titulo="Regras do agendamento online">
            <Caixa
              marcado={!!f.ativa}
              aoMudar={(v) => mudar({ ativa: v ? 1 : 0 })}
            >
              <strong>Aceitar agendamentos pela página.</strong> Desligue nas
              férias ou se a agenda lotar; a página continua no ar com seu
              WhatsApp.
            </Caixa>
            <Escolha
              rotulo="Antecedência mínima para marcar"
              valor={f.antecedencia_horas}
              opcoes={ANTECEDENCIAS}
              texto={horas}
              aoMudar={(v) => mudar({ antecedencia_horas: v })}
            />
            <Escolha
              rotulo="A agenda abre quantos dias à frente"
              valor={f.dias_a_frente}
              opcoes={JANELAS}
              texto={(d) => `${d} dias`}
              aoMudar={(v) => mudar({ dias_a_frente: v })}
            />
            <Escolha
              rotulo="A cliente pode cancelar pela página até"
              valor={f.cancelar_ate_horas}
              opcoes={CANCELAMENTOS}
              texto={(h) =>
                h === 0 ? "A hora do atendimento" : `${horas(h)} antes`
              }
              aoMudar={(v) => mudar({ cancelar_ate_horas: v })}
            />
            <p className="text-xs text-marinho/55">
              A cliente entra com a conta Google e sempre informa o WhatsApp.
              Cada cliente pode ter até 3 horários marcados ao mesmo tempo com
              você.
            </p>
          </Bloco>
        </fieldset>

        <Erro mensagem={erro} />
        {salvo && <Aviso tom="verde">Página salva.</Aviso>}
        {!somenteLeitura && (
          <Botao disabled={enviando}>
            {enviando ? "Salvando…" : "Salvar página"}
          </Botao>
        )}
      </form>
    </div>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="vidro rounded-3xl p-5">
      <h2 className="font-titulo text-2xl font-semibold mb-4">{titulo}</h2>
      {children}
    </section>
  );
}

function Escolha({
  rotulo,
  valor,
  opcoes,
  texto,
  aoMudar,
}: {
  rotulo: string;
  valor: number;
  opcoes: number[];
  texto: (v: number) => string;
  aoMudar: (v: number) => void;
}) {
  const lista = opcoes.includes(valor)
    ? opcoes
    : [...opcoes, valor].sort((a, b) => a - b);
  return (
    <label className="block mb-4">
      <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">
        {rotulo}
      </span>
      <select
        value={valor}
        onChange={(e) => aoMudar(Number(e.target.value))}
        className="w-full rounded-xl border border-white/80 bg-white/70 px-4 py-2.5 outline-none focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
      >
        {lista.map((o) => (
          <option key={o} value={o}>
            {texto(o)}
          </option>
        ))}
      </select>
    </label>
  );
}
