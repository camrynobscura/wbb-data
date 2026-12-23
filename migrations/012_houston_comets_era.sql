-- The Connecticut Sun moved to Houston for 2027. ESPN stopped listing the Sun (id 18) and revived the
-- original Houston Comets id (4, whose era here is 1997–2008) for the new team, then moved the roster
-- there. A player's team name comes from their team's open era (player_current_team), and id 4 had none,
-- so every player on it showed no team. The same shape as the Portland Fire's id 132052: one era for
-- 2000–02, another from 2026.
UPDATE team_eras
   SET end_year = 2026
 WHERE end_year IS NULL
   AND team_id = (SELECT id FROM teams WHERE espn_id = '18');

INSERT INTO team_eras (team_id, name, abbreviation, start_year)
SELECT id, 'Houston Comets', 'HOU', 2027
  FROM teams
 WHERE espn_id = '4'
ON CONFLICT (team_id, start_year) DO NOTHING;
