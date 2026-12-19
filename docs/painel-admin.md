# Plano do painel admin Vélora

Atualizado em 19/12/2026. Fase atual: **Fases 1, 2 e 3 prontas, Fase 4 (Gestão) em desenvolvimento**, código em [`admin/`](../admin/README.md).

## Resumo

O painel admin é a ferramenta dos sócios para cadastrar profissionais, cobrar a mensalidade de R$ 69,90 via Pix e acompanhar o negócio, em `admin.veloraui.com.br`. Este plano segue o `docs/decisoes.md` e detalha como cada decisão vira tela, regra e tarefa automática.

- **No MVP:** login com 2FA, dashboard, lista e ficha da profissional, financeiro com CSV, configurações, auditoria, “Ver como a profissional” e as automações diárias.
- **Depois do MVP:** comunicados para todas as profissionais e central de suporte.
- **Fora deste plano:** o app da profissional e a página de agendamento, que ainda precisam de planejamento próprio.

Itens marcados com **\[SUPOSIÇÃO\]** são escolhas do plano que o `decisoes.md` não define. As decisões dos sócios sobre os pontos que estavam em aberto estão no fim.

## Acesso dos sócios

O acesso tem duas camadas: o Cloudflare Access bloqueia o domínio inteiro antes de qualquer tela, e o próprio painel pede senha e código 2FA.

1. **Cloudflare Access** na frente de `admin.veloraui.com.br`, liberando só o e-mail da empresa (código de acesso enviado para esse e-mail). A API do admin recusa qualquer requisição sem o token do Access.
2. **Login único do painel:** e-mail da empresa + senha forte + 2FA obrigatório por app autenticador (TOTP). O segredo do 2FA é cadastrado no celular de cada sócio, e 10 códigos de recuperação são gerados no primeiro acesso.
3. **Sessão:** cookie `HttpOnly`, `Secure`, `SameSite=Strict`, válido só no subdomínio admin, expira em 8 horas ou 30 minutos sem uso. **\[SUPOSIÇÃO\]**
4. **Proteção contra força bruta:** após 5 tentativas erradas, bloqueio de 15 minutos e aviso por e-mail aos sócios. **\[SUPOSIÇÃO\]**
5. **Senha** guardada com PBKDF2 (disponível nativamente no Workers), nunca em texto.

**Quem fez o quê:** o login é único também no Cloudflare Access, então a auditoria registra a conta admin, o IP e o aparelho, mas não diz qual sócio agiu. O campo de motivo das ações sensíveis pode levar o nome de quem fez.

## Telas do MVP

São sete telas, todas com a identidade Vélora (Azul Marinho, Dourado, Inter na interface).

| Tela | O que mostra | Ações principais |
| --- | --- | --- |
| Login | E-mail, senha, código 2FA | Entrar, usar código de recuperação |
| Dashboard | Contagem por status (em teste, ativa, em atraso, suspensa, cancelada), receita recorrente (ativas × R$ 69,90), recebido no mês, conversão teste → paga, vencimentos dos próximos 7 dias | Ir direto para a lista filtrada |
| Lista de profissionais | Nome, slug, status, fim do teste ou próximo vencimento, último pagamento | Buscar por nome, e-mail, CPF ou slug; filtrar por status; cadastrar profissional |
| Ficha da profissional | Dados, status, histórico de cobranças, linha do tempo de status, anotações internas | Suspender/reativar, estender teste, dar cortesia, gerar cobrança manual, marcar como pago (com motivo), enviar redefinição de senha, anotar, Ver como a profissional |
| Financeiro | Cobranças por período e status, total recebido por mês | Exportar CSV |
| Configurações | Preço, dias de teste, carência, antecedência da cobrança, retenção, conta do admin | Alterar valores, trocar senha, refazer 2FA |
| Auditoria | Quem, quando, ação, profissional afetada, motivo | Filtrar e exportar |

