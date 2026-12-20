import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";

// "Instalar o app": no Android (e Chrome no computador) o navegador oferece um botão de instalar;
// no iPhone não existe esse botão, então mostramos o caminho pelo Compartilhar.

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let guardado: EventoInstalar | null = null;
const ouvintes = new Set<() => void>();
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  guardado = e as EventoInstalar;
  ouvintes.forEach((f) => f());
});
window.addEventListener("appinstalled", () => {
  guardado = null;
  ouvintes.forEach((f) => f());
});

export const instalado = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function useInstalar() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  }, []);
  return guardado;
}

const CHAVE_DISPENSADO = "velora_instalar_dispensado";

/** Cartão "Instale o Vélora no celular". `dispensavel` mostra o X (no Início). */
export function InstalarApp({ dispensavel = false }: { dispensavel?: boolean }) {
  const evento = useInstalar();
  const [dispensado, setDispensado] = useState(() => dispensavel && localStorage.getItem(CHAVE_DISPENSADO) === "1");
  const [ajuda, setAjuda] = useState(false);
  if (instalado() || dispensado) return null;
  const iphone = ehIphone();
  // No Início só aparece quando dá para instalar de verdade (botão do navegador ou iPhone).
  if (dispensavel && !evento && !iphone) return null;

  async function instalar() {
    if (evento) {
      await evento.prompt();
      await evento.userChoice.catch(() => null);
      guardado = null;
      setAjuda(false);
    } else setAjuda(true);
  }

  return (
    <section className="vidro rounded-3xl p-5 relative">
      {dispensavel && (
        <button
          type="button"
          aria-label="Agora não"
          onClick={() => {
            localStorage.setItem(CHAVE_DISPENSADO, "1");
            setDispensado(true);
          }}
          className="absolute top-3 right-3 p-1.5 rounded-full text-marinho/40 hover:text-marinho hover:bg-white/70"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      <div className="flex items-center gap-4">
        <img src="/icone-192.png" alt="" className="w-12 h-12 rounded-2xl shadow shadow-marinho/30 shrink-0" />
        <div className="flex-1 min-w-0 pr-4">
          <h2 className="font-semibold">Instale o Vélora no celular</h2>
          <p className="text-sm text-marinho/65">Fica com ícone na tela inicial e abre em tela cheia, como um aplicativo.</p>
        </div>
      </div>
      {ajuda || (iphone && !evento) ? (
        <ol className="mt-4 space-y-2 text-sm">
          {iphone ? (
            <>
              <li className="flex items-start gap-2">
                <span className="w-6 h-6 rounded-full bg-marinho text-white text-xs flex items-center justify-center shrink-0">1</span>
                <span>
                  No Safari, toque em <Share className="w-4 h-4 inline -mt-1 text-sky-600" /> <strong>Compartilhar</strong>, na barra de baixo.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-6 h-6 rounded-full bg-marinho text-white text-xs flex items-center justify-center shrink-0">2</span>
                <span>
                  Escolha <SquarePlus className="w-4 h-4 inline -mt-1" /> <strong>Adicionar à Tela de Início</strong> e toque em <strong>Adicionar</strong>.
                </span>
              </li>
            </>
          ) : (
            <li className="text-marinho/75">
              No Chrome do celular, abra o menu <strong>⋮</strong> e toque em <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>). No Safari do
              Mac, use <strong>Arquivo → Adicionar ao Dock</strong>.
            </li>
          )}
        </ol>
      ) : (
        <button
          type="button"
          onClick={instalar}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-marinho to-marinho-claro text-white font-semibold py-2.5 shadow-lg shadow-marinho/25"
        >
          <Download className="w-4 h-4" /> Instalar o app
        </button>
      )}
    </section>
  );
}
