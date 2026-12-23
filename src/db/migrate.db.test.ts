import { readFileSync, readdirSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { applyMigrations } from './migrate'
import { openTestPool, resetDatabase } from '../test/db'

const pool = openTestPool()
afterAll(() => pool.end())

describe('applyMigrations', () => {
  // The setup ran them on an empty schema (src/test/db.setup.ts).
  it('built the schema from every migration file, and a second run applies nothing', async () => {
    const files = readdirSync(new URL('../../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql'))
    const { rows } = await pool.query<{ version: string }>('SELECT version FROM schema_migrations ORDER BY version')
    expect(rows.map((r) => r.version)).toEqual(files.sort())

    const client = await pool.connect()
    try {
      expect(await applyMigrations(client)).toEqual([])
    } finally {
      client.release()
    }
  })
})

describe('012: the Sun to Houston', () => {
  const sql = readFileSync(new URL('../../migrations/012_houston_comets_era.sql', import.meta.url), 'utf8')

  it("gives ESPN's revived id 4 a current era, so its players have a team name again, and ends the Sun's", async () => {
    await resetDatabase(pool)
    await pool.query(`INSERT INTO teams (espn_id) VALUES ('4'), ('18')`)
    await pool.query(
      `INSERT INTO team_eras (team_id, name, abbreviation, start_year, end_year)
       SELECT id, 'Houston Comets', 'HOU', 1997, 2008 FROM teams WHERE espn_id = '4'
       UNION ALL
       SELECT id, 'Connecticut Sun', 'CON', 2003, NULL FROM teams WHERE espn_id = '18'`,
    )
    await pool.query(
      `INSERT INTO players (espn_id, name, current_team_id) SELECT '2490553', 'Brittney Griner', id FROM teams WHERE espn_id = '4'`,
    )
    const team = async () =>
      (await pool.query(`SELECT team_name, team_abbr FROM player_current_team`)).rows[0] as {
        team_name: string | null
        team_abbr: string | null
      }
    expect(await team()).toEqual({ team_name: null, team_abbr: null }) // the bug: no open era for id 4

    await pool.query(sql)
    await pool.query(sql) // a second run changes nothing

    expect(await team()).toEqual({ team_name: 'Houston Comets', team_abbr: 'HOU' })
    const { rows } = await pool.query(
      `SELECT t.espn_id, e.name, e.start_year, e.end_year FROM team_eras e JOIN teams t ON t.id = e.team_id
        ORDER BY t.espn_id, e.start_year`,
    )
    expect(rows).toEqual([
      { espn_id: '18', name: 'Connecticut Sun', start_year: 2003, end_year: 2026 },
      { espn_id: '4', name: 'Houston Comets', start_year: 1997, end_year: 2008 },
      { espn_id: '4', name: 'Houston Comets', start_year: 2027, end_year: null },
    ])
  })
})
