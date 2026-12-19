import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { CalendarX, Check, Copy, QrCode, Receipt } from "lucide-react";
import { api, dataRecife, dia, diaLongo, NOMES_STATUS, reais, type Assinatura, type Eu } from "../api";
import { AreaTexto, Aviso, Botao, BotaoSecundario, Erro, Janela, SeloStatus } from "../ui";

export function MinhaAssinatura({ eu, aoMudar }: { eu: Eu; aoMudar: () => void }) {
  const [a, setA] = useState<Assinatura | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [janela, setJanela] = useState(false);

  const carregar = useCallback(() => {
    api<Assinatura>("/assinatura")
      .then(setA)
      .catch((e) => setErro((e as Error).message));
  }, []);
  useEffect(carregar, [carregar]);

  async function acao(caminho: string, corpo: unknown = {}) {
    setOcupado(true);
    setErro(null);
    try {
      await api(caminho, { corpo });
      carregar();
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!a) return erro ? <Erro mensagem={erro} /> : <p className="text-marinho/60">Carregando…</p>;

  const situacao: Record<string, string> = {
    em_teste: a.cancelarNoVencimento
      ? `Você pediu para cancelar. A conta fica aberta até ${diaLongo(a.fimDoTeste)} e depois é encerrada, sem cobrança.`
      : `Teste grátis até ${diaLongo(a.fimDoTeste)}. A primeira mensalidade vence nesse dia.`,
    ativa: a.cancelarNoVencimento
      ? `Você pediu para cancelar. A conta fica aberta até ${diaLongo(a.proximoVencimento)}, o fim do período pago, sem nova cobrança.`
      : `Em dia. Próxima mensalidade em ${diaLongo(a.proximoVencimento)}.`,
    em_atraso: `A mensalidade venceu em ${dia(a.proximoVencimento)}. Pague até ${dia(somar(a.proximoVencimento, a.diasCarencia))} para a conta não ser suspensa.`,
    suspensa: "Sua conta está suspensa porque a mensalidade não foi paga. Seus dados estão guardados. Pague uma mensalidade para voltar na hora: o dia do pagamento vira o seu novo dia de vencimento.",
    cancelada: `Sua conta está cancelada. ${a.apagarEm ? `Seus dados ficam guardados até ${dia(a.apagarEm)}. ` : ""}Pague uma mensalidade para voltar e encontrar tudo como estava.`,
  };

  return (
    <div className="space-y-5 entrar-suave">
      <div className="flex items-center gap-3">
        <h1 className="font-titulo text-4xl font-semibold">Assinatura</h1>
        <SeloStatus status={a.status} nome={NOMES_STATUS[a.status]} />
      </div>
      <Erro mensagem={erro} />

      <section className="vidro-marinho rounded-3xl p-6">
        <p className="text-white/80 text-sm">{situacao[a.status]}</p>
        <dl className="grid grid-cols-2 gap-4 mt-5 text-sm">
          <div>
            <dt className="text-white/60 text-xs">Plano</dt>
            <dd className="font-semibold text-lg">{reais(a.precoCentavos)}/mês</dd>
            <dd className="text-white/60 text-xs">via Pix, com tudo incluso</dd>
          </div>
          <div>
            <dt className="text-white/60 text-xs">{a.status === "em_teste" ? "Fim do teste" : "Vencimento"}</dt>
            <dd className="font-semibold text-lg">{a.status === "suspensa" || a.status === "cancelada" ? "—" : dia(a.proximoVencimento)}</dd>
            {a.status !== "suspensa" && a.status !== "cancelada" && <dd className="text-white/60 text-xs">todo dia {a.diaAncora}</dd>}
          </div>
        </dl>
      </section>

      {a.pendente ? (
        <CartaoPix a={a} ocupado={ocupado} aoSimular={() => acao("/assinatura/simular-pagamento")} />
      ) : a.podeGerarPix ? (
        <section className="vidro rounded-3xl p-6">
          <h2 className="font-semibold flex items-center gap-2 mb-2">
            <QrCode className="w-5 h-5 text-dourado-escuro" /> Pagar com Pix
          </h2>
          <p className="text-sm text-marinho/70 mb-4">
            {a.status === "suspensa" || a.status === "cancelada"
              ? `Gere o Pix de ${reais(a.precoCentavos)}. A conta volta assim que o pagamento cair.`
              : `Gere o Pix da mensalidade de ${dia(a.proximoVencimento)} e pague no app do seu banco.`}
          </p>
          <Botao disabled={ocupado || eu.somenteLeitura} onClick={() => acao("/assinatura/pix")}>
            {ocupado ? "Gerando…" : `Gerar Pix de ${reais(a.precoCentavos)}`}
          </Botao>
        </section>
      ) : (
        !a.cancelarNoVencimento && (
          <Aviso tom="neutro">
            O Pix de cada mensalidade aparece aqui {a.diasAntecedencia} dias antes do vencimento e também chega no seu e-mail ({eu.email}).
          </Aviso>
        )
      )}

      {a.cancelarNoVencimento ? (
        <section className="vidro rounded-3xl p-6">
          <h2 className="font-semibold mb-2">Mudou de ideia?</h2>
          <p className="text-sm text-marinho/70 mb-4">Desfaça o pedido e a assinatura continua normalmente.</p>
          <BotaoSecundario disabled={ocupado || eu.somenteLeitura} onClick={() => acao("/assinatura/manter")}>
            <Check className="w-4 h-4" /> Quero continuar no Vélora
          </BotaoSecundario>
        </section>
      ) : null}

      {a.pagamentos.length > 0 && (
        <section className="vidro rounded-3xl p-6">
          <h2 className="font-semibold flex items-center gap-2 mb-3">
            <Receipt className="w-5 h-5 text-dourado-escuro" /> Pagamentos
          </h2>
          <ul className="divide-y divide-marinho/10 text-sm">
            {a.pagamentos.map((p) => (
              <li key={p.id} className="flex justify-between py-2.5">
                <span>
                  Mensalidade {p.competencia.split("-").reverse().join("/")}
                  <span className="block text-xs text-marinho/50">pago em {dataRecife(p.paga_em)}</span>
                </span>
                <span className="font-semibold">{reais(p.valor_centavos)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(a.status === "em_teste" || a.status === "ativa") && !a.cancelarNoVencimento && (
        <div className="text-center pt-2">
          <button
            onClick={() => setJanela(true)}
            disabled={eu.somenteLeitura}
            className="inline-flex items-center gap-1.5 text-sm text-marinho/50 hover:text-red-700 disabled:opacity-50"
          >
            <CalendarX className="w-4 h-4" /> Cancelar assinatura
          </button>
        </div>
      )}

      {janela && (
        <JanelaCancelar
          ate={a.status === "em_teste" ? a.fimDoTeste : a.proximoVencimento}
          teste={a.status === "em_teste"}
          aoFechar={() => setJanela(false)}
          aoConfirmar={async (motivo) => {
            setJanela(false);
            await acao("/assinatura/cancelar", { motivo });
          }}
        />
      )}
    </div>
  );
}

function somar(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function CartaoPix({ a, ocupado, aoSimular }: { a: Assinatura; ocupado: boolean; aoSimular: () => void }) {
  const pix = a.pendente!;
  const [qr, setQr] = useState<string | null>(pix.pix_qr_base64 ? `data:image/png;base64,${pix.pix_qr_base64}` : null);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!pix.pix_qr_base64 && pix.pix_copia_cola) {
      QRCode.toDataURL(pix.pix_copia_cola, { margin: 1, width: 220, color: { dark: "#0B1F3A" } }).then(setQr);
    }
  }, [pix.pix_qr_base64, pix.pix_copia_cola]);

  async function copiar() {
    if (!pix.pix_copia_cola) return;
    await navigator.clipboard.writeText(pix.pix_copia_cola).catch(() => {});
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  }

  return (
    <section className="vidro rounded-3xl p-6">
      <h2 className="font-semibold flex items-center gap-2 mb-1">
        <QrCode className="w-5 h-5 text-dourado-escuro" /> Pix de {reais(pix.valor_centavos)}
      </h2>
      <p className="text-sm text-marinho/70 mb-4">
        Vence em {dia(pix.vencimento)} e vale até {dia(pix.valida_ate)}. Abra o app do seu banco, escolha Pix e leia o QR Code ou cole o código.
      </p>
      <div className="flex flex-col sm:flex-row gap-5 items-center">
        {qr && <img src={qr} alt="QR Code do Pix" className="w-48 h-48 rounded-2xl bg-white p-2 shadow" />}
        <div className="flex-1 w-full min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">Pix copia e cola</p>
          <p className="font-mono text-xs break-all rounded-xl bg-white/70 border border-white/80 p-3 max-h-24 overflow-auto">{pix.pix_copia_cola}</p>
          <div className="mt-3">
            <Botao onClick={copiar}>
              <span className="inline-flex items-center gap-2">
                {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copiado ? "Copiado!" : "Copiar código"}
              </span>
            </Botao>
          </div>
        </div>
      </div>
      <p className="text-xs text-marinho/50 mt-4">Assim que o pagamento cair, a confirmação aparece aqui e o recibo chega no seu e-mail.</p>
      {a.simulado && (
        <div className="mt-4">
          <Aviso>
            Teste local: o Pix é de mentira.{" "}
            <button onClick={aoSimular} disabled={ocupado} className="font-semibold underline underline-offset-4 disabled:opacity-50">
              Simular pagamento
            </button>
          </Aviso>
        </div>
      )}
    </section>
  );
}

function JanelaCancelar({ ate, teste, aoFechar, aoConfirmar }: { ate: string; teste: boolean; aoFechar: () => void; aoConfirmar: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState("");
  return (
    <Janela titulo="Cancelar assinatura" aoFechar={aoFechar}>
      <p className="text-sm text-marinho/75 mb-4">
        {teste
          ? `Você continua usando até ${diaLongo(ate)}, o fim do teste grátis. Depois a conta é encerrada e nada é cobrado.`
          : `Você continua usando até ${diaLongo(ate)}, o fim do período já pago. Depois a conta é encerrada e não sai nova cobrança.`}{" "}
        Seus dados ficam guardados por 120 dias, caso queira voltar.
      </p>
      <AreaTexto rotulo="Quer contar o motivo? (opcional)" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <div className="flex gap-3">
        <BotaoSecundario onClick={aoFechar} className="flex-1">
          Voltar
        </BotaoSecundario>
        <button
          onClick={() => aoConfirmar(motivo)}
          className="flex-1 rounded-xl bg-red-700 text-white font-semibold py-2 transition hover:bg-red-800"
        >
          Cancelar no dia {dia(ate).slice(0, 5)}
        </button>
      </div>
    </Janela>
  );
}
