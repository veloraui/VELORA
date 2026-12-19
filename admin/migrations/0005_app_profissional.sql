-- App da profissional (app.veloraui.com.br), Fase A: login, Google, sessões e redefinição de senha.
-- O app usa este mesmo banco. As migrações ficam todas aqui, em admin/migrations.

-- Senha (PBKDF2, igual à do admin) e conta Google ligada. As duas podem existir juntas.
ALTER TABLE profissionais ADD COLUMN senha_hash TEXT;
ALTER TABLE profissionais ADD COLUMN google_sub TEXT;
ALTER TABLE profissionais ADD COLUMN falhas_login INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profissionais ADD COLUMN login_bloqueado_ate TEXT;
ALTER TABLE profissionais ADD COLUMN ultimo_acesso_em TEXT;
CREATE UNIQUE INDEX profissionais_google ON profissionais (google_sub) WHERE google_sub IS NOT NULL;

-- Sessões do app. O cookie leva o token, o banco guarda só o hash.
-- somente_leitura e admin_email ficam para o "Ver como a profissional" (Fase 5 do admin).
CREATE TABLE sessoes_profissional (
  token_hash TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  criada_em TEXT NOT NULL,
  ultimo_uso_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  somente_leitura INTEGER NOT NULL DEFAULT 0,
  admin_email TEXT,
  ip TEXT,
  aparelho TEXT
);
CREATE INDEX sessoes_profissional_conta ON sessoes_profissional (profissional_id);

-- Links de "criar ou redefinir senha". Guarda só o hash do token; cada link vale uma vez.
CREATE TABLE redefinicoes_senha (
  token_hash TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  origem TEXT NOT NULL CHECK (origem IN ('app', 'admin')),
  criada_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  usada_em TEXT
);
CREATE INDEX redefinicoes_senha_conta ON redefinicoes_senha (profissional_id, criada_em DESC);

-- Quando ela aceitou os Termos de Uso e a Política de Privacidade (cadastro pelo app).
ALTER TABLE profissionais ADD COLUMN termos_aceitos_em TEXT;

-- A linha do tempo de status passa a aceitar a origem "profissional" (cadastro e pedidos feitos no app).
-- O SQLite não muda um CHECK no lugar: a tabela é recriada com os mesmos dados.
CREATE TABLE historico_status_novo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  de TEXT,
  para TEXT NOT NULL,
  quando TEXT NOT NULL,
  origem TEXT NOT NULL CHECK (origem IN ('automatico', 'socio', 'webhook', 'profissional')),
  motivo TEXT
);
INSERT INTO historico_status_novo (id, profissional_id, de, para, quando, origem, motivo)
  SELECT id, profissional_id, de, para, quando, origem, motivo FROM historico_status;
DROP TABLE historico_status;
ALTER TABLE historico_status_novo RENAME TO historico_status;
CREATE INDEX historico_status_profissional ON historico_status (profissional_id, id DESC);
