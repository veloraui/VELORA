-- App da profissional, Fase C: Minha página (a página pública onde a cliente final agenda sozinha)
-- e as contas das clientes finais (entram com o Google e informam o WhatsApp).

-- Uma linha por profissional, criada quando ela salva Minha página pela primeira vez.
-- Sem linha, a página usa os valores padrão (ativa, cor marinho, 2h de antecedência, 30 dias à frente).
CREATE TABLE paginas (
  profissional_id TEXT PRIMARY KEY REFERENCES profissionais (id) ON DELETE CASCADE,
  ativa INTEGER NOT NULL DEFAULT 1,                 -- 0 = agendamento online pausado
  titulo TEXT,                                      -- nome que aparece na página (vazio = nome dela)
  apresentacao TEXT,                                -- texto curto sobre o trabalho
  endereco TEXT,                                    -- onde atende
  instagram TEXT,                                   -- só o @, sem o link
  cor TEXT NOT NULL DEFAULT 'marinho',
  foto TEXT,                                        -- imagem pequena (data:image/jpeg;base64,...), até ~150 KB
  antecedencia_horas INTEGER NOT NULL DEFAULT 2 CHECK (antecedencia_horas BETWEEN 0 AND 72),
  dias_a_frente INTEGER NOT NULL DEFAULT 30 CHECK (dias_a_frente BETWEEN 1 AND 90),
  cancelar_ate_horas INTEGER NOT NULL DEFAULT 12 CHECK (cancelar_ate_horas BETWEEN 0 AND 72),
  atualizada_em TEXT NOT NULL
);

-- Conta da cliente final: a mesma para todas as profissionais do Vélora.
CREATE TABLE contas_cliente (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  nome TEXT NOT NULL,
  telefone TEXT,                                    -- WhatsApp, obrigatório antes de agendar
  criada_em TEXT NOT NULL,
  ultimo_acesso_em TEXT
);

CREATE TABLE sessoes_cliente (
  token_hash TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas_cliente (id) ON DELETE CASCADE,
  criada_em TEXT NOT NULL,
  ultimo_uso_em TEXT NOT NULL,
  expira_em TEXT NOT NULL
);
CREATE INDEX sessoes_cliente_conta ON sessoes_cliente (conta_id);

-- A ficha da cliente na agenda da profissional passa a saber qual conta agendou pela página.
ALTER TABLE clientes ADD COLUMN conta_id TEXT REFERENCES contas_cliente (id) ON DELETE SET NULL;
CREATE INDEX clientes_conta ON clientes (conta_id);

-- Quando a própria cliente cancela pela página (a profissional vê isso na agenda).
ALTER TABLE agendamentos ADD COLUMN cancelado_pela_cliente INTEGER NOT NULL DEFAULT 0;
