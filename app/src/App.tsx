import { useCallback, useEffect, useState } from "react";
import { api, bloqueada, type Estado, type Eu } from "./api";
import { ir, useRota } from "./rota";
import { Entrar } from "./telas/Entrar";
import { Cadastro, CompletarGoogle } from "./telas/Cadastro";
import { Esqueci, Redefinir } from "./telas/Senha";
import { GoogleSimulado } from "./telas/GoogleSimulado";
import { Casca } from "./telas/Casca";
import { InformarWhatsapp } from "./telas/InformarWhatsapp";
import { PaginaPublica } from "./telas/PaginaPublica";
import { Privacidade, Termos } from "./telas/Legal";

// Em produção, <slug>.veloraui.com.br abre a página pública da profissional.
// No computador (e em app.veloraui.com.br), a página fica em #/p/<slug>.
const NAO_SAO_PAGINAS = ["app", "admin", "www", "localhost"];
function slugDoEndereco(): string | null {
  const partes = window.location.hostname.split(".");
  if (partes.length < 3 || partes.slice(-2).join(".") !== "veloraui.com.br") return null;
  return NAO_SAO_PAGINAS.includes(partes[0]) ? null : partes[0];
}

const PUBLICAS = ["entrar", "cadastro", "esqueci", "redefinir", "completar-cadastro", "google-simulado"];

export function App() {
  const rota = useRota();
  const slugHost = slugDoEndereco();
  if (slugHost) return <PaginaPublica slug={slugHost} base="#/" sub={rota} />;
  if (rota[0] === "p" && rota[1]) return <PaginaPublica slug={rota[1]} base={`#/p/${rota[1]}`} sub={rota.slice(2)} key={rota[1]} />;
  return <AppProfissional rota={rota} />;
}

function AppProfissional({ rota }: { rota: string[] }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [eu, setEu] = useState<Eu | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const e = await api<Estado>("/estado");
      setEu(e.logado ? await api<Eu>("/eu") : null);
      setEstado(e);
      setFalha(null);
    } catch (e) {
      setFalha((e as Error).message);
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  if (falha) return <p className="p-8 text-center">{falha}</p>;
  if (!estado) return <p className="p-8 text-center text-marinho/60">Carregando…</p>;

  const faixaLocal =
    estado.ambiente === "local" ? (
      <div className="mx-auto -mt-16 mb-24 sm:mt-0 sm:mb-6 w-fit rounded-full bg-amarelo/95 text-marinho text-[11px] px-3 py-1.5 font-semibold shadow-lg">
        Teste local · Pix, e-mails e Google de mentira
      </div>
    ) : null;

  const tela = rota[0];
  let conteudo;
  // O link de redefinir senha abre mesmo com outra sessão aberta.
  // Termos e Privacidade abrem com ou sem login.
  if (tela === "termos") conteudo = <Termos voltar={estado.logado ? "#/conta" : "#/cadastro"} />;
  else if (tela === "privacidade") conteudo = <Privacidade voltar={estado.logado ? "#/conta" : "#/cadastro"} />;
  else if (tela === "redefinir") conteudo = <Redefinir token={rota[1] ?? ""} aoEntrar={carregar} />;
  else if (!estado.logado || !eu) {
    const aoEntrar = () => {
      ir("inicio");
      carregar();
    };
    if (tela === "cadastro") conteudo = <Cadastro estado={estado} aoEntrar={aoEntrar} />;
    else if (tela === "esqueci") conteudo = <Esqueci />;
    else if (tela === "completar-cadastro") conteudo = <CompletarGoogle estado={estado} aoEntrar={aoEntrar} />;
    else if (tela === "google-simulado") conteudo = <GoogleSimulado aoEntrar={carregar} />;
    else conteudo = <Entrar estado={estado} aviso={tela === "entrar" ? rota[1] : undefined} aoEntrar={aoEntrar} />;
  } else if (!eu.telefone) {
    // O WhatsApp é obrigatório: quem foi cadastrada sem ele informa antes de continuar.
    conteudo = <InformarWhatsapp eu={eu} aoSalvar={carregar} />;
  } else {
    let aba = PUBLICAS.includes(tela) || !tela ? "inicio" : tela;
    if (bloqueada(eu.status) && !["assinatura", "dados"].includes(aba)) aba = "assinatura";
    conteudo = <Casca eu={eu} aba={aba} rota={rota} aoMudar={carregar} />;
  }

  return (
    <>
      {conteudo}
      {faixaLocal}
    </>
  );
}
