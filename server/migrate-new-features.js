'use strict';

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const supabase = require('./db');

const SQL_FILE = path.join(__dirname, 'migrations', '001_new_features.sql');
const DASHBOARD_URL = `${process.env.SUPABASE_URL?.replace('https://', 'https://supabase.com/dashboard/project/').replace('.supabase.co', '')}/sql`;

const MIGRATIONS = [
  { table: 'spots',  column: 'is_anonymous',      sql: 'ALTER TABLE spots ADD COLUMN IF NOT EXISTS is_anonymous INTEGER NOT NULL DEFAULT 0' },
  { table: 'spots',  column: 'mood_tag',           sql: 'ALTER TABLE spots ADD COLUMN IF NOT EXISTS mood_tag TEXT DEFAULT NULL' },
  { table: 'spots',  column: 'close_friends_only', sql: 'ALTER TABLE spots ADD COLUMN IF NOT EXISTS close_friends_only INTEGER NOT NULL DEFAULT 0' },
  { table: 'spots',  column: 'is_trending',        sql: 'ALTER TABLE spots ADD COLUMN IF NOT EXISTS is_trending INTEGER NOT NULL DEFAULT 0' },
  { table: 'users',  column: 'streak_count',       sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_count INTEGER NOT NULL DEFAULT 0' },
  { table: 'users',  column: 'last_post_date',     sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS last_post_date TEXT DEFAULT NULL' },
  { table: 'users',  column: 'explorer_score',     sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS explorer_score INTEGER NOT NULL DEFAULT 0' },
];

async function checkColumn(table, column) {
  const selectMap = {
    spots: 'id',
    users: 'id',
  };
  const { error } = await supabase
    .from(table)
    .select(`${selectMap[table]}, ${column}`)
    .limit(1);
  return !error || !error.message.toLowerCase().includes('column');
}

async function trySupabaseCLI(sqlFile) {
  try {
    const bin = execSync('which supabase 2>/dev/null', { encoding: 'utf8' }).trim();
    if (!bin) return false;
    console.log(`Found supabase CLI at ${bin}`);
    // Try supabase db push (requires linked project)
    execSync(`supabase db push < "${sqlFile}"`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
    return true;
  } catch {
    return false;
  }
}

async function tryRpcExecSql(sql) {
  const { error } = await supabase.rpc('exec_sql', { sql });
  return !error;
}

async function main() {
  console.log('=== Flare Migration 001: New Features ===\n');

  const missing = [];
  for (const m of MIGRATIONS) {
    const exists = await checkColumn(m.table, m.column);
    if (exists) {
      console.log(`  ✓ ${m.table}.${m.column} — exists`);
    } else {
      console.log(`  ✗ ${m.table}.${m.column} — MISSING`);
      missing.push(m);
    }
  }

  if (missing.length === 0) {
    console.log('\nAll columns already exist. Schema is up to date!\n');
    process.exit(0);
  }

  console.log(`\n${missing.length} column(s) need to be added. Attempting migration…\n`);

  // 1. Try each ALTER TABLE via rpc('exec_sql', ...)
  let rpcWorked = false;
  for (const m of missing) {
    const ok = await tryRpcExecSql(m.sql);
    if (ok) {
      console.log(`  ✓ Applied via RPC: ${m.table}.${m.column}`);
      rpcWorked = true;
    }
  }

  if (rpcWorked) {
    console.log('\nMigration complete via RPC!\n');
    process.exit(0);
  }

  // 2. Try supabase CLI
  console.log('RPC exec_sql not available. Trying Supabase CLI…');
  const cliOk = await trySupabaseCLI(SQL_FILE);
  if (cliOk) {
    console.log('\nMigration complete via Supabase CLI!\n');
    process.exit(0);
  }

  // 3. Print manual instructions
  const sql = fs.readFileSync(SQL_FILE, 'utf8');
  console.log('\n──────────────────────────────────────────────────────────');
  console.log('ACTION REQUIRED: Run the following SQL in Supabase Dashboard');
  console.log(`URL: ${DASHBOARD_URL}`);
  console.log('──────────────────────────────────────────────────────────\n');
  console.log(sql);
  console.log('──────────────────────────────────────────────────────────\n');
  process.exit(1);
}

main().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
