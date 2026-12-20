import type { ReactNode } from "react";

// Termos de Uso e Política de Privacidade do Vélora (projeto de pessoa física, sem CNPJ).
// Para atualizar os dados do responsável, mude só as constantes abaixo.
export const RESPONSAVEL = {
  nome: "[NOME COMPLETO]",
  cpf: "[CPF]",
  emailSuporte: "suporte@veloraui.com.br",
  emailPrivacidade: "privacidade@veloraui.com.br",
  encarregado: "[NOME DO ENCARREGADO]",
  foro: "Recife/PE",
  versao: "20/12/2026",
};

function Pagina({ titulo, voltar, children }: { titulo: string; voltar: string; children: ReactNode }) {
  return (
    <div className="min-h-screen px-4 py-8">
      <article className="vidro !bg-white/85 mx-auto max-w-3xl rounded-3xl p-6 sm:p-10 entrar-suave text-[15px] leading-relaxed">
        <a href={voltar} className="text-sm text-marinho/60 hover:text-marinho">
          ← Voltar
        </a>
        <h1 className="font-titulo text-4xl font-semibold mt-3">{titulo}</h1>
        <p className="text-sm text-marinho/55 mb-6">Versão de {RESPONSAVEL.versao}</p>
        <div className="space-y-4 [&_h2]:font-titulo [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:pt-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_table]:w-full [&_table]:text-sm [&_th]:text-left [&_th]:py-1.5 [&_th]:pr-3 [&_td]:py-1.5 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-b [&_tr]:border-marinho/10">
          {children}
        </div>
      </article>
    </div>
  );
}

