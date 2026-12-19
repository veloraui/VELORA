import { useState, type FormEvent } from "react";
import { api, mascararTelefone, primeiroNome, type Eu } from "../api";
import { Botao, Campo, Cartao, Erro } from "../ui";

// Conta cadastrada sem WhatsApp (pelos sócios, antes de ele ser obrigatório): pede antes de seguir.
export function InformarWhatsapp({ eu, aoSalvar }: { eu: Eu; aoSalvar: () => void }) {
  const [telefone, setTelefone] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await api("/eu/dados", { corpo: { nome: eu.nome, telefone } });
      aoSalvar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Cartao titulo={`Oi, ${primeiroNome(eu.nome)}!`} subtitulo="Antes de continuar, informe seu WhatsApp. É por ele que o Vélora e suas clientes falam com você.">
      <form onSubmit={salvar}>
        <Erro mensagem={erro} />
        <Campo
          rotulo="WhatsApp"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(81) 99999-9999"
          required
          autoFocus
          value={telefone}
          onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
        />
        <Botao disabled={enviando}>{enviando ? "Salvando…" : "Continuar"}</Botao>
      </form>
    </Cartao>
  );
}