- **CSV:** separador `;`, vírgula decimal e UTF-8 com BOM, para abrir certo no Excel em português. O total por mês também ajuda no carnê-leão. **\[SUPOSIÇÃO\]**
- **Configurações:** uma mudança de preço vale só para cobranças geradas depois dela. **\[SUPOSIÇÃO\]**
- **Credenciais do Mercado Pago** ficam como segredos do Cloudflare Workers, nunca editáveis na tela.

## Teste grátis, cobrança Pix e ciclo de vida

Toda profissional começa com 10 dias grátis e passa a pagar R$ 69,90 por mês via Pix, sempre no dia em que o teste terminou. Todas as datas usam o fuso `America/Recife`. **\[SUPOSIÇÃO\]**

```mermaid
stateDiagram-v2
    [*] --> EmTeste: cadastro
    EmTeste --> Ativa: pagou
    EmTeste --> EmAtraso: teste acabou sem pagamento
    Ativa --> EmAtraso: vencido
    EmAtraso --> Ativa: pagou na carência
    EmAtraso --> Suspensa: 6º dia
    Suspensa --> Ativa: pagou
    Suspensa --> Cancelada: 30 dias suspensa
    Ativa --> Cancelada: pedido, no fim do período pago
    Cancelada --> Ativa: pagou em até 120 dias
    Cancelada --> Apagada: 120 dias
    EmTeste: Em teste
    EmAtraso: Em atraso
    Apagada: Dados apagados
```

A conta sai de Ativa por falta de pagamento ou por pedido de cancelamento, e volta na hora em que o Pix é confirmado.

### Regras

| Regra | Como funciona |
| --- | --- |
| Teste grátis | 10 dias a partir do cadastro, sem pedir pagamento. Fim do teste = data do cadastro + 10 dias |
| Um teste por CPF | CPF validado pelos dígitos verificadores. Um CPF que já teve teste não ganha outro, mesmo depois da exclusão da conta |
| Dia de vencimento | Guardado como “dia âncora” (1 a 31). Nos meses sem esse dia, vence no último dia do mês e volta ao dia âncora no mês seguinte |
| Geração da cobrança | Pix (QR Code + copia e cola) criado no Mercado Pago 3 dias antes do vencimento e enviado por e-mail **\[SUPOSIÇÃO\]** |
| Validade do Pix | Até o fim da carência, para a mesma cobrança servir durante todo o atraso **\[SUPOSIÇÃO\]** |
| Carência | 5 dias após o vencimento com status Em atraso. No 6º dia, a conta é suspensa |
| Pagamento em atraso | Reativa na hora e o próximo vencimento continua no dia âncora (não muda a data) **\[SUPOSIÇÃO\]** |
| Volta de suspensa ou cancelada | O dia do pagamento vira o novo dia âncora, e o próximo vencimento fica um mês depois (decidido em 19/12/2026) |
| Confirmação | Webhook do Mercado Pago, conferido por assinatura, e o sistema consulta o pagamento na API antes de dar baixa (valor, status aprovado, ID da cobrança) |

### Exemplo

Cadastro em 19/12/2026: teste até 29/12, cobrança enviada em 26/12, vencimento em 29/12, carência até 03/01/2027 e suspensão em 04/01 se não pagar. Os vencimentos seguintes caem em 29/01, 28/02 (fevereiro curto), 29/03 e assim por diante.

### Cancelamento

- **Pela profissional:** ela pede o cancelamento no app. A conta continua Ativa até o fim do período já pago e vira Cancelada no dia do vencimento seguinte, sem gerar nova cobrança.
- **Automático:** depois de 30 dias Suspensa, a conta vira Cancelada.
- **Volta:** nos 120 dias após o cancelamento, ela reativa pagando uma mensalidade e encontra tudo como estava.
- **Suspensa não gera cobrança:** para voltar de Suspensa, paga uma mensalidade só, sem os meses parados.

### Ações manuais da ficha