export function Termos({ voltar }: { voltar: string }) {
  const r = RESPONSAVEL;
  return (
    <Pagina titulo="Termos de Uso" voltar={voltar}>
      <p>
        O Vélora é uma plataforma de agenda, clientes e página de agendamento online para profissionais de beleza, oferecida por {r.nome}, pessoa física, CPF{" "}
        {r.cpf} ("Vélora"). Ao criar a conta, a profissional ("Usuária") aceita estes Termos e a{" "}
        <a href="#/privacidade" className="underline">
          Política de Privacidade
        </a>
        .
      </p>

      <h2>1. Definições</h2>
      <ul>
        <li>
          <strong>Usuária:</strong> a profissional que assina o Vélora e usa o app em app.veloraui.com.br.
        </li>
        <li>
          <strong>Cliente final:</strong> a pessoa que agenda com a Usuária, pela página dela ou pelo próprio app.
        </li>
        <li>
          <strong>Página:</strong> o endereço público da Usuária, no formato seunome.veloraui.com.br.
        </li>
      </ul>

      <h2>2. Cadastro</h2>
      <ol>
        <li>A Usuária informa nome, e-mail, CPF e WhatsApp, e entra com e-mail e senha ou com a conta Google.</li>
        <li>Os dados precisam ser verdadeiros. O WhatsApp é obrigatório, porque é por ele que o Vélora e as clientes falam com a Usuária.</li>
        <li>Cada CPF tem direito a um único período de teste grátis.</li>
        <li>A Usuária é responsável por guardar a senha e por tudo o que for feito na conta dela.</li>
      </ol>

      <h2>3. Teste grátis e assinatura</h2>
      <ol>
        <li>A conta nova tem um período de teste grátis, com todos os recursos, pelo número de dias mostrado no cadastro.</li>
        <li>
          Depois do teste, o uso é por assinatura mensal, no valor mostrado no cadastro e na tela Assinatura. O vencimento é todo mês no dia em que o teste
          acabou.
        </li>
        <li>O pagamento é por Pix, gerado no app ou enviado por e-mail alguns dias antes do vencimento.</li>
        <li>O Vélora pode mudar o preço com aviso de pelo menos 30 dias. O novo valor vale a partir do vencimento seguinte ao aviso.</li>
      </ol>

      <h2>4. Atraso, suspensão e cancelamento</h2>
      <ol>
        <li>
          <strong>Atraso:</strong> sem pagamento no vencimento, a conta fica Em atraso e continua funcionando por 5 dias de carência.
        </li>
        <li>
          <strong>Suspensão:</strong> depois da carência, a conta é suspensa. A Usuária só acessa a tela Assinatura, e a página deixa de aceitar agendamentos.
          Ela volta pagando uma mensalidade, e o vencimento passa a ser o dia desse pagamento.
        </li>
        <li>
          <strong>Cancelamento automático:</strong> a conta suspensa por 30 dias é cancelada.
        </li>
        <li>
          <strong>Cancelamento pela Usuária:</strong> a qualquer momento, em Assinatura. Ela usa o Vélora até o fim do período pago e não há cobrança depois.
          Não há reembolso proporcional do mês em curso.
        </li>
        <li>
          <strong>Volta depois de cancelar:</strong> nos 120 dias seguintes ao cancelamento, a Usuária pode voltar pagando uma mensalidade, com os dados como
          estavam.
        </li>
      </ol>

      <h2>5. Exclusão dos dados</h2>
      <p>
        Depois de 120 dias do cancelamento, os dados da conta, das clientes, da agenda e da página são apagados de vez. Ficam só os registros de pagamento, sem
        dados pessoais, pelo prazo exigido pela lei fiscal.
      </p>

      <h2>6. Página e agendamento online</h2>
      <ol>
        <li>
          A Usuária escolhe o endereço, a foto ou logo, os textos e as regras da página: antecedência mínima, até quantos dias a agenda abre e até quando a
          cliente pode cancelar.
        </li>
        <li>
          A Usuária garante que tem direito de usar a foto, o logo e os textos que publica. Conteúdo ilegal, ofensivo ou enganoso pode ser retirado pelo Vélora.
        </li>
        <li>Um endereço reservado ou já usado não pode ser escolhido. Quando a Usuária troca o endereço, o antigo deixa de funcionar.</li>
        <li>Os horários marcados pela página entram direto na agenda. A Usuária é quem atende, cobra e responde à cliente final pelo serviço prestado.</li>
      </ol>

      <h2>7. Clientes finais e avaliações</h2>
      <ol>
        <li>A cliente final entra com a conta Google e informa o WhatsApp para agendar. Ela pode ter até 3 horários marcados ao mesmo tempo com a mesma Usuária.</li>
        <li>
          A Usuária só pode usar os contatos das clientes para o atendimento e para falar com elas sobre os serviços dela. É proibido vender ou repassar esses
          dados, ou mandar mensagens em massa a quem não quer recebê-las.
        </li>
        <li>
          As avaliações são da cliente. A Usuária escolhe quais comentários aparecem na página, entre os que a cliente permitiu publicar, mas não pode alterar o
          texto nem a nota.
        </li>
      </ol>

      <h2>8. Acesso do suporte (Ver como)</h2>
      <p>
        Para resolver um pedido de suporte, a equipe do Vélora pode abrir a conta da Usuária em modo somente leitura, por até 15 minutos de cada vez. Nesse modo
        nada pode ser alterado e os contatos das clientes não podem ser exportados. Cada acesso fica registrado com data, hora, quem acessou e o motivo.
      </p>

      <h2>9. Disponibilidade e responsabilidades</h2>
      <ol>
        <li>
          O Vélora trabalha para manter o serviço no ar, mas pode haver paradas para manutenção ou por falhas de terceiros (internet, Google, Mercado Pago,
          WhatsApp).
        </li>
        <li>O Vélora não responde por atendimentos, cobranças ou conflitos entre a Usuária e as clientes finais.</li>
        <li>A responsabilidade do Vélora, em qualquer caso, fica limitada ao valor pago pela Usuária nos últimos 12 meses.</li>
      </ol>

      <h2>10. Mudanças, contato e foro</h2>
      <ol>
        <li>Estes Termos podem mudar. Mudanças importantes são avisadas por e-mail ou no app com pelo menos 15 dias de antecedência.</li>
        <li>
          Suporte: <a href={`mailto:${r.emailSuporte}`}>{r.emailSuporte}</a>.
        </li>
        <li>Vale a lei brasileira. Fica eleito o foro de {r.foro}, sem prejuízo do foro do domicílio do consumidor.</li>
      </ol>
    </Pagina>
  );
}

