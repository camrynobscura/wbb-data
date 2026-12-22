import type { Pool } from 'pg'
import type { SeasonPhase } from '../espn/schedule'

/** Open a scrape_runs row (status 'running'), returning its id. */
export async function startScrapeRun(pool: Pool): Promise<string> {
  const res = await pool.query(`INSERT INTO scrape_runs (status) VALUES ('running') RETURNING id`)
  return (res.rows[0] as { id: string }).id
}

/** What a run knows when it finishes, beyond its status and count. */
export interface RunOutcome {
  error?: string
  /** "Stats through …" (migration 007): the latest completed game date the schedules showed. */
  lastGameDate?: string | null
  /** ESPN's season phase when the run read the schedules (migration 011). */
  seasonPhase?: SeasonPhase | null
}

/** Close out a scrape_runs row with its final status, count and outcome. The daily refresh records a
    game date and a season phase; null when unknown, and GET /meta then falls back to the last run
    that knew. */
export async function finishScrapeRun(
  pool: Pool,
  runId: string,
  status: 'success' | 'error',
  playersUpdated: number,
  outcome: RunOutcome = {},
): Promise<void> {
  await pool.query(
    `UPDATE scrape_runs
       SET finished_at = now(), status = $2, players_updated = $3, error = $4, last_game_date = $5,
           espn_season_year = $6, espn_season_type = $7
     WHERE id = $1`,
    [
      runId,
      status,
      playersUpdated,
      outcome.error ?? null,
      outcome.lastGameDate ?? null,
      outcome.seasonPhase?.year ?? null,
      outcome.seasonPhase?.type ?? null,
    ],
  )
}
