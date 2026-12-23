import { describe, expect, it } from 'vitest'
import { describeGap, MatchdaySchema, matchdayReducer, TEAM } from './matchday.ts'
import { MOCK_MATCHDAY } from './mockMatchday.ts'
import { computeLosingStreak, sortTable, standingsDelta } from './streak.ts'

const reactions = [{ _id: 'n1', username: 'fan', mood: 'sad', text: 'Lại thua.' }]
const event = (match: object) => ({
  match: { _id: 'v13', opponent: 'Cảng Bắc FC', home: false, playedAt: '2026-12-27T12:00:00Z', goalsFor: 0, goalsAgainst: 2, ...match },
  table: MOCK_MATCHDAY.table.map((row) => (row.team === TEAM ? { ...row, played: 13, goalsAgainst: 15 } : row)),
  reactions,
})
const receive = (state: typeof MOCK_MATCHDAY, payload: unknown) => matchdayReducer(state, { type: 'matchday', payload })

describe('dữ liệu mock', () => {
  it('bảng khớp với danh sách trận của Man Dan FC', () => {
    const { matches, table } = MOCK_MATCHDAY
    const sum = (pick: (match: (typeof matches)[number]) => number) => matches.reduce((total, match) => total + pick(match), 0)
    expect(table.find(({ team }) => team === TEAM)).toEqual({
      team: TEAM,
      played: matches.length,
      goalsFor: sum((match) => match.goalsFor),
      goalsAgainst: sum((match) => match.goalsAgainst),
      points: sum((match) => (match.goalsFor > match.goalsAgainst ? 3 : match.goalsFor === match.goalsAgainst ? 1 : 0)),
    })
    expect(table.reduce((total, row) => total + row.goalsFor - row.goalsAgainst, 0)).toBe(0)
  })

  it('đúng schema realtime; chuỗi 5 trận thua, đứng áp chót', () => {
    const { matches, table, reactions: fans } = MOCK_MATCHDAY
    expect(MatchdaySchema.safeParse({ match: matches.at(-1), table, reactions: fans }).success).toBe(true)
    expect(computeLosingStreak(matches)).toBe(5)
    expect(sortTable(table).at(-2)?.team).toBe(TEAM)
  })
})

describe('matchdayReducer', () => {
  it('trận thua mới: chuỗi tăng 1, thay bảng và phản ứng', () => {
    const state = receive(MOCK_MATCHDAY, event({}))
    expect(computeLosingStreak(state.matches)).toBe(6)
    expect(state.table.find(({ team }) => team === TEAM)?.played).toBe(13)
    expect(state.reactions).toMatchObject(reactions)
  })

  it('hoà → chuỗi về 0', () => {
    expect(computeLosingStreak(receive(MOCK_MATCHDAY, event({ goalsFor: 2 })).matches)).toBe(0)
  })

  it('Pusher gửi lặp cùng trận → không đếm hai lần; sửa tỉ số thì dùng tỉ số mới', () => {
    const once = receive(MOCK_MATCHDAY, event({}))
    expect(computeLosingStreak(receive(once, event({})).matches)).toBe(6)
    expect(computeLosingStreak(receive(once, event({ goalsFor: 3 })).matches)).toBe(0)
  })

  it('event của trận cũ tới muộn → thêm trận nhưng giữ bảng và phản ứng mới hơn', () => {
    const state = receive(MOCK_MATCHDAY, event({ _id: 'v00', playedAt: '2026-09-27T12:00:00Z' }))
    expect(state.matches).toHaveLength(13)
    expect(state.table).toBe(MOCK_MATCHDAY.table)
    expect(state.reactions).toBe(MOCK_MATCHDAY.reactions)
  })

  it.each([
    ['không phải object', 'xin chào'],
    ['tỉ số âm', event({ goalsFor: -1 })],
    ['bảng thiếu Man Dan FC', { ...event({}), table: MOCK_MATCHDAY.table.filter(({ team }) => team !== TEAM) }],
    ['bảng trùng đội', { ...event({}), table: [...MOCK_MATCHDAY.table, MOCK_MATCHDAY.table[0]] }],
    ['bảng rỗng', { ...event({}), table: [] }],
  ])('payload sai (%s) → giữ nguyên state', (_name, payload) => {
    expect(receive(MOCK_MATCHDAY, payload)).toBe(MOCK_MATCHDAY)
  })
})

describe('describeGap', () => {
  const gap = { position: 7, team: 'X', points: 0, goalDifference: 0, goalsFor: 0 }

  it.each([
    [{ points: -3 }, 'Kém 3 điểm'],
    [{ points: 4 }, 'Hơn 4 điểm'],
    [{ goalDifference: -2 }, 'Bằng điểm, kém 2 hiệu số'],
    [{ goalsFor: 1 }, 'Bằng điểm và hiệu số, hơn 1 bàn thắng'],
    [{}, 'Ngang bằng mọi chỉ số'],
  ])('%j → %s', (change, expected) => {
    expect(describeGap({ ...gap, ...change }, 9)).toBe(expected)
  })

  it('đang đứng đúng vị trí mốc', () => {
    const delta = standingsDelta(MOCK_MATCHDAY.table, TEAM)!
    expect(describeGap(delta.toSecondFromBottom, delta.position)).toBe('Đang ở đúng vị trí này')
    expect(describeGap(delta.toSafety, delta.position)).toBe('Kém 3 điểm')
  })
})
