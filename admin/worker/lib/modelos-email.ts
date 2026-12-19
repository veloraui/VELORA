// Textos dos e-mails para as profissionais. [SUPOSIÇÃO do plano: textos e dias podem mudar.]

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const diaBr = (iso: string) => iso.split("-").reverse().join("/");
const reais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2).replace(".", ",")}`;
const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

function moldura(titulo: string, corpo: string): string {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F7F4EC;font-family:Inter,Arial,sans-serif;color:#0B1F3A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#0B1F3A;padding:24px 28px;color:#ffffff;font-family:Georgia,serif;font-size:24px">Vélora</td></tr>
<tr><td style="padding:28px">
<h1 style="font-family:Georgia,serif;font-weight:600;font-size:26px;margin:0 0 16px">${titulo}</h1>
${corpo}
</td></tr>
<tr><td style="padding:16px 28px 24px;font-size:12px;color:#6b7280">Este é um e-mail automático do Vélora. Dúvidas? Responda pelo WhatsApp de suporte.</td></tr>
</table></td></tr></table></body></html>`;
}

const p = (t: string) => `<p style="font-size:15px;line-height:1.6;margin:0 0 14px">${t}</p>`;

function blocoPix(copiaCola: string, link: string | null): string {
  return `<p style="font-size:13px;margin:18px 0 6px;color:#6b7280">Pix copia e cola:</p>
<p style="font-family:monospace;font-size:12px;word-break:break-all;background:#F7F4EC;border-radius:12px;padding:12px;margin:0 0 14px">${esc(copiaCola)}</p>
${link ? `<p style="margin:0 0 14px"><a href="${esc(link)}" style="display:inline-block;background:#0B1F3A;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600">Ver QR Code do Pix</a></p>` : ""}`;
}

const botao = (texto: string, link: string) =>
  `<p style="margin:18px 0"><a href="${esc(link)}" style="display:inline-block;background:#0B1F3A;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600">${esc(texto)}</a></p>`;

type Prof = { nome: string };
type Cob = { valorCentavos: number; vencimento: string; validaAte: string; copiaCola: string; link: string | null };

