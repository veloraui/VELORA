import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { BadgeCheck, Copy, CreditCard, Plus, QrCode } from "lucide-react";
import { api, dataRecife, dia, ErroApi, reais } from "../api";
import { AreaTexto, Botao, BotaoSecundario, Erro, Janela, SeloStatus } from "../ui";
import { useDiaSimulado, type Config } from "../simulador";

export type CobrancaFicha = {
  id: string;
  tipo: "automatica" | "manual";
  competencia: string;
  valor_centavos: number;
  vencimento: string;
  valida_ate: string;
  status: "pendente" | "paga" | "expirada" | "cancelada";
  gateway: "simulado" | "mercadopago";
  pix_copia_cola: string | null;
  pix_link: string | null;
  paga_em: string | null;
  baixa_manual?: number;
  motivo: string | null;
};

const NOMES: Record<CobrancaFicha["status"], string> = { pendente: "Pendente", paga: "Paga", expirada: "Expirada", cancelada: "Cancelada" };
const CORES: Record<CobrancaFicha["status"], string> = { pendente: "em_atraso", paga: "ativa", expirada: "cancelada", cancelada: "cancelada" };
const mes = (competencia: string) => {
  const [a, m] = competencia.split("-");
  return new Date(Date.UTC(Number(a), Number(m) - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
};

export function CartaoCobrancas({
  profissionalId,
  cobrancas,
  config,
  bloqueada = false,
  aoMudar,
  aoExpirar,
}: {
  profissionalId: string;
  cobrancas: CobrancaFicha[];
  config: Config | null;
  bloqueada?: boolean;
  aoMudar: () => void;
  aoExpirar: () => void;
}) {
  const [janela, setJanela] = useState(false);
  const [marcar, setMarcar] = useState<CobrancaFicha | null>(null);
  const [pixAberto, setPixAberto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const diaSimulado = useDiaSimulado(config);
  const temPendente = cobrancas.some((c) => c.status === "pendente");

  async function simularPagamento(id: string) {
    setErro(null);
    try {
      await api(`/simulador/pagar/${encodeURIComponent(id)}`, { corpo: { dia: diaSimulado } });
      aoMudar();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    }
  }

  return (
    <section className="vidro rounded-3xl p-5">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <h3 className="font-semibold flex items-center gap-2 mr-auto">
          <CreditCard className="w-4 h-4 text-dourado-escuro" /> Cobranças
        </h3>
        {config && (
          <span className="text-xs text-marinho/50">
            {config.pagamentos === "simulado" ? "Pix simulado (teste)" : "Pix pelo Mercado Pago"}
          </span>
        )}
        <BotaoSecundario
          disabled={temPendente || bloqueada}
          onClick={() => setJanela(true)}
          title={temPendente ? "Já existe um Pix pendente" : undefined}
        >
          <Plus className="w-4 h-4" /> Gerar cobrança manual
        </BotaoSecundario>
      </div>
      <Erro mensagem={erro} />
      {cobrancas.length === 0 ? (
        <p className="text-sm text-marinho/60">
          Nenhuma cobrança ainda. O Pix é gerado sozinho {config?.regras.dias_antecedencia ?? 3} dias antes do vencimento e enviado por e-mail.
        </p>
      ) : (
        <ul className="space-y-2">
          {cobrancas.map((c) => (
            <li key={c.id} className="rounded-2xl bg-white/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-medium first-letter:uppercase">{mes(c.competencia)}</span>
                <SeloStatus status={CORES[c.status]} nome={NOMES[c.status]} />
                {c.tipo === "manual" && <span className="text-xs text-marinho/50">manual</span>}
                {c.baixa_manual === 1 && <span className="text-xs text-marinho/50">marcada como paga</span>}
                <span className="ml-auto font-semibold">{reais(c.valor_centavos)}</span>
              </div>
              <p className="text-xs text-marinho/60 mt-1">
                Vence {dia(c.vencimento)}
                {c.status === "pendente" && ` · Pix vale até ${dia(c.valida_ate)}`}
                {c.paga_em && ` · Paga em ${dataRecife(c.paga_em).slice(0, 17)}`}
                {c.motivo && ` · ${c.motivo}`}
              </p>
              {c.status === "pendente" && c.pix_copia_cola && (
                <div className="flex flex-wrap gap-2 mt-2">
                  <BotaoSecundario onClick={() => setPixAberto(pixAberto === c.id ? null : c.id)} className="!py-1.5">
                    <QrCode className="w-4 h-4" /> {pixAberto === c.id ? "Esconder Pix" : "Ver Pix"}
                  </BotaoSecundario>
                  <BotaoSecundario onClick={() => navigator.clipboard?.writeText(c.pix_copia_cola!)} className="!py-1.5">
                    <Copy className="w-4 h-4" /> Copiar copia e cola
                  </BotaoSecundario>
                  <BotaoSecundario onClick={() => setMarcar(c)} className="!py-1.5">
                    <BadgeCheck className="w-4 h-4" /> Marcar como pago
                  </BotaoSecundario>
                  {config?.simulador && c.gateway === "simulado" && (
                    <button
                      onClick={() => simularPagamento(c.id)}
                      className="rounded-xl bg-emerald-600 text-white px-4 py-1.5 text-sm font-semibold hover:bg-emerald-700"
                    >
                      Simular pagamento{diaSimulado && diaSimulado !== config.hoje ? ` em ${dia(diaSimulado)}` : ""}
                    </button>
                  )}
                </div>
              )}
              {pixAberto === c.id && c.pix_copia_cola && <Pix copiaCola={c.pix_copia_cola} link={c.pix_link} simulado={c.gateway === "simulado"} />}
            </li>
          ))}
        </ul>
      )}
      {marcar && (
        <JanelaMarcarPaga
          cobranca={marcar}
          dia={diaSimulado}
          aoFechar={() => setMarcar(null)}
          aoConcluir={() => {
            setMarcar(null);
            aoMudar();
          }}
          aoExpirar={aoExpirar}
        />
      )}
      {janela && (
        <JanelaCobrancaManual
          regras={config?.regras}
          profissionalId={profissionalId}
          dia={diaSimulado}
          aoFechar={() => setJanela(false)}
          aoConcluir={() => {
            setJanela(false);
            aoMudar();
          }}
          aoExpirar={aoExpirar}
        />
      )}
    </section>
  );
}

function Pix({ copiaCola, link, simulado }: { copiaCola: string; link: string | null; simulado: boolean }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL(copiaCola, { margin: 1, width: 200, color: { dark: "#0B1F3A" } }).then(setQr);
  }, [copiaCola]);
  return (
    <div className="mt-3 flex flex-wrap gap-4 items-start">
      {qr && <img src={qr} alt="QR Code do Pix" className="w-[160px] h-[160px] rounded-xl bg-white p-2 shadow-sm" />}
      <div className="flex-1 min-w-48 text-xs">
        {simulado && <p className="mb-2 font-medium text-amber-800">Pix de teste: nenhum banco aceita este código.</p>}
        <p className="font-mono break-all bg-white/70 rounded-xl p-2">{copiaCola}</p>
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className="inline-block mt-2 text-dourado-escuro hover:underline">
            Abrir página do Pix no Mercado Pago
          </a>
        )}
      </div>
    </div>
  );
}

