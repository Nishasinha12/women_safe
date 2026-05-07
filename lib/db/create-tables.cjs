const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://neondb_owner:npg_BfAX9uvl1zwh@ep-weathered-truth-apjxvjin.c-7.us-east-1.aws.neon.tech/neondb',
  ssl: { rejectUnauthorized: false }
});

const sql = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  blood_group text NOT NULL DEFAULT '',
  medical_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS profiles (
  id text PRIMARY KEY DEFAULT 'default',
  name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  blood_group text NOT NULL DEFAULT '',
  medical_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS emergency_contacts (
  id text PRIMARY KEY,
  name text NOT NULL,
  phone text NOT NULL,
  relationship text NOT NULL DEFAULT 'Other',
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sos_alerts (
  id text PRIMARY KEY,
  status text NOT NULL DEFAULT 'active',
  trigger_type text NOT NULL DEFAULT 'manual',
  latitude real,
  longitude real,
  accuracy real,
  contacts_notified integer NOT NULL DEFAULT 0,
  audio_recorded boolean NOT NULL DEFAULT false,
  video_url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE TABLE IF NOT EXISTS alert_locations (
  id text PRIMARY KEY,
  alert_id text NOT NULL REFERENCES sos_alerts(id) ON DELETE CASCADE,
  latitude real NOT NULL,
  longitude real NOT NULL,
  accuracy real,
  timestamp timestamptz NOT NULL DEFAULT now()
);
`;

pool.query(sql)
  .then(() => { console.log('All 4 tables created successfully!'); pool.end(); })
  .catch(e => { console.error('Error:', e.message); pool.end(); });