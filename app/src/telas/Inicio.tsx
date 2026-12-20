import { useEffect, useState, type ComponentType } from "react";
import { Check, ChevronRight, Globe, MessageCircleHeart } from "lucide-react";
import { InstalarApp } from "../instalar";
import { api, dia, diaLongo, diasEntre, paraHora, primeiroNome, reais, type Agendamento, type Assinatura, type Eu } from "../api";

type Resumo = {
  hoje: string;
  agoraMin: number;
  itens: Agendamento[];
  proximos: number;
  configuracao: { servicos: number; horarios: number; clientes: number; agendamentos: number };
};

type Icone = ComponentType<{ className?: string }>;
const EM_BREVE: { titulo: string; texto: string; icone: Icone }[] = [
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
  const [r, setR] = useState<Resumo | null>(null);
  useEffect(() => {
    api<Assinatura>("/assinatura").then(setA).catch(() => {});
    api<Resumo>("/resumo").then(setR).catch(() => {});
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

      {r && <PrimeirosPassos c={r.configuracao} />}
      {!eu.somenteLeitura && <InstalarApp dispensavel />}
      {r && <Hoje r={r} />}

      <a href="#/pagina" className="vidro rounded-3xl p-5 flex items-center gap-4 hover:bg-white/80 transition">
        <div className="w-11 h-11 rounded-xl bg-marinho/5 flex items-center justify-center shrink-0">
          <Globe className="w-5 h-5 text-dourado-escuro" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold">Minha página</h2>
          <p className="text-sm text-marinho/65 truncate">
            As clientes agendam sozinhas em <strong className="text-marinho">{eu.slug}.veloraui.com.br</strong>
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-marinho/30" />
      </a>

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
      </section>
    </div>
  );
}

function PrimeirosPassos({ c }: { c: Resumo["configuracao"] }) {
  const passos = [
    { feito: c.servicos > 0, texto: "Cadastre seus serviços", link: "#/servicos" },
    { feito: c.horarios > 0, texto: "Defina seus horários de atendimento", link: "#/horarios" },
    { feito: c.agendamentos > 0, texto: "Marque o primeiro horário", link: "#/agenda" },
    { feito: c.agendamentos > 0, texto: "Deixe sua página com a sua cara e divulgue o link", link: "#/pagina" },
  ];
  if (passos.every((p) => p.feito)) return null;
  return (
    <section className="vidro rounded-3xl p-5">
      <h2 className="font-titulo text-2xl font-semibold mb-3">Primeiros passos</h2>
      <ol className="space-y-2">
        {passos.map((p, i) => (
          <li key={p.texto}>
            <a href={p.link} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition ${p.feito ? "text-marinho/50" : "bg-white/70 hover:bg-white"}`}>
              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${p.feito ? "bg-emerald-100 text-emerald-700" : "bg-marinho text-white"}`}>
                {p.feito ? <Check className="w-4 h-4" /> : i + 1}
              </span>
              <span className={`flex-1 ${p.feito ? "line-through" : "font-medium"}`}>{p.texto}</span>
              {!p.feito && <ChevronRight className="w-4 h-4 text-marinho/30" />}
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Hoje({ r }: { r: Resumo }) {
  if (r.configuracao.agendamentos === 0) return null;
  const ativos = r.itens.filter((a) => a.status !== "faltou");
  const proxima = r.itens.find((a) => a.status === "marcado" && a.fim_min > r.agoraMin);
  return (
    <section className="vidro rounded-3xl p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-titulo text-2xl font-semibold">Hoje</h2>
        <a href="#/agenda" className="text-sm font-medium text-dourado-escuro hover:underline underline-offset-4">
          Ver agenda
        </a>
      </div>
      {r.itens.length === 0 ? (
        <p className="text-sm text-marinho/60">Nada marcado para hoje.{r.proximos ? ` ${r.proximos} ${r.proximos === 1 ? "horário marcado" : "horários marcados"} nos próximos dias.` : ""}</p>
      ) : (
        <>
          <p className="text-sm text-marinho/60 mb-3">
            {ativos.length} {ativos.length === 1 ? "cliente" : "clientes"} · {reais(ativos.reduce((s, a) => s + a.preco_centavos, 0))}
            {proxima ? ` · próxima às ${paraHora(proxima.inicio_min)}` : ""}
          </p>
          <ul className="divide-y divide-marinho/10">
            {r.itens.slice(0, 6).map((a) => (
              <li key={a.id} className={`flex items-center gap-3 py-2 text-sm ${a.status !== "marcado" ? "text-marinho/50" : ""}`}>
                <span className="w-12 font-semibold">{paraHora(a.inicio_min)}</span>
                <span className="flex-1 truncate">
                  {a.cliente_nome} · {a.servico_nome}
                </span>
                {a.status === "concluido" && <Check className="w-4 h-4 text-emerald-600" />}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