function JanelaCobrancaManual({
  regras,
  profissionalId,
  dia: diaSimulado,
  aoFechar,
  aoConcluir,
  aoExpirar,
}: {
  regras?: Config["regras"];
  profissionalId: string;
  dia: string | null;
  aoFechar: () => void;
  aoConcluir: () => void;
  aoExpirar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function gerar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api(`/profissionais/${encodeURIComponent(profissionalId)}/cobrancas`, { corpo: { motivo, dia: diaSimulado } });
      aoConcluir();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Janela titulo="Gerar cobrança manual" aoFechar={aoFechar}>
      <p className="text-sm text-marinho/75 mb-4">
        Gera um Pix de {reais(regras?.preco_centavos ?? 6990)} que vence hoje e vale pelos {regras?.dias_carencia ?? 5} dias da carência, e manda por e-mail para ela. Serve, por exemplo,
        para reativar uma conta suspensa: assim que ela pagar, a conta volta a ficar Ativa.
      </p>
      <form onSubmit={gerar}>
        <Erro mensagem={erro} />
        <AreaTexto
          rotulo="Motivo"
          rows={2}
          required
          autoFocus
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ex.: pediu para voltar (Ana)"
        />
        <div className="flex gap-3">
          <BotaoSecundario onClick={aoFechar} className="flex-1">
            Cancelar
          </BotaoSecundario>
          <div className="flex-1">
            <Botao disabled={enviando || motivo.trim().length < 3}>{enviando ? "Gerando…" : "Gerar Pix"}</Botao>
          </div>
        </div>
      </form>
    </Janela>
  );
}

function JanelaMarcarPaga({
  cobranca,
  dia: diaSimulado,
  aoFechar,
  aoConcluir,
  aoExpirar,
}: {
  cobranca: CobrancaFicha;
  dia: string | null;
  aoFechar: () => void;
  aoConcluir: () => void;
  aoExpirar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api(`/cobrancas/${encodeURIComponent(cobranca.id)}/marcar-paga`, { corpo: { motivo, dia: diaSimulado } });
      aoConcluir();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Janela titulo="Marcar como pago" aoFechar={aoFechar}>
      <p className="text-sm text-marinho/75 mb-4">
        Para um pagamento de {reais(cobranca.valor_centavos)} recebido fora do sistema, como um Pix direto na conta. A conta fica Ativa, ela
        recebe o recibo por e-mail e o motivo fica na auditoria.
      </p>
      <form onSubmit={confirmar}>
        <Erro mensagem={erro} />
        <AreaTexto
          rotulo="Motivo"
          rows={2}
          required
          autoFocus
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ex.: Pix direto na conta, conferido por Ana"
        />
        <div className="flex gap-3">
          <BotaoSecundario onClick={aoFechar} className="flex-1">
            Cancelar
          </BotaoSecundario>
          <div className="flex-1">
            <Botao disabled={enviando || motivo.trim().length < 3}>{enviando ? "Salvando…" : "Marcar como pago"}</Botao>
          </div>
        </div>
      </form>
    </Janela>
  );
}
