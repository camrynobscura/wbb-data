import { describe, it, expect } from 'vitest'
import {
  countPlayedGames,
  gameDate,
  lastCompletedGameDate,
  latestSeasonPhase,
  readSeasonPhase,
  regularSeasonOver,
  type ScheduleEvent,
} from './schedule'

/** One schedule event, shaped like ESPN's (only the fields the counter reads). */
const game = (name: string, completed: boolean, type = 2): ScheduleEvent => ({
  seasonType: { type },
  competitions: [{ status: { type: { name, completed } } }],
})
const games = (n: number, name: string, completed: boolean) => Array.from({ length: n }, () => game(name, completed))

describe('countPlayedGames', () => {
  it('the in-progress season counts only games completed so far', () => {
    const season2026 = [...games(43, 'STATUS_FINAL', true), game('STATUS_SCHEDULED', false)]
    expect(countPlayedGames(season2026)).toBe(43)
  })

  it('a full modern season: every game final → the full slate', () => {
    expect(countPlayedGames(games(34, 'STATUS_FINAL', true))).toBe(34)
  })

  it('a postponed game never counts (the 2020 walkout game)', () => {
    const season2020 = [...games(22, 'STATUS_FINAL', true), game('STATUS_POSTPONED', false)]
    expect(countPlayedGames(season2020)).toBe(22)
  })

  it("why a finished season uses team statistics instead: 1998's completed flags are junk", () => {
    // What the live 1998 schedule looks like: 1 of 30 games "completed", the rest stuck on
    // STATUS_IN_PROGRESS / STATUS_TBD a quarter-century later. Counting these gives 1, not 30.
    const season1998 = [
      game('STATUS_FINAL', true),
      ...games(28, 'STATUS_IN_PROGRESS', false),
      game('STATUS_TBD', false),
    ]
    expect(countPlayedGames(season1998)).toBe(1)
  })

  it('ignores playoff games and events with no status', () => {
    const events = [...games(10, 'STATUS_FINAL', true), game('STATUS_FINAL', true, 3), { seasonType: { type: 2 } }]
    expect(countPlayedGames(events)).toBe(10)
  })

  it("skips the Commissioner's Cup final but counts the Cup-group games (the 2026 Aces: 45 listed, 44 played)", () => {
    const cupGroup: ScheduleEvent = {
      seasonType: { type: 2 },
      competitions: [{ status: { type: { name: 'STATUS_FINAL', completed: true } }, type: { abbreviation: 'STD' } }],
    }
    const cupFinal: ScheduleEvent = {
      seasonType: { type: 2 },
      competitions: [{ status: { type: { name: 'STATUS_FINAL', completed: true } }, type: { abbreviation: 'CC' } }],
    }
    const season2026 = [...games(37, 'STATUS_FINAL', true), ...Array.from({ length: 7 }, () => cupGroup), cupFinal]
    expect(countPlayedGames(season2026)).toBe(44)
  })

  it('a forfeit never counts — nobody played it (the 2018 Aces at Washington: 34 listed, 33 played)', () => {
    const season2018 = [...games(33, 'STATUS_FINAL', true), game('STATUS_FORFEIT', true)]
    expect(countPlayedGames(season2018)).toBe(33)
  })

  it('a game listed twice counts once: same Eastern date, same two teams (2011 Fever–Sky, June 4)', () => {
    const vs = (date: string, a: string, b: string): ScheduleEvent => ({
      date,
      seasonType: { type: 2 },
      competitions: [
        {
          status: { type: { name: 'STATUS_FINAL', completed: true } },
          competitors: [{ team: { id: a } }, { team: { id: b } }],
        },
      ],
    })
    const events = [
      vs('2011-06-04T23:00Z', '5', '19'),
      vs('2011-06-04T23:00Z', '19', '5'), // the duplicate, teams in the other order
      vs('2011-07-21T23:00Z', '5', '19'), // the same matchup another day — a real second game
      vs('2011-06-05T01:00Z', '5', '8'), //  June 4 in Eastern time — a different opponent, counts
    ]
    expect(countPlayedGames(events)).toBe(3)
  })
})

describe('gameDate', () => {
  it('is the Eastern calendar date, so a late Pacific tip-off is not a day late', () => {
    expect(gameDate('2026-09-23T23:00Z')).toBe('2026-09-23') // 7pm ET
    expect(gameDate('2026-09-24T02:00Z')).toBe('2026-09-23') // 7pm PT = 10pm ET, still the 23rd
    expect(gameDate('not a date')).toBeNull()
  })
})

