import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Check, CircleX } from "lucide-react";
import { api, dia, ErroApi, mascararCpf, mascararTelefone, reais } from "../api";
import { ir } from "../rota";
import { Botao, Campo, Erro } from "../ui";
import { cpfValido, datasIniciais, DIAS_CARENCIA, DIAS_TESTE, hojeRecife, slugDe, somarDias } from "../../worker/lib/regras";
import type { Config } from "../simulador";

export type Dados = { nome: string; email: string; telefone: string; slug: string };

/** Confere, enquanto a pessoa digita, se o endereço está livre. */
export function useSlugLivre(slug: string, ignorarId?: string) {
  const [estado, setEstado] = useState<{ slug: string; disponivel: boolean; problema: string | null } | null>(null);
  useEffect(() => {
    if (!slug) return setEstado(null);
    const t = setTimeout(() => {
      const q = new URLSearchParams({ slug });
      if (ignorarId) q.set("ignorar", ignorarId);
      api<{ slug: string; disponivel: boolean; problema: string | null }>(`/profissionais/slug?${q}`)
        .then(setEstado)
        .catch(() => setEstado(null));
    }, 300);
    return () => clearTimeout(t);
  }, [slug, ignorarId]);
  return estado?.slug === slug ? estado : null;
}

/** Campos comuns ao cadastro e à edição. */
export function CamposDados({
  dados,
  mudar,
  slugManual,
  setSlugManual,
  ignorarId,
}: {
  dados: Dados;
  mudar: (d: Dados) => void;
  slugManual: boolean;
  setSlugManual: (v: boolean) => void;
  ignorarId?: string;
}) {
  const livre = useSlugLivre(dados.slug, ignorarId);
  return (
    <>
      <Campo
        rotulo="Nome"
        required
        autoComplete="off"
        value={dados.nome}
        onChange={(e) => {
          const nome = e.target.value;
          mudar({ ...dados, nome, slug: slugManual ? dados.slug : slugDe(nome) });
        }}
      />
      <div className="grid sm:grid-cols-2 gap-x-4">
        <Campo rotulo="E-mail" type="email" required autoComplete="off" value={dados.email} onChange={(e) => mudar({ ...dados, email: e.target.value })} />
        <Campo
          rotulo="WhatsApp"
          inputMode="tel"
          required
          autoComplete="off"
          placeholder="(81) 99999-9999"
          value={dados.telefone}
          onChange={(e) => mudar({ ...dados, telefone: mascararTelefone(e.target.value) })}
        />
      </div>
      <label className="block mb-4">
        <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">Endereço da página de agendamento</span>
        <div className="flex items-center rounded-xl border border-white/80 bg-white/70 focus-within:bg-white focus-within:border-dourado focus-within:ring-4 focus-within:ring-amarelo/30">
          <input
            required
            autoComplete="off"
            value={dados.slug}
            onChange={(e) => {
              setSlugManual(true);
              mudar({ ...dados, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") });
            }}
            className="flex-1 min-w-0 bg-transparent px-4 py-2.5 outline-none"
          />
          <span className="pr-4 text-sm text-marinho/50 whitespace-nowrap">.veloraui.com.br</span>
        </div>
        {livre && (
          <span className={`mt-1.5 flex items-center gap-1 text-xs ${livre.disponivel ? "text-emerald-700" : "text-red-700"}`}>
            {livre.disponivel ? <Check className="w-3.5 h-3.5" /> : <CircleX className="w-3.5 h-3.5" />}
            {livre.disponivel ? "Endereço livre" : livre.problema}
          </span>
        )}
      </label>
    </>
  );
}

export function NovaProfissional({ config, aoExpirar }: { config: Config | null; aoExpirar: () => void }) {
  const [dados, setDados] = useState<Dados>({ nome: "", email: "", telefone: "", slug: "" });
  const [slugManual, setSlugManual] = useState(false);
  const [cpf, setCpf] = useState("");
  const [semTeste, setSemTeste] = useState(false);
  const [cpfJaUsou, setCpfJaUsou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cpfCompleto = cpf.replace(/\D/g, "").length === 11;
  const cpfOk = cpfCompleto && cpfValido(cpf);
  const regras = config?.regras;
  const datas = datasIniciais(hojeRecife(), !semTeste, regras?.dias_teste ?? DIAS_TESTE);

  async function cadastrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!cpfOk) return setErro("CPF inválido. Confira os números.");
    setEnviando(true);
    try {
      const r = await api<{ id: string }>("/profissionais", { corpo: { ...dados, cpf, semTeste } });
      ir(`profissionais/${r.id}`);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      if (e instanceof ErroApi && e.codigo === "cpf_ja_usou_teste") setCpfJaUsou(true);
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="entrar-suave max-w-3xl">
      <a href="#/profissionais" className="inline-flex items-center gap-1.5 text-sm text-marinho/60 hover:text-marinho mb-3">
        <ArrowLeft className="w-4 h-4" /> Profissionais
      </a>
      <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight mb-6">Cadastrar profissional</h1>

      <div className="grid gap-5 lg:grid-cols-[1fr_17rem]">
        <form onSubmit={cadastrar} className="vidro rounded-3xl p-6">
          <Erro mensagem={erro} />
          <CamposDados dados={dados} mudar={setDados} slugManual={slugManual} setSlugManual={setSlugManual} />
          <Campo
            rotulo="CPF"
            inputMode="numeric"
            required
            autoComplete="off"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => {
              setCpf(mascararCpf(e.target.value));
              setCpfJaUsou(false);
              setSemTeste(false);
            }}
          />
          {cpfCompleto && !cpfOk && <p className="-mt-2 mb-4 text-xs text-red-700">Esse CPF não é válido.</p>}
          {cpfJaUsou && (
            <label className="flex items-start gap-2 rounded-xl bg-amarelo/20 px-4 py-3 text-sm mb-4">
              <input type="checkbox" className="mt-0.5" checked={semTeste} onChange={(e) => setSemTeste(e.target.checked)} />
              Cadastrar sem teste grátis (a primeira mensalidade vence hoje)
            </label>
          )}
          <Botao disabled={enviando}>{enviando ? "Cadastrando…" : "Cadastrar"}</Botao>
        </form>

        <aside className="vidro-marinho rounded-3xl p-6 h-fit">
          <p className="text-xs uppercase tracking-wider text-amarelo mb-3">Como fica a conta</p>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-white/60">{semTeste ? "Sem teste grátis" : "Teste grátis até"}</dt>
              <dd className="text-lg font-semibold">{dia(datas.fimDoTeste)}</dd>
            </div>
            <div>
              <dt className="text-white/60">Mensalidade de {reais(regras?.preco_centavos ?? 6990)} vence</dt>
              <dd className="text-lg font-semibold">todo dia {datas.diaAncora}</dd>
            </div>
            <div>
              <dt className="text-white/60">Carência do 1º vencimento</dt>
              <dd className="font-semibold">até {dia(somarDias(datas.fimDoTeste, regras?.dias_carencia ?? DIAS_CARENCIA))}</dd>
            </div>
          </dl>
          <p className="text-xs text-white/50 mt-4">
            Um teste grátis por CPF. Nos meses sem o dia {datas.diaAncora}, vence no último dia do mês.
          </p>
        </aside>
      </div>
    </div>
  );
}
