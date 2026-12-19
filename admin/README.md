# Painel admin Vélora

Painel dos sócios, seguindo o [plano do painel admin](../docs/painel-admin.md).

- **Fase 1 (Base):** login único com senha e 2FA, sessão protegida, auditoria e Cloudflare Access em produção.
- **Fase 2 (Profissionais):** cadastro, lista com busca e filtros, ficha, anotações internas, suspender/reativar e linha do tempo de status.
- **Fase 3 (Cobrança):** Pix 3 dias antes do vencimento, webhook do Mercado Pago, automações diárias (avisos, atraso, suspensão, cancelamento), e-mails e cobrança manual. No computador, Pix e e-mails são simulados.

- **Telas:** React + TypeScript + Tailwind (Vite), em `src/`
- **API:** Hono no Cloudflare Workers, em `worker/`
- **Banco:** Cloudflare D1, com as tabelas em `migrations/`

## Testar no Mac

Você precisa do **Node.js 20 ou mais novo**. Para conferir, abra o Terminal e digite `node -v`. Se não tiver, baixe a versão LTS em [nodejs.org](https://nodejs.org) e instale.

### Na primeira vez

No Terminal, um comando por vez:

```bash
git clone https://github.com/veloraui/velora.git
cd velora/admin
npm install
cp .dev.vars.example .dev.vars
npm run db:migrar
```

- `npm install` baixa as dependências (leva um ou dois minutos).
- `cp .dev.vars.example .dev.vars` cria as configurações locais: modo de teste e uma chave só para o seu computador.
- `npm run db:migrar` cria o banco D1 local, dentro da pasta `.wrangler/`. Nada vai para a Cloudflare.

### Para rodar

```bash
npm run dev
```

Abra **http://localhost:8787** no navegador. Para parar, volte ao Terminal e aperte `Ctrl + C`.

Uma faixa amarela no topo avisa que é o modo de teste local, em que o Cloudflare Access fica desligado.

### O que testar

1. **Primeiro acesso:** informe um e-mail e uma senha com pelo menos 12 caracteres (misture maiúsculas, minúsculas, números ou símbolos).
2. **2FA:** leia o QR Code com um app autenticador no celular (Google Authenticator, Microsoft Authenticator, 1Password…) e digite o código de 6 dígitos.
3. **Códigos de recuperação:** guarde os 10 códigos. Cada um entra uma vez, no lugar do código do celular.
4. **Sair e entrar de novo** com e-mail, senha e código do app.
5. **Errar 5 vezes seguidas:** o login fica bloqueado por 15 minutos.
6. **Auditoria:** a aba mostra cada entrada, saída, erro e bloqueio, com data no horário de Recife, IP e aparelho.
7. **Profissionais:** cadastre uma profissional (use um CPF válido, por exemplo `529.982.247-25`). Confira as datas do teste, busque por nome ou CPF, escreva uma anotação, suspenda e reative. Cada ação aparece na linha do tempo e na auditoria.
8. **Cobrança (simulada):** na tela **Início**, use o **Simulador de dias** para avançar o calendário. Exemplo com uma profissional cadastrada hoje:
   - avance 7 dias: o Pix é gerado e o e-mail aparece em **E-mails**;
   - na ficha dela, clique em **Simular pagamento**: a conta vira Ativa e o próximo vencimento pula um mês;
   - com outra profissional, avance sem pagar: ela fica Em atraso um dia depois do vencimento e Suspensa no 6º dia;
   - na ficha da suspensa, **Gerar cobrança manual** e **Simular pagamento**: ela volta a ficar Ativa.
9. **Gestão (Fase 4):**
   - **Início** mostra receita recorrente, recebido no mês, conversão do teste, contagem por status e vencimentos dos próximos 7 dias (com o simulador, no dia simulado);
   - **Configurações:** mude o preço ou os prazos e cadastre uma profissional nova para ver o efeito. Teste também **Trocar senha**, **Refazer 2FA** e **Gerar novos códigos**;
   - na ficha: **Estender teste**, **Dar cortesia**, **Agendar cancelamento** e, num Pix pendente, **Marcar como pago**;
   - **Financeiro:** escolha o período e baixe os dois CSV (abrem certo no Excel);
   - **Auditoria:** filtre por período ou ação e baixe o CSV;
   - avance o simulador 120 dias depois de um cancelamento: a conta é excluída de vez e a ficha mostra só "Conta excluída".

O simulador só anda para frente. Para voltar ao dia de hoje, recomece do zero (veja abaixo) e limpe o dia simulado no navegador com `localStorage.clear()` no console, ou use outra janela anônima.

### Recomeçar do zero

Para apagar o banco local e fazer o primeiro acesso de novo:

```bash
rm -rf .wrangler
npm run db:migrar
```

### O app da profissional

O app fica na pasta [`app/`](../app/README.md) e usa este mesmo banco local. Ele roda num segundo Terminal, em http://localhost:8788.

### Ao puxar uma versão nova do código

```bash
git pull
npm install
npm run db:migrar
npm run dev
```

### Mexendo nas telas

`npm run dev` gera as telas uma vez e depois sobe o servidor. Se for mudar as telas e quiser ver na hora, use dois Terminais:

- no primeiro, `npm run dev`;
- no segundo, `npm run dev:telas`, e abra **http://localhost:5173**.

## Outros comandos

| Comando | O que faz |
| --- | --- |
| `npm test` | Roda os testes de senha, 2FA, cifra, códigos de recuperação, CPF, endereço, datas, Pix e webhook |
| `npm run typecheck` | Confere os tipos do TypeScript |
| `npm run build` | Gera as telas em `dist/` |

## Segurança, como foi feito

| Item | Como |
| --- | --- |
| Senha | PBKDF2-SHA256 com 100.000 iterações (o máximo do Workers) e sal aleatório |
| 2FA | TOTP padrão (6 dígitos, 30 s), aceita 30 s de diferença no relógio e não aceita o mesmo código duas vezes |
| Segredo do 2FA | Guardado cifrado com AES-GCM, usando a chave `CHAVE_CRIPTO` |
| Códigos de recuperação | 10, guardados só como hash, cada um vale uma vez |
| Sessão | Cookie `HttpOnly`, `Secure`, `SameSite=Strict` e prefixo `__Host-` (preso a `admin.veloraui.com.br`). Dura 8 horas ou 30 minutos sem uso. O banco guarda só o hash do token |
| Força bruta | 5 erros seguidos bloqueiam o login por 15 minutos |
| CSRF | Toda gravação precisa vir da mesma origem do painel |
| Cloudflare Access | Em produção, a API confere o token do Access em cada chamada e recusa sem ele |
| Auditoria | Só aceita inclusões: gatilhos no banco impedem alterar ou apagar |

## Publicar na Cloudflare (mais tarde)

Ainda não foi feito. Os passos, quando chegar a hora:

1. `npx wrangler login`
2. `npx wrangler d1 create velora-admin` e copiar o `database_id` para o `wrangler.jsonc`
3. `npm run db:migrar:producao`
4. Gerar a chave com `openssl rand -base64 32` e gravar com `npx wrangler secret put CHAVE_CRIPTO`
5. No Zero Trust, criar a aplicação do Access para `admin.veloraui.com.br`, liberando só o e-mail da empresa. Preencher `ACCESS_TEAM_DOMAIN` (ex.: `velora.cloudflareaccess.com`) e `ACCESS_AUD` no `wrangler.jsonc`
6. `npm run deploy` e apontar o domínio `admin.veloraui.com.br` para o Worker
7. **Mercado Pago:** em Suas integrações, criar a aplicação e gravar o Access Token com `npx wrangler secret put MP_ACCESS_TOKEN`. Em Webhooks, apontar para `https://admin.veloraui.com.br/api/webhooks/mercadopago` (evento Pagamentos) e gravar a assinatura secreta com `npx wrangler secret put MP_WEBHOOK_SECRET`
8. **Cloudflare Access:** criar uma regra **Bypass** só para o caminho `/api/webhooks/*`, senão o Mercado Pago não consegue avisar os pagamentos
9. **Resend:** verificar o domínio `veloraui.com.br` e gravar a chave com `npx wrangler secret put RESEND_API_KEY`

Antes de usar com dinheiro de verdade, vale testar com as credenciais de teste do Mercado Pago. A assinatura do webhook segue a documentação atual, mas ainda não foi testada contra o Mercado Pago real.

## Regras da Fase 2

| Regra | Como funciona |
| --- | --- |
| Teste grátis | 10 dias a partir do cadastro, no dia de Recife. O vencimento fica no dia em que o teste acaba (dia âncora) |
| Um teste por CPF | O CPF precisa ter os dígitos verificadores certos. Quem já usou o teste só pode ser cadastrada sem teste, com a primeira mensalidade vencendo no dia |
| Hash do CPF | Guardado com HMAC e a `CHAVE_CRIPTO`, para não ser revertido. Trocar essa chave faz o sistema esquecer quem já usou o teste |
| Endereço | `<endereço>.veloraui.com.br`, de 3 a 40 letras minúsculas, números e hífen, único, sem os nomes reservados (admin, app, www…) |
| Suspender / reativar | Manual e com motivo. Reativar volta ao status de antes da suspensão |
| CPF | Não pode ser editado depois do cadastro |

## Regras da Fase 3

| Quando | O que acontece | E-mail |
| --- | --- | --- |
| 3 dias e 1 dia antes do fim do teste | Aviso | "Seu teste termina em X dias" |
| 3 dias antes do vencimento | Gera o Pix (vale até o fim da carência) | Pix copia e cola e link do QR Code |
| Dia do vencimento, sem pagamento | Lembrete | "Vence hoje" |
| 1 dia depois do vencimento | Em atraso | "5 dias até a suspensão" |
| 6º dia depois do vencimento | Suspensa, Pix expira | "Conta suspensa" |
| 30 dias suspensa | Cancelada, dados guardados por 120 dias | — |
| Pagamento confirmado | Ativa na hora, próximo vencimento um mês depois, no dia âncora | Recibo |
| Suspensa ou cancelada que volta pagando | Ativa na hora, e o dia do pagamento vira o novo dia de vencimento | Recibo |
| Todo dia | Confere no Mercado Pago os Pix pendentes, caso um aviso tenha se perdido | — |

- As automações rodam às 08:00 de Recife (Cron Trigger) e podem rodar de novo sem duplicar Pix nem e-mails.
- Uma conta suspensa não gera Pix sozinha. Para ela voltar, use **Gerar cobrança manual** na ficha.
- O webhook confere a assinatura e sempre consulta o pagamento na API do Mercado Pago (valor e ID da cobrança) antes de dar baixa.

## Regras da Fase 4

| Ação | O que acontece |
| --- | --- |
| Configurações | Preço, dias de teste, carência, antecedência do Pix, dias suspensa até cancelar e retenção. Vale para o que for gerado depois; um Pix já gerado não muda |
| Estender teste | Só Em teste. O fim do teste e o vencimento vão para a nova data, que vira o novo dia de vencimento. Um Pix pendente é cancelado |
| Cortesia | De 1 a 12 meses. O vencimento avança no mesmo dia, a conta fica Ativa e o Pix pendente do período é cancelado |
| Marcar como pago | Num Pix pendente, com motivo. Mesmo efeito de um pagamento, com recibo, e fica marcado como baixa manual |
| Agendar cancelamento | Em teste ou Ativa. Usa até o próximo vencimento e vira Cancelada nesse dia, sem nova cobrança. Dá para desfazer |
| Exclusão definitiva | No fim da retenção: apaga nome, e-mail, CPF, telefone, anotações e e-mails enviados. Ficam o status, as datas, os valores pagos e o hash do CPF (um teste por CPF) |
| Login bloqueado | Manda um aviso para o e-mail da conta admin |
| Trocar senha ou 2FA | Exige a senha atual e encerra as outras sessões. Refazer o 2FA gera novos códigos de recuperação |

## Fica para as próximas fases

- Ver como a profissional (Fase 5, quando o app dela existir).
- Enviar redefinição de senha para a profissional e o pedido de cancelamento feito por ela no app (dependem do app).
- Na exclusão definitiva, apagar também as clientes, agendamentos e arquivos do app da profissional, quando existirem.
- Autocadastro da profissional pelo site, que faz parte do site e do app da profissional.
