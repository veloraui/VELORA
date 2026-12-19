-- Fase 4: configurações editáveis, cancelamento agendado, exclusão definitiva e troca do 2FA.

-- Valores que os sócios podem mudar na tela Configurações. Uma mudança vale para o que for gerado depois dela.
CREATE TABLE configuracoes (
  chave TEXT PRIMARY KEY,
  valor INTEGER NOT NULL,
  atualizada_em TEXT NOT NULL
);
INSERT INTO configuracoes (chave, valor, atualizada_em) VALUES
  ('preco_centavos', 6990, '2026-12-19T00:00:00.000Z'),
  ('dias_teste', 10, '2026-12-19T00:00:00.000Z'),
  ('dias_carencia', 5, '2026-12-19T00:00:00.000Z'),
  ('dias_antecedencia', 3, '2026-12-19T00:00:00.000Z'),
  ('dias_suspensa_ate_cancelar', 30, '2026-12-19T00:00:00.000Z'),
  ('dias_retencao', 120, '2026-12-19T00:00:00.000Z');

-- A profissional pediu para cancelar: usa até o fim do período pago e cancela no vencimento seguinte.
ALTER TABLE profissionais ADD COLUMN cancelar_no_vencimento INTEGER NOT NULL DEFAULT 0;
-- Depois dos dias de retenção, os dados pessoais são apagados e fica só esta data.
ALTER TABLE profissionais ADD COLUMN excluida_em TEXT;

-- Refazer o 2FA: o segredo novo fica aqui até ser confirmado com um código do app autenticador.
ALTER TABLE conta_admin ADD COLUMN totp_novo_cifrado TEXT;