- **Estender teste:** empurra o fim do teste e recalcula o dia âncora. **\[SUPOSIÇÃO\]**
- **Cortesia:** N meses sem cobrança; o vencimento avança N meses no mesmo dia âncora.
- **Cobrança manual:** gera um Pix fora do calendário, por exemplo para reativar uma conta suspensa.
- **Marcar como pago:** exige motivo e fica na auditoria; serve para pagamento recebido fora do sistema.
- **Suspender/reativar:** manual, com motivo, independente da cobrança.

## Ver como a profissional

O botão abre o app da profissional exatamente como ela vê, em modo somente leitura, numa aba nova com uma faixa de aviso fixa no topo.

1. Na ficha, o sócio clica em **Ver como a profissional** e informa um motivo curto (ex.: “suporte sobre agenda”). **\[SUPOSIÇÃO\]**
2. O admin cria um código de uso único, válido por 60 segundos, e abre `app.veloraui.com.br` com ele. O app troca o código por uma sessão especial de 15 minutos. **\[SUPOSIÇÃO\]**
3. Essa sessão é marcada como “admin vendo” e o **back-end** recusa qualquer gravação (tudo que não for leitura). A trava fica na API, não só na tela.
4. A faixa diz “Você está vendo a conta de \<nome> como admin. Somente leitura.” e tem o botão **Sair**.
5. A auditoria registra início, fim, sócio (e-mail do Access), profissional e motivo.
6. Os Termos de Uso preveem esse acesso para suporte.

- **Modo edição** fica fora do MVP. Se entrar depois, exige confirmação extra e registra cada alteração na auditoria. **\[SUPOSIÇÃO\]**
- **Dependência:** o botão só funciona quando o app da profissional existir. No MVP do admin ele pode nascer desativado.

## Automações diárias

Um Cron Trigger roda uma vez por dia às 08:00 de Recife (11:00 UTC) e cada tarefa pode rodar de novo sem duplicar nada. **\[SUPOSIÇÃO\]**

| Quando (em relação à data) | O que acontece | E-mail para a profissional |
| --- | --- | --- |
| 3 dias e 1 dia antes do fim do teste | Aviso de fim de teste | “Seu teste termina em X dias” |
| 3 dias antes do vencimento | Gera o Pix no Mercado Pago | QR Code + copia e cola |
| Dia do vencimento, sem pagamento | Lembrete | “Vence hoje” |
| 1 dia após o vencimento | Status Em atraso | “Pagamento em atraso, 5 dias até a suspensão” |
| 6 dias após o vencimento | Status Suspensa | “Conta suspensa, pague para reativar” |
| Ao receber o pagamento (webhook, na hora) | Status Ativa | Recibo |
| Todo dia | Confere no Mercado Pago as cobranças ainda pendentes, para o caso de um webhook se perder | Nenhum |
| Todo dia | Apaga de vez as contas que passaram dos 120 dias após o cancelamento | Nenhum |

Os textos e dias dos avisos são **\[SUPOSIÇÃO\]**. Um resumo diário por e-mail para os sócios (pagamentos, novos atrasos, suspensões) é opcional.

## Retenção de 120 dias e LGPD

Depois do cancelamento, a conta fica bloqueada e os dados ficam guardados por 120 dias; no 121º dia são apagados de vez, sem volta.

- **Durante os 120 dias:** ninguém acessa o app, a página de agendamento sai do ar, e a profissional pode voltar pagando, com tudo como estava.
- **Na exclusão:** apaga a profissional, as clientes finais dela, agendamentos, pesquisas, contatos e os arquivos no R2 (logos, fotos). A ficha passa a mostrar só “conta excluída em \<data>”.
- **O que sobra:**
  - um hash do CPF, para manter a regra de um teste por CPF (precisa constar na Política de Privacidade); **\[SUPOSIÇÃO\]**
  - a auditoria e os registros de pagamento sem dados pessoais (valor, data, ID do Mercado Pago), para a contabilidade. **(prazo a confirmar com o contador)**