describe('lastCompletedGameDate', () => {
  const at = (date: string, name: string, completed: boolean, type = 2): ScheduleEvent => ({
    date,
    seasonType: { type },
    competitions: [{ status: { type: { name, completed } } }],
  })

  it('is the latest COMPLETED regular-season game — not a scheduled, in-progress or postponed one', () => {
    const events = [
      at('2026-09-19T23:00Z', 'STATUS_FINAL', true),
      at('2026-09-21T23:00Z', 'STATUS_FINAL', true),
      at('2026-09-23T23:00Z', 'STATUS_IN_PROGRESS', false), // tipped off before the refresh
      at('2026-09-25T23:00Z', 'STATUS_SCHEDULED', false),
      at('2026-09-27T23:00Z', 'STATUS_POSTPONED', false),
    ]
    expect(lastCompletedGameDate(events)).toBe('2026-09-21')
  })

  it('ignores playoff games (they are not served) and order in the list', () => {
    const events = [
      at('2026-10-05T23:00Z', 'STATUS_FINAL', true, 3), // playoffs
      at('2026-09-19T23:00Z', 'STATUS_FINAL', true),
      at('2026-09-17T23:00Z', 'STATUS_FINAL', true),
    ]
    expect(lastCompletedGameDate(events)).toBe('2026-09-19')
  })

  it("ignores the Commissioner's Cup final — its stats aren't in anyone's season (2026: June 30)", () => {
    const events = [
      at('2026-06-29T23:00Z', 'STATUS_FINAL', true),
      {
        ...at('2026-06-30T23:30Z', 'STATUS_FINAL', true),
        competitions: [{ status: { type: { name: 'STATUS_FINAL', completed: true } }, type: { abbreviation: 'CC' } }],
      },
    ]
    expect(lastCompletedGameDate(events)).toBe('2026-06-29')
  })

  it("doesn't move for a forfeit — no stats were played (2018: Aug 3)", () => {
    const events = [at('2018-08-02T23:00Z', 'STATUS_FINAL', true), at('2018-08-03T23:00Z', 'STATUS_FORFEIT', true)]
    expect(lastCompletedGameDate(events)).toBe('2018-08-02')
  })

  it('is null before any game has been completed', () => {
    expect(lastCompletedGameDate([at('2027-05-15T23:00Z', 'STATUS_SCHEDULED', false)])).toBeNull()
    expect(lastCompletedGameDate([])).toBeNull()
  })
})

describe('readSeasonPhase', () => {
  it("reads the response's season as ESPN sends it", () => {
    // The 2026-12-22 response, trimmed: asked for any season, it reports the current one.
    expect(readSeasonPhase({ year: 2026, type: 4, name: 'Off Season', displayName: '2026', half: 1 })).toEqual({
      year: 2026,
      type: 4,
    })
  })

  it('is null for a missing or malformed season, or an unknown phase', () => {
    expect(readSeasonPhase(undefined)).toBeNull()
    expect(readSeasonPhase(null)).toBeNull()
    expect(readSeasonPhase({ year: '2026', type: 4 })).toBeNull()
    expect(readSeasonPhase({ year: 2026 })).toBeNull()
    expect(readSeasonPhase({ year: 2026, type: 5 })).toBeNull()
    expect(readSeasonPhase({ year: 2026, type: 0 })).toBeNull()
  })
})

describe('latestSeasonPhase', () => {
  it('takes the phase furthest along, so one stale response cannot hold the season back', () => {
    const regular = { year: 2026, type: 2 }
    const post = { year: 2026, type: 3 }
    const nextPre = { year: 2027, type: 1 }
    expect(latestSeasonPhase([regular, null, post, regular])).toEqual(post)
    expect(latestSeasonPhase([post, nextPre])).toEqual(nextPre)
    expect(latestSeasonPhase([null, null])).toBeNull()
    expect(latestSeasonPhase([])).toBeNull()
  })
})

describe('regularSeasonOver', () => {
  it('is false during the regular season', () => {
    expect(regularSeasonOver('2026-07-15', { year: 2026, type: 2 })).toBe(false)
  })

  it('is true in the postseason and the off season of the same year', () => {
    expect(regularSeasonOver('2026-09-24', { year: 2026, type: 3 })).toBe(true)
    expect(regularSeasonOver('2026-09-24', { year: 2026, type: 4 })).toBe(true)
  })

  it('is true once ESPN is on a later season, whatever its phase', () => {
    // January to opening night: the stats still say Sep 24, 2026.
    expect(regularSeasonOver('2026-09-24', { year: 2027, type: 1 })).toBe(true)
    expect(regularSeasonOver('2026-09-24', { year: 2027, type: 2 })).toBe(true)
  })

  it('is null when either side is unknown, or ESPN is behind the stats', () => {
    expect(regularSeasonOver(null, { year: 2026, type: 4 })).toBeNull()
    expect(regularSeasonOver('2026-09-24', null)).toBeNull()
    expect(regularSeasonOver('2027-05-20', { year: 2026, type: 4 })).toBeNull()
  })
})
