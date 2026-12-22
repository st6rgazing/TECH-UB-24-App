-- MISE tables (Postgres). The app runs this when it first connects.
-- Safe to run again: nothing is dropped or overwritten.

-- One per browser. Everything a bakery records belongs to its workspace.
CREATE TABLE IF NOT EXISTS workspace (
  id         uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  saved_at   timestamptz NOT NULL DEFAULT now()
);

-- The products the model forecasts, shared by every workspace.
CREATE TABLE IF NOT EXISTS product (
  name               text PRIMARY KEY,
  avg_unit_price_eur numeric(8,2) NOT NULL CHECK (avg_unit_price_eur >= 0)
);

CREATE TABLE IF NOT EXISTS batch_setting (
  workspace_id uuid NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  product_name text NOT NULL REFERENCES product (name),
  mins         integer NOT NULL CHECK (mins > 0),
  size         integer NOT NULL CHECK (size > 0),
  PRIMARY KEY (workspace_id, product_name)
);

CREATE TABLE IF NOT EXISTS on_hand (
  workspace_id uuid NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  product_name text NOT NULL REFERENCES product (name),
  units        integer NOT NULL DEFAULT 0 CHECK (units >= 0),
  PRIMARY KEY (workspace_id, product_name)
);

CREATE TABLE IF NOT EXISTS oven (
  workspace_id uuid NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  id           integer NOT NULL,
  name         text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS bake (
  workspace_id uuid NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  id           integer NOT NULL,
  oven_id      integer NOT NULL,
  product_name text NOT NULL REFERENCES product (name),
  qty          integer NOT NULL CHECK (qty > 0),
  start_at     timestamptz NOT NULL,
  ready_at     timestamptz NOT NULL CHECK (ready_at >= start_at),
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, oven_id) REFERENCES oven (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS sale (
  workspace_id   uuid NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  id             integer NOT NULL,
  product_name   text NOT NULL REFERENCES product (name),
  ticket_number  integer,   -- for till sales; the app's own sales have none
  sold_at        timestamptz NOT NULL,
  quantity       integer NOT NULL CHECK (quantity > 0),
  unit_price_eur numeric(8,2) NOT NULL CHECK (unit_price_eur >= 0),
  line_total_eur numeric(10,2) GENERATED ALWAYS AS (quantity * unit_price_eur) STORED,
  PRIMARY KEY (workspace_id, id)
);

INSERT INTO product (name, avg_unit_price_eur) VALUES
  ('TRADITIONAL BAGUETTE', 1.23),
  ('CROISSANT', 1.13),
  ('PAIN AU CHOCOLAT', 1.23),
  ('BANETTE', 1.08),
  ('BAGUETTE', 0.93)
ON CONFLICT (name) DO NOTHING;