- **Backups:** o Time Travel do D1 guarda versões anteriores do banco por alguns dias (7 no plano grátis e 30 no pago, a confirmar). A Política de Privacidade precisa dizer que a exclusão nos backups acontece nesse prazo.
- **Isolamento:** toda consulta do app da profissional filtra pelo ID dela no back-end. O admin é o único lugar que enxerga todas as contas.
- **Cartão:** não existe no sistema, já que o pagamento é só Pix.

## Modelo de dados

Sete tabelas no D1 cobrem o admin. Valores em centavos e datas em ISO, para evitar erro de arredondamento e de fuso.

| Tabela | Campos principais |
| --- | --- |
| `profissionais` | id, nome, e-mail, CPF, slug, status, fim\_do\_teste, dia\_ancora, proximo\_vencimento, suspensa\_em, cancelada\_em, apagar\_em |
| `cobrancas` | id, profissional\_id, competência (mês), valor\_centavos, vencimento, status (pendente, paga, expirada, cancelada), id\_pagamento\_mp, pix\_copia\_cola, paga\_em, baixa\_manual, motivo |
| `historico_status` | profissional\_id, de, para, quando, origem (automático, sócio, webhook) |
| `cpfs_com_teste` | hash do CPF, data do primeiro teste |
| `anotacoes` | profissional\_id, texto, autor, quando |
| `auditoria` | quando, e-mail do sócio, ação, profissional\_id, antes, depois, motivo, IP. Só recebe inclusões, nunca alterações |
| `configuracoes` | preço, dias\_teste, dias\_carencia, dias\_antecedencia, dias\_retencao, dados da conta admin (hash da senha, segredo 2FA criptografado, códigos de recuperação) |

O webhook do Mercado Pago grava o ID de cada notificação recebida, para ignorar repetições.

## Fases de entrega

Cinco fases, cada uma termina com algo testável. A ordem põe a cobrança antes do resto porque é dela que vem a receita.

1. **Base:** projeto Workers + Hono + D1, Cloudflare Access no subdomínio, login com senha e 2FA, auditoria gravando. Pronto quando: só os sócios entram.
2. **Profissionais:** cadastro, lista, ficha, anotações, ciclo de vida com o histórico de status. Pronto quando: dá para cadastrar e suspender à mão.
3. **Cobrança:** integração Pix do Mercado Pago, webhook, automações diárias, e-mails. Pronto quando: um teste completo passa por gerar, pagar e reativar no ambiente de testes do Mercado Pago.
4. **Gestão:** dashboard, financeiro com CSV, configurações, ações manuais da ficha, exclusão após 120 dias.
5. **Ver como a profissional:** depois que o app da profissional tiver as primeiras telas.

Antes da fase 3: conta Mercado Pago pessoa física com chave Pix e credenciais de produção, e a conversa com o contador.

## Decisões dos sócios

As oito perguntas que o `decisoes.md` deixava em aberto foram respondidas em 19/12/2026.

| # | Ponto | Decisão |
| --- | --- | --- |
| 1 | Quem cadastra a profissional | As duas formas: ela mesma pelo site e os sócios pelo admin |
| 2 | Fim do teste sem pagamento | Entra na carência de 5 dias, igual a qualquer vencimento |
| 3 | Suspensa → Cancelada | Após 30 dias suspensa. Ela também pode pedir o cancelamento e usa até o fim do período pago |
| 4 | Voltar de Suspensa | Paga uma mensalidade só; suspensa não gera novas cobranças |
| 5 | Voltar após cancelar | Pode, nos 120 dias, pagando uma mensalidade |
| 6 | Login | Único no painel e no Cloudflare Access, sem logins individuais |
| 7 | Registros de pagamento após a exclusão | Guardar sem dados pessoais; prazo a confirmar com o contador |
| 8 | Aviso quando um sócio usa “Ver como” | Não no MVP; fica nos Termos de Uso e na auditoria |

As demais suposições (fuso, horário do cron, 3 dias de antecedência, validade do Pix, tempo de sessão, textos dos e-mails, formato do CSV) estão marcadas no texto e podem mudar sem afetar a estrutura.
