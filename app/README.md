# App da profissional Vélora

O app que cada profissional usa no celular, em `app.veloraui.com.br`. Segue o [plano do app](../docs/app-profissional.md).

- **Fase A (Conta e assinatura):** cadastro com 10 dias grátis (um teste por CPF), WhatsApp obrigatório, login com e-mail e senha ou com o Google, esqueci a senha, tela Minha assinatura (Pix, pagamentos e pedido de cancelamento) e Meus dados.
- **Fase B (Agenda):** serviços (duração e preço), horários de atendimento com pausas, folgas, clientes (ficha com histórico e WhatsApp) e agenda do dia e da semana, com horários livres, encaixe, remarcar, cancelar, atendida e faltou.

- **Telas:** React + TypeScript + Tailwind (Vite), em `src/`
- **API:** Hono no Cloudflare Workers, em `worker/`
- **Banco:** o **mesmo** D1 do painel admin. As tabelas ficam em `admin/migrations`, e as regras de cobrança, Pix e e-mail são as mesmas do admin (`admin/worker/lib`).

## Testar no Mac

O app e o admin rodam juntos, cada um numa janela do Terminal, usando o mesmo banco local. Faça primeiro o passo a passo do [admin](../admin/README.md), se ainda não fez.

### Na primeira vez

No Terminal, um comando por vez (a partir da pasta `velora`):

```bash
git pull
cd admin
npm install
npm run db:migrar
cd ../app
npm install
cp .dev.vars.example .dev.vars
```

### Ao puxar uma versão nova do código

Sempre atualize o banco (vale para o app e para o admin):

```bash
git pull
npm install
npm run db:migrar
npm run dev
```

Se aparecer "O banco local está desatualizado", é este `npm run db:migrar` que falta.

### Para rodar

Abra **dois** Terminais:

