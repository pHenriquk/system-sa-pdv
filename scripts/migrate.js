import 'dotenv/config'
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { pool } from '../server/database.js'

const migrationsDirectory = fileURLToPath(new URL('../server/migrations/', import.meta.url))

async function runMigrations() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Configure DATABASE_URL no arquivo .env antes de executar as migrações.')
  }

  const client = await pool.connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    const migrationFiles = (await readdir(migrationsDirectory))
      .filter((name) => name.endsWith('.sql'))
      .sort()

    for (const name of migrationFiles) {
      const applied = await client.query(
        'SELECT 1 FROM schema_migrations WHERE name = $1',
        [name],
      )
      if (applied.rowCount > 0) continue

      const sql = await readFile(new URL(`../server/migrations/${name}`, import.meta.url), 'utf8')
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
        await client.query('COMMIT')
        console.log(`Migração aplicada: ${name}`)
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      }
    }

    console.log('Migrações concluídas.')
  } finally {
    client.release()
    await pool.end()
  }
}

runMigrations().catch((error) => {
  console.error('Falha ao executar migrações:', error.message)
  process.exitCode = 1
})
