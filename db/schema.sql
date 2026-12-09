CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  senha_hash VARCHAR(100) NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pontos_coleta (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(160) NOT NULL,
  endereco VARCHAR(255) NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  horario VARCHAR(200),
  telefone VARCHAR(40),
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(100) NOT NULL UNIQUE,
  descricao VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS pontos_categorias (
  ponto_id INT NOT NULL REFERENCES pontos_coleta(id) ON DELETE CASCADE,
  categoria_id INT NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
  PRIMARY KEY (ponto_id, categoria_id)
);

CREATE TABLE IF NOT EXISTS coletas (
  id SERIAL PRIMARY KEY,
  ponto_id INT NOT NULL REFERENCES pontos_coleta(id) ON DELETE RESTRICT,
  categoria_id INT NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  quantidade_kg NUMERIC(10,2) NOT NULL CHECK (quantidade_kg > 0),
  data_coleta DATE NOT NULL,
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  parceiro_destino VARCHAR(160),
  observacao VARCHAR(255),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coletas_data ON coletas(data_coleta);
CREATE INDEX IF NOT EXISTS idx_coletas_ponto ON coletas(ponto_id);

INSERT INTO categorias (nome, descricao) VALUES
 ('Celulares','Smartphones e telefones celulares'),
 ('Computadores','Notebooks, desktops, monitores e periféricos'),
 ('Carregadores','Carregadores e fontes de alimentação'),
 ('Pilhas e baterias','Somente em pontos com estrutura adequada'),
 ('Cabos','Cabos de energia, USB, HDMI e similares'),
 ('Componentes eletrônicos','Placas, HDs, memórias e outros componentes')
ON CONFLICT (nome) DO NOTHING;
