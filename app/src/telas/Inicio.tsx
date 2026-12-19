import { useEffect, useState, type ComponentType } from "react";
import { CalendarDays, Globe, MessageCircleHeart, Users } from "lucide-react";
import { api, dia, diaLongo, diasEntre, primeiroNome, type Assinatura, type Eu } from "../api";

type Icone = ComponentType<{ className?: string }>;
const EM_BREVE: { titulo: string; texto: string; icone: Icone }[] = [
  { titulo: "Agenda", texto: "Seus horários do dia e da semana, com serviços e pausas.", icone: CalendarDays },
  { titulo: "Clientes", texto: "Ficha de cada cliente, com histórico de atendimentos.", icone: Users },
  { titulo: "Minha página", texto: "Sua página com a sua marca, para as clientes agendarem sozinhas.", icone: Globe },
  { titulo: "Pesquisas", texto: "Pesquisa de satisfação depois de cada atendimento.", icone: MessageCircleHeart },
];

/** Anel com os dias que faltam do teste grátis. */
function AnelDias({ faltam, total }: { faltam: number; total: number }) {
  const r = 42;
  const volta = 2 * Math.PI * r;
  const valor = total > 0 ? Math.min(1, Math.max(0, faltam / total)) : 0;
  return (
    <div className="relative shrink-0 w-28 h-28">
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(255 255 255 / 0.15)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#ouro)" strokeWidth="9" strokeLinecap="round" strokeDasharray={volta} strokeDashoffset={volta * (1 - valor)} />
        <defs>
          <linearGradient id="ouro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F5C518" />
            <stop offset="100%" stopColor="#C9A227" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold leading-none">{faltam}</span>
        <span className="text-[10px] uppercase tracking-wider text-white/60 mt-1">{faltam === 1 ? "dia" : "dias"}</span>
      </div>
    </div>
  );
}

export function Inicio({ eu }: { eu: Eu }) {
  const [a, setA] = useState<Assinatura | null>(null);
  useEffect(() => {
    api<Assinatura>("/assinatura").then(setA).catch(() => {});
  }, []);

  let titulo = "";
  let texto = "";
  let anel = null;
  if (a) {
    const faltam = Math.max(0, diasEntre(a.hoje, a.fimDoTeste));
    if (a.status === "em_teste") {
      titulo = faltam === 0 ? "Seu teste termina hoje" : `Faltam ${faltam} ${faltam === 1 ? "dia" : "dias"} de teste grátis`;
      texto = a.cancelarNoVencimento
        ? `Você pediu para cancelar. A conta fica aberta até ${diaLongo(a.fimDoTeste)}.`
        : `Seu teste vai até ${diaLongo(a.fimDoTeste)}. Depois, a mensalidade é paga por Pix e o Pix chega por e-mail.`;
      anel = <AnelDias faltam={faltam} total={a.diasTeste} />;
    } else if (a.status === "ativa") {
      titulo = "Assinatura em dia";
      texto = a.cancelarNoVencimento
        ? `Cancelamento agendado: a conta fica aberta até ${diaLongo(a.proximoVencimento)}.`
        : `Próximo vencimento em ${dia(a.proximoVencimento)}. Obrigado por estar com o Vélora!`;
    } else if (a.status === "em_atraso") {
      titulo = "Mensalidade em atraso";
      texto = "Pague pelo Pix na tela Assinatura para não perder o acesso.";
    }
  }

  return (
    <div className="space-y-5 entrar-suave">
      <section className="vidro-marinho rounded-3xl p-6 flex items-center gap-5">
        <div className="flex-1 min-w-0">
          <p className="text-white/70 text-sm">Olá, {primeiroNome(eu.nome)}</p>
          <h1 className="font-titulo text-3xl sm:text-4xl font-semibold leading-tight mt-1">{titulo || "Bem-vinda ao Vélora"}</h1>
          {texto && <p className="text-white/75 text-sm mt-2">{texto}</p>}
          <a href="#/assinatura" className="inline-block mt-4 rounded-full bg-amarelo text-marinho text-sm font-semibold px-4 py-1.5 hover:brightness-105">
            Ver assinatura
          </a>
        </div>
        {anel}
      </section>

      <section>
        <h2 className="font-titulo text-2xl font-semibold mb-3">Chegando em breve</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {EM_BREVE.map((item) => (
            <div key={item.titulo} className="vidro rounded-2xl p-4 flex gap-3">
              <div className="w-10 h-10 rounded-xl bg-marinho/5 flex items-center justify-center shrink-0">
                <item.icone className="w-5 h-5 text-dourado-escuro" />
              </div>
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  {item.titulo}
                  <span className="text-[10px] uppercase tracking-wider rounded-full bg-amarelo/30 px-2 py-0.5">Em breve</span>
                </h3>
                <p className="text-sm text-marinho/65 mt-0.5">{item.texto}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-marinho/60 mt-4">
          Seu endereço reservado: <strong className="text-marinho">{eu.slug}.veloraui.com.br</strong>
        </p>
      </section>
    </div>
  );
}
