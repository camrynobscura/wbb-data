-- ESPN's current season and phase when a refresh ran, as every team-schedule response reports it
-- (`season`: year + type, 1 preseason · 2 regular season · 3 postseason · 4 off season). With
-- last_game_date it tells GET /meta whether the regular season the stats belong to is over, so the
-- footer can say "End of regular season" instead of leaving an old date to look like a stalled feed.
-- Null when a run's schedules all failed, or for a full historical scrape; /meta reads the most recent
-- successful run that recorded one.
ALTER TABLE scrape_runs ADD COLUMN IF NOT EXISTS espn_season_year smallint;
ALTER TABLE scrape_runs ADD COLUMN IF NOT EXISTS espn_season_type smallint;