- no primeiro, `cd velora/admin` e `npm run dev` (admin em **http://localhost:8787**);
- no segundo, `cd velora/app` e `npm run dev` (app em **http://localhost:8788**).

Para parar, aperte `Ctrl + C` em cada Terminal. Para ver o app como no celular, no Chrome aperte `Cmd + Option + I` e clique no ícone de celular.

### O que testar

1. **Criar conta:** em **Teste 10 dias grátis**, preencha nome, e-mail, WhatsApp (celular com DDD), CPF (use `529.982.247-25` ou `111.444.777-35`) e uma senha com letras e números. Você entra direto no Início, com os dias de teste.
2. **No admin:** a profissional aparece na lista, "pelo site", com o e-mail de boas-vindas em **E-mails**.
3. **Entrar com Google:** no computador o Google é de mentira. Clique em **Entrar com Google**, digite qualquer e-mail e nome, e complete com WhatsApp e CPF. Se o e-mail já tiver conta, você entra nela e a conta Google fica ligada.
4. **Um teste por CPF:** criar conta com um CPF que já tem conta mostra um aviso. Um CPF cuja conta já foi excluída (120 dias depois do cancelamento, dá para testar com o simulador) não ganha outro teste: o app oferece criar a conta sem teste, pagando na hora.
5. **Esqueci a senha:** peça o link. No computador o e-mail não sai, então a tela mostra **abrir o link**. O link vale 1 hora e uma vez só.
6. **Botão do admin:** na ficha de uma profissional cadastrada pelos sócios, clique em **Enviar link para criar senha**. A janela mostra o link de teste: abra, crie a senha e entre no app.
7. **Assinatura:** no admin, use o **Simulador de dias** até 3 dias antes do fim do teste. No app, recarregue: o Pix aparece em **Assinatura**, com QR Code e copia e cola. Clique em **Simular pagamento**: a conta fica Ativa.
8. **Atraso e suspensão:** avance o simulador sem pagar. No app aparece a faixa de atraso, e depois de suspensa ela só vê a tela de assinatura, com o botão para gerar o Pix e voltar.
9. **Cancelar:** em **Assinatura**, **Cancelar assinatura**. Ela continua usando até o vencimento e pode desfazer com **Quero continuar no Vélora**. O pedido aparece na ficha e na auditoria do admin.
10. **Meus dados:** troque o nome, o WhatsApp e a senha.

**Agenda (Fase B)**, depois de `npm run db:migrar`:

11. **Início:** aparecem os Primeiros passos. Siga na ordem.
12. **Conta → Serviços:** cadastre, por exemplo, Corte (1h, 80,00) e Escova (45 min, 50,00).
13. **Conta → Horários:** use a sugestão (segunda a sábado, 9h às 18h, pausa das 12h às 13h) ou monte a sua e salve. Marque uma folga, por exemplo no Natal.
14. **Agenda → Marcar:** busque uma cliente ou cadastre uma nova (nome e WhatsApp), escolha o serviço e toque num dos horários livres. No fim, o botão verde abre o WhatsApp com a mensagem de confirmação pronta.
15. **Espaços livres:** no dia, os espaços sem cliente aparecem tracejados. Toque num deles para marcar ali.
16. **Encaixe:** tente marcar fora do horário (na pausa, por exemplo). O app pergunta se quer marcar mesmo assim. Em cima de outro horário ele não deixa.
17. **Toque num horário marcado:** Confirmar pelo WhatsApp, Atendida, Faltou, Remarcar ou Cancelar.
18. **Clientes:** busque por nome ou WhatsApp e abra a ficha: atendimentos, total gasto, faltas, aniversário e histórico.
19. **Semana:** o botão Semana mostra os 7 dias de uma vez.

O app usa o mesmo "hoje" que o simulador de dias do admin.

### Fase C: Minha página e agendamento pela cliente

20. **Conta → Minha página:** coloque foto ou logo, nome, um texto curto, endereço, Instagram e escolha a cor. Dá para trocar o endereço (`seunome.veloraui.com.br`) e as regras: antecedência mínima, quantos dias a agenda abre e até quando a cliente pode cancelar. Salve.
21. **Ver como cliente:** o botão amarelo abre a página que a cliente vê. No computador ela fica em `http://localhost:8788/#/p/<endereço>`.
22. **Agendar como cliente:** escolha serviço, dia e horário. Para confirmar, **Entrar com Google** (de mentira no computador), informe o WhatsApp e confirme.
23. **Na agenda da profissional:** o horário aparece com "Marcado pela cliente na sua página", e a cliente entra em **Clientes** (se o WhatsApp já existia, usa a mesma ficha).
24. **Seus horários:** de volta à página, a cliente vê os horários dela e pode cancelar dentro do prazo. A profissional vê "Cancelado pela cliente".
25. **Pausar:** desmarque **Aceitar agendamentos pela página**. A página continua no ar só com o botão do WhatsApp.

### Fase E: Ver como e app no celular

26. **Ver como (admin):** na ficha de uma profissional, **Ver como a profissional**, escreva o motivo e **Abrir o app**. Abre uma aba com o app dela e uma faixa azul no topo. Nada pode ser alterado (a API recusa), e a sessão acaba em 15 minutos ou no **Sair** da faixa. Início e fim ficam na **Auditoria**.
27. **Instalar no celular:** em **Conta**, o cartão **Instale o Vélora no celular** mostra como instalar (no iPhone, Compartilhar → Adicionar à Tela de Início; no Android, o botão Instalar). No computador, o Chrome mostra o ícone de instalar na barra de endereço.

### Fase D: pesquisas e contatos

28. **Pedir avaliação:** na Agenda, toque num horário e marque **Atendida**. A janela oferece **Pedir avaliação pelo WhatsApp**, que abre o WhatsApp da cliente com o link pronto.
29. **Responder como cliente:** abra o link. A cliente escolhe de 1 a 5 estrelas, pode comentar e decidir se o comentário aparece na página. Não precisa entrar com o Google.
30. **Clientes → Avaliações:** nota média, quantas de cada nota e os comentários. Marque **Mostrar na minha página** nos que a cliente permitiu: eles aparecem na página pública, com a nota média no topo.
31. **Contatos:** em Clientes, os filtros **Aniversariantes do mês**, **Sumidas há 60 dias** e **Novas** mostram um botão verde com uma mensagem pronta no WhatsApp. **Exportar contatos (Excel)** baixa a lista completa.

## Login com Google de verdade

Sem as chaves, no computador o Google é simulado e em produção o botão some. Para ligar:

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie um projeto e, em **Credenciais**, um **ID do cliente OAuth** do tipo **Aplicativo da Web**.
2. Em **URIs de redirecionamento autorizados**, coloque `https://app.veloraui.com.br/api/google/retorno` e `https://app.veloraui.com.br/api/cliente/google/retorno` (o segundo é o das clientes finais). Para testar no computador, os mesmos com `http://localhost:8788`.
3. Grave as chaves: `npx wrangler secret put GOOGLE_CLIENT_ID` e `npx wrangler secret put GOOGLE_CLIENT_SECRET`. No computador, coloque as duas no `.dev.vars`.

## Antes de publicar

- `database_id` no `wrangler.jsonc` igual ao do admin.
- Segredos: `CHAVE_CRIPTO` (**a mesma do admin**, porque o CPF é guardado com ela), `MP_ACCESS_TOKEN` e `RESEND_API_KEY`.
- O aviso de pagamento do Mercado Pago chega no admin (`URL_PUBLICA`), mesmo para Pix gerado no app.
- Páginas das profissionais: no Cloudflare, um DNS curinga `*.veloraui.com.br` e a rota `*.veloraui.com.br/*` apontando para este Worker (`admin.` e `app.` continuam com as rotas próprias, que têm prioridade). O login da cliente guarda o cookie para `.veloraui.com.br`, então vale em todas as páginas.

## Outros comandos

| Comando | O que faz |
| --- | --- |
| `npm test` | Testes do login com Google, da senha, de quando dá para gerar o Pix, dos horários livres da agenda e da antecedência da página |
| `npm run typecheck` | Confere os tipos do TypeScript (precisa do `npm install` no admin também) |

## Segurança, como foi feito

| Item | Como |
| --- | --- |
| Senha | PBKDF2, igual à do admin. 5 erros seguidos bloqueiam o login da conta por 15 minutos |
| Sessão | Cookie `HttpOnly` e `Secure`, 30 dias, renovado com o uso. O banco guarda só o hash |
| Google | Fluxo com código, PKCE e `state`. Só aceita e-mail verificado pelo Google |
| Link de senha | Token aleatório, guardado só como hash, vale uma vez (1 hora; 2 dias quando o admin envia). No máximo 3 por hora. Usar o link derruba as sessões abertas |
| Esqueci a senha | Responde igual com ou sem conta, para ninguém descobrir e-mails cadastrados |
| Isolamento | Toda consulta usa o ID da profissional da sessão, nunca um ID vindo da tela |
| Somente leitura | Sessões do "Ver como" (Fase 5 do admin) não gravam nada: a trava fica na API |
