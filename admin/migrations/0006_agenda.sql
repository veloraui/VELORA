-- App da profissional, Fase B: serviços, horários de atendimento, folgas, clientes e agendamentos.
-- Datas no formato AAAA-MM-DD e horas em minutos desde a meia-noite, sempre no fuso de Recife.
-- Toda linha tem profissional_id: cada profissional só enxerga o que é dela.

CREATE TABLE servicos (
  id TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  duracao_min INTEGER NOT NULL CHECK (duracao_min BETWEEN 5 AND 720),
  preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX servicos_profissional ON servicos (profissional_id, ativo, nome COLLATE NOCASE);

-- Horário de atendimento da semana: um ou mais intervalos por dia (o intervalo entre eles é a pausa).
CREATE TABLE horarios_semana (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),   -- 0 = domingo
  inicio_min INTEGER NOT NULL CHECK (inicio_min BETWEEN 0 AND 1439),
  fim_min INTEGER NOT NULL CHECK (fim_min BETWEEN 1 AND 1440),
  CHECK (fim_min > inicio_min)
);
CREATE INDEX horarios_semana_profissional ON horarios_semana (profissional_id, dia_semana, inicio_min);

-- Folgas, férias e feriados: dias inteiros sem atendimento.
CREATE TABLE folgas (
  id TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  de TEXT NOT NULL,
  ate TEXT NOT NULL,
  motivo TEXT,
  criada_em TEXT NOT NULL,
  CHECK (ate >= de)
);
CREATE INDEX folgas_profissional ON folgas (profissional_id, ate);

-- Clientes finais da profissional. O WhatsApp é obrigatório e não se repete dentro da mesma conta.
CREATE TABLE clientes (
  id TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  telefone TEXT NOT NULL,
  email TEXT,
  aniversario TEXT,                    -- MM-DD, sem o ano
  observacoes TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE UNIQUE INDEX clientes_telefone ON clientes (profissional_id, telefone);
CREATE INDEX clientes_nome ON clientes (profissional_id, nome COLLATE NOCASE);

-- Agendamentos. Nome e preço do serviço são copiados, para o histórico não mudar se o serviço mudar.
CREATE TABLE agendamentos (
  id TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  cliente_id TEXT NOT NULL REFERENCES clientes (id) ON DELETE CASCADE,
  servico_id TEXT REFERENCES servicos (id) ON DELETE SET NULL,
  servico_nome TEXT NOT NULL,
  preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
  data TEXT NOT NULL,
  inicio_min INTEGER NOT NULL CHECK (inicio_min BETWEEN 0 AND 1439),
  fim_min INTEGER NOT NULL CHECK (fim_min BETWEEN 1 AND 1440),
  status TEXT NOT NULL CHECK (status IN ('marcado', 'concluido', 'faltou', 'cancelado')),
  origem TEXT NOT NULL CHECK (origem IN ('profissional', 'cliente')),
  observacoes TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  CHECK (fim_min > inicio_min)
);
CREATE INDEX agendamentos_dia ON agendamentos (profissional_id, data, inicio_min);
CREATE INDEX agendamentos_cliente ON agendamentos (cliente_id, data DESC);