export const modelos = {
  fimDoTeste(prof: Prof, dias: number, fimDoTeste: string, precoCentavos: number) {
    return {
      assunto: dias === 1 ? "Seu teste grátis termina amanhã" : `Seu teste grátis termina em ${dias} dias`,
      html: moldura(
        dias === 1 ? "Seu teste termina amanhã" : `Seu teste termina em ${dias} dias`,
        p(`Oi, ${esc(primeiroNome(prof.nome))}!`) +
          p(`Seu teste grátis do Vélora vai até <strong>${diaBr(fimDoTeste)}</strong>. Para continuar usando, a mensalidade é de ${reais(precoCentavos)} por mês, paga por Pix.`) +
          p("Vamos mandar o Pix por e-mail alguns dias antes do vencimento. Não precisa fazer nada agora."),
      ),
    };
  },
  cobranca(prof: Prof, c: Cob) {
    return {
      assunto: `Sua mensalidade Vélora vence em ${diaBr(c.vencimento)}`,
      html: moldura(
        "Sua mensalidade chegou",
        p(`Oi, ${esc(primeiroNome(prof.nome))}!`) +
          p(`A mensalidade de <strong>${reais(c.valorCentavos)}</strong> vence em <strong>${diaBr(c.vencimento)}</strong>. É só pagar pelo Pix abaixo, no app do seu banco.`) +
          blocoPix(c.copiaCola, c.link) +
          p(`O Pix vale até ${diaBr(c.validaAte)}. Assim que o pagamento cair, você recebe o recibo por aqui.`),
      ),
    };
  },
  venceHoje(prof: Prof, c: Cob) {
    return {
      assunto: "Sua mensalidade Vélora vence hoje",
      html: moldura(
        "Vence hoje",
        p(`Oi, ${esc(primeiroNome(prof.nome))}! Sua mensalidade de ${reais(c.valorCentavos)} vence hoje.`) +
          blocoPix(c.copiaCola, c.link) +
          p("Se já pagou, pode ignorar este e-mail."),
      ),
    };
  },
  emAtraso(prof: Prof, c: Cob, diasAteSuspensao: number) {
    return {
      assunto: "Pagamento em atraso: sua conta Vélora",
      html: moldura(
        "Pagamento em atraso",
        p(`Oi, ${esc(primeiroNome(prof.nome))}. Não recebemos o pagamento da mensalidade que venceu em ${diaBr(c.vencimento)}.`) +
          p(`Você ainda tem <strong>${diasAteSuspensao} ${diasAteSuspensao === 1 ? "dia" : "dias"}</strong> antes da suspensão da conta. O mesmo Pix continua valendo:`) +
          blocoPix(c.copiaCola, c.link),
      ),
    };
  },
  suspensa(prof: Prof) {
    return {
      assunto: "Sua conta Vélora foi suspensa",
      html: moldura(
        "Conta suspensa",
        p(`Oi, ${esc(primeiroNome(prof.nome))}. Como a mensalidade não foi paga, sua conta foi suspensa: o app e a página de agendamento estão fora do ar.`) +
          p("Seus dados continuam guardados. Para reativar, entre no app e pague pela tela <strong>Minha assinatura</strong>. A conta volta na hora em que o Pix cair."),
      ),
    };
  },
  recibo(prof: Prof, valorCentavos: number, competencia: string, pagaEm: string, proximoVencimento: string) {
    return {
      assunto: "Recebemos seu pagamento. Obrigado!",
      html: moldura(
        "Pagamento recebido",
        p(`Oi, ${esc(primeiroNome(prof.nome))}! Recebemos ${reais(valorCentavos)} referente a ${competencia.split("-").reverse().join("/")}, em ${diaBr(pagaEm)}.`) +
          p(`Sua conta está ativa. O próximo vencimento é ${diaBr(proximoVencimento)}.`),
      ),
    };
  },
  boasVindas(prof: Prof, fimDoTeste: string | null, urlApp: string) {
    return {
      assunto: "Bem-vinda ao Vélora!",
      html: moldura(
        "Sua conta está pronta",
        p(`Oi, ${esc(primeiroNome(prof.nome))}! Que bom ter você no Vélora.`) +
          (fimDoTeste
            ? p(`Seu teste grátis vai até <strong>${diaBr(fimDoTeste)}</strong>. Aproveite para conhecer tudo, sem pagar nada até lá.`)
            : p("Para começar a usar, pague a primeira mensalidade pela tela <strong>Minha assinatura</strong>.")) +
          botao("Abrir o Vélora", urlApp),
      ),
    };
  },
  redefinirSenha(prof: Prof, link: string, criarSenha: boolean, horas: number) {
    const validade = horas >= 24 ? `${Math.round(horas / 24)} ${Math.round(horas / 24) === 1 ? "dia" : "dias"}` : `${horas} ${horas === 1 ? "hora" : "horas"}`;
    return {
      assunto: criarSenha ? "Crie sua senha do Vélora" : "Redefinir sua senha do Vélora",
      html: moldura(
        criarSenha ? "Crie sua senha" : "Redefinir senha",
        p(`Oi, ${esc(primeiroNome(prof.nome))}!`) +
          p(criarSenha ? "Use o botão abaixo para criar a senha de acesso ao app Vélora." : "Recebemos um pedido para trocar a senha do seu app Vélora. Use o botão abaixo para escolher uma nova.") +
          botao(criarSenha ? "Criar senha" : "Escolher nova senha", link) +
          p(`O link vale por ${validade} e só pode ser usado uma vez. Se não foi você que pediu, pode ignorar este e-mail: sua senha continua a mesma.`),
      ),
    };
  },
  loginBloqueado(ate: string, ip: string) {
    const hora = new Date(ate).toLocaleTimeString("pt-BR", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit" });
    return {
      assunto: "Login do painel admin bloqueado",
      html: moldura(
        "Login bloqueado por 15 minutos",
        p(`Houve 5 tentativas erradas seguidas de entrar no painel admin da Vélora. O login fica bloqueado até as <strong>${esc(hora)}</strong> (horário de Recife).`) +
          p(`IP da última tentativa: ${esc(ip)}.`) +
          p("Se não foi um de vocês, troquem a senha em Configurações assim que o bloqueio acabar."),
      ),
    };
  },
};
