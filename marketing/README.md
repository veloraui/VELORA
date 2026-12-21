# Marketing

- `Velora_Apresentacao.pdf`: apresentação para as profissionais (7 páginas, telas reais do app com dados fictícios).
- `apresentacao.html`: o código da apresentação, para editar. As telas ficam em `imagens/`.

Para gerar o PDF de novo, abra o HTML no Chrome e imprima em PDF (tamanho 1280 × 720, com gráficos de fundo),
ou use o Playwright: `page.pdf({ width: "1280px", height: "720px", printBackground: true })`.
