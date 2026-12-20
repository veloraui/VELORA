# Plano do app da profissional Vélora

Atualizado em 19/12/2026. Fase atual: **Fases A a E prontas**, código em [`app/`](../app/README.md).

O app é o que cada profissional usa no dia a dia, em `app.veloraui.com.br`, pensado primeiro para o celular e instalável como PWA. Usa a mesma tecnologia, o mesmo visual e o **mesmo banco** do painel admin.

## Fases

| Fase | O que entra |
| --- | --- |
| **A. Conta e assinatura** | Cadastro com teste grátis (um por CPF), WhatsApp obrigatório, login com e-mail e senha ou Google, esqueci a senha, Minha assinatura (Pix, pagamentos, cancelamento), Meus dados |
| **B. Agenda** | Serviços (nome, duração, preço), horários de atendimento com folgas e pausas, clientes, agenda do dia e da semana |
| C. Minha página | Logo, cores e endereço `<slug>.veloraui.com.br`, e a página pública onde a cliente final agenda sozinha |
| D. Pesquisas e contatos | Pesquisa de satisfação depois do atendimento e lista de contatos |
| E. Ver como e PWA | "Ver como a profissional" (Fase 5 do admin) e instalação no celular |

O Pix das clientes para a profissional (Mercado Pago da própria profissional) fica para a etapa de pagamentos.

## Decisões (19/12/2026)

- Login também com a conta Google. O WhatsApp é **sempre** obrigatório: no cadastro, ao entrar pelo Google e para contas antigas sem ele (o app pede antes de continuar). O cadastro pelo admin também passou a exigir.
- Entrar com Google num e-mail que já tem conta liga as duas (o Google confirma o e-mail).
- Conta **Em atraso** usa o app normalmente, com uma faixa de aviso. Conta **Suspensa** ou **Cancelada** (nos 120 dias) só vê a tela de assinatura, para pagar e voltar. **\[SUPOSIÇÃO\]**
- CPF que já usou o teste pode criar conta sem teste, pagando a primeira mensalidade na hora (igual ao admin).
- O endereço da página é criado a partir do nome e pode ser trocado na Fase C.
- Ela mesma gera o Pix nos 7 dias antes do vencimento, ou a qualquer momento se estiver em atraso, suspensa ou cancelada. **\[SUPOSIÇÃO\]**
- Senha do app: 8 caracteres ou mais, com letras e números. Sessão de 30 dias. **\[SUPOSIÇÃO\]**

### Agenda (Fase B, 19/12/2026)

- Horários de 15 em 15 minutos. Um serviço só aparece como livre se couber inteiro antes da pausa ou do fim do dia. **\[SUPOSIÇÃO\]**
- Fora do horário de atendimento ou em dia de folga, dá para marcar como **encaixe**, com confirmação. Em cima de outro horário, nunca.
- Folga marcada não desmarca ninguém: o app avisa quantos horários já existem nesses dias, e ela remarca ou cancela.
- Toda cliente tem WhatsApp obrigatório, sem repetir na mesma conta. Ao marcar com uma "nova" cliente cujo WhatsApp já existe, o app usa a ficha que já existe.
- Confirmação e lembrete pelo WhatsApp por enquanto são um botão que abre o WhatsApp dela com a mensagem pronta. O envio automático fica para a API oficial da Meta.
- Serviço não é apagado, só desativado, para o histórico continuar certo. O agendamento guarda nome e preço do serviço do dia em que foi marcado.
- Conta suspensa ou cancelada não acessa a agenda (a trava fica na API).
- Na exclusão após 120 dias, clientes, agendamentos, serviços, horários e folgas são apagados de vez.

### Minha página e agendamento online (Fase C, 19/12/2026)

- A cliente final entra com a conta Google e sempre informa o WhatsApp. A conta dela é a mesma para todas as profissionais do Vélora.
- A ficha da cliente na agenda é ligada à conta pelo WhatsApp: se a profissional já tinha a cliente cadastrada, usa a mesma ficha.
- Padrões: antecedência mínima de 2 horas, agenda aberta 30 dias à frente, cancelar pela página até 12 horas antes. A profissional muda tudo em Minha página. **\[SUPOSIÇÃO\]**
- Cada cliente pode ter até 3 horários marcados ao mesmo tempo com a mesma profissional, para ninguém lotar a agenda de brincadeira. **\[SUPOSIÇÃO\]**
- Horário marcado pela página entra direto como marcado (sem a profissional aprovar). Encaixe fora do horário só pela profissional. **\[SUPOSIÇÃO\]**
- Remarcar pela página não existe: a cliente cancela e marca de novo, ou fala no WhatsApp.
- Conta suspensa ou cancelada: a página mostra "não disponível", sem serviços e sem WhatsApp. Página pausada ou sem serviços/horários: mostra só o botão do WhatsApp.
- Trocar o endereço faz o link antigo parar de funcionar (a tela avisa).
- Foto ou logo: o celular reduz para 400 px antes de enviar, e fica guardada no banco (sem armazenamento de arquivos por enquanto).
- Aviso para a profissional quando chega um agendamento novo (e-mail ou WhatsApp) fica para depois.

### Ver como e app no celular (Fase E, 19/12/2026)

- O admin pede um motivo, cria um código de uso único (60 segundos) e abre o app numa aba nova. O app troca o código por uma sessão **somente leitura** de 15 minutos, sem renovar. A API recusa qualquer gravação nessa sessão.
- A auditoria registra o início (com o motivo) e o fim, quando o sócio clica em Sair. Se a sessão só expirar, fica registrado só o início.
- O app é instalável (PWA): ícone na tela inicial, tela cheia e atalhos para Agenda e Clientes. Sem internet, abre a última versão das telas, mas nunca guarda dados das clientes no aparelho.
- Notificações no celular (push) ficam para depois.

### Pesquisas e contatos (Fase D, 19/12/2026)

- A pesquisa vai pelo WhatsApp, com um botão depois de marcar Atendida (sem envio automático). Uma por atendimento, vale 30 dias, e a cliente responde sem entrar (o link é a chave). **\[SUPOSIÇÃO\]**
- Nota de 1 a 5 estrelas e comentário opcional. O comentário só aparece na página se a cliente permitir **e** a profissional escolher, e só com o primeiro nome.
- A nota média na página pública conta todas as respostas, não só as escolhidas.
- Cliente "sumida": sem atendimento há mais de 60 dias e sem nada marcado. **\[SUPOSIÇÃO\]**
- A exportação (CSV que abre no Excel) fica bloqueada no "Ver como", para o admin não levar os contatos das clientes.

## Pendências

- [x] Termos de Uso e Política de Privacidade no app (`#/termos` e `#/privacidade`). Faltam o nome e o CPF do responsável e os e-mails, em `app/src/telas/Legal.tsx`, e a revisão jurídica
- [ ] Chaves do Google Cloud para o login com Google de verdade