export function Privacidade({ voltar }: { voltar: string }) {
  const r = RESPONSAVEL;
  return (
    <Pagina titulo="Política de Privacidade" voltar={voltar}>
      <p>
        Esta Política explica como o Vélora, de {r.nome} (pessoa física, CPF {r.cpf}), trata dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei
        13.709/2018, LGPD).
      </p>

      <h2>Quem decide sobre os dados</h2>
      <ul>
        <li>
          <strong>Dados da Usuária:</strong> o Vélora é o controlador.
        </li>
        <li>
          <strong>Dados das clientes finais na agenda da Usuária:</strong> a Usuária é a controladora e o Vélora é o operador, que guarda e processa esses dados
          em nome dela.
        </li>
        <li>
          <strong>Conta da cliente final no Vélora</strong> (login Google e WhatsApp, usada em todas as páginas): o Vélora é o controlador.
        </li>
      </ul>

      <h2>Dados tratados</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>De quem</th>
              <th>Dados</th>
              <th>Para quê</th>
              <th>Base legal</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Usuária</td>
              <td>Nome, e-mail, CPF, WhatsApp, senha (guardada só como código irreversível)</td>
              <td>Criar e proteger a conta, um teste por CPF, avisos</td>
              <td>Execução de contrato (art. 7º, V)</td>
            </tr>
            <tr>
              <td>Usuária</td>
              <td>Pagamentos, Pix, vencimentos</td>
              <td>Cobrar a assinatura, contabilidade</td>
              <td>Execução de contrato e obrigação legal (art. 7º, II e V)</td>
            </tr>
            <tr>
              <td>Usuária</td>
              <td>Acessos (data, IP, aparelho) e registro de auditoria</td>
              <td>Segurança e prevenção de fraude</td>
              <td>Legítimo interesse (art. 7º, IX)</td>
            </tr>
            <tr>
              <td>Cliente final</td>
              <td>Nome, e-mail e identificador do Google, WhatsApp</td>
              <td>Entrar e agendar pela página</td>
              <td>Execução de contrato (art. 7º, V)</td>
            </tr>
            <tr>
              <td>Cliente final</td>
              <td>Horários, serviços, observações, aniversário</td>
              <td>Agenda e atendimento da Usuária</td>
              <td>Por conta da Usuária, como controladora</td>
            </tr>
            <tr>
              <td>Cliente final</td>
              <td>Nota e comentário da pesquisa</td>
              <td>Mostrar a satisfação à Usuária e, se a cliente permitir, na página</td>
              <td>Consentimento para publicar (art. 7º, I)</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>O CPF fica guardado de forma cifrada. O Vélora não vende dados pessoais e não usa dados das clientes finais para publicidade.</p>

      <h2>Com quem os dados são compartilhados</h2>
      <ul>
        <li>
          <strong>Cloudflare:</strong> hospedagem do app, das páginas e do banco de dados.
        </li>
        <li>
          <strong>Mercado Pago:</strong> gerar e confirmar o Pix da assinatura.
        </li>
        <li>
          <strong>Resend:</strong> enviar os e-mails do Vélora.
        </li>
        <li>
          <strong>Google:</strong> login com a conta Google (só nome, e-mail e identificador).
        </li>
        <li>
          <strong>WhatsApp (Meta):</strong> as mensagens são abertas no WhatsApp da própria pessoa; o Vélora não envia nada sozinho.
        </li>
      </ul>
      <p>
        Alguns desses serviços guardam dados fora do Brasil, com as garantias da LGPD para transferência internacional (art. 33). Os dados também podem ser
        entregues a autoridades quando a lei exigir.
      </p>

      <h2>Cookies</h2>
      <p>
        O Vélora usa só cookies necessários: o da sessão (fica conectado por até 30 dias para a Usuária e 90 dias para a cliente final) e os do login com
        Google. Não há cookies de publicidade nem de rastreamento.
      </p>

      <h2>Por quanto tempo os dados ficam guardados</h2>
      <ul>
        <li>
          <strong>Conta ativa:</strong> enquanto a assinatura existir.
        </li>
        <li>
          <strong>Depois do cancelamento:</strong> 120 dias, para a Usuária poder voltar. Depois disso, tudo é apagado de vez, inclusive as clientes, a agenda, a
          página e as avaliações.
        </li>
        <li>
          <strong>Registros de pagamento:</strong> ficam sem dados pessoais pelo prazo da lei fiscal.
        </li>
        <li>
          <strong>Link de pesquisa:</strong> vale 30 dias.
        </li>
      </ul>

      <h2>Direitos de quem tem dados no Vélora</h2>
      <p>
        A pessoa pode pedir para confirmar, ver, corrigir, levar ou apagar os dados, e revogar um consentimento (art. 18 da LGPD). A cliente final que quer mexer
        nos dados de uma agenda específica deve falar primeiro com a profissional, que é a controladora. O Vélora responde em até 15 dias.
      </p>

      <h2>Segurança</h2>
      <p>
        Senhas e códigos de acesso ficam guardados só como códigos irreversíveis, o CPF fica cifrado, e cada profissional só enxerga os dados dela. Os acessos do
        suporte ficam registrados.
      </p>

      <h2>Contato do encarregado (DPO)</h2>
      <p>
        {r.encarregado}, <a href={`mailto:${r.emailPrivacidade}`}>{r.emailPrivacidade}</a>. Também é possível reclamar à Autoridade Nacional de Proteção de
        Dados (ANPD).
      </p>
    </Pagina>
  );
}
