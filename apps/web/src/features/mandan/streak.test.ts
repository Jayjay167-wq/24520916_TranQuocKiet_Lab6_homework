import { describe, expect, it } from 'vitest'
import { computeLosingStreak, playedMatches, sortTable, standingsDelta, type Match, type TableRow } from './streak.ts'

/** 'L' thua, 'D' hoà, 'W' thắng, '-' chưa đá; ký tự đầu là trận cũ nhất. */
function season(results: string): Match[] {
  const scores: Record<string, [number, number] | [null, null]> = { L: [0, 1], D: [1, 1], W: [2, 0], '-': [null, null] }
  return [...results].map((result, index) => {
    const [goalsFor, goalsAgainst] = scores[result]!
    return { playedAt: new Date(Date.UTC(2026, 8, 1 + index * 7)).toISOString(), goalsFor, goalsAgainst }
  })
}

const row = (team: string, points: number, goalsFor = 10, goalsAgainst = 10): TableRow => ({
  team,
  played: 10,
  goalsFor,
  goalsAgainst,
  points,
})

describe('computeLosingStreak', () => {
  it.each([
    ['chưa đá trận nào', '', 0],
    ['chỉ có trận chưa đá', '--', 0],
    ['toàn thua', 'LLLLLL', 6],
    ['một trận duy nhất, thua', 'L', 1],
    ['hoà cắt chuỗi', 'LLLDLL', 2],
    ['thắng cắt chuỗi', 'LLWLLL', 3],
    ['vừa hoà xong: chuỗi về 0', 'LLLLD', 0],
    ['vừa thắng xong: chuỗi về 0', 'LLLLW', 0],
    ['toàn thắng', 'WWW', 0],
    ['trận sắp đá không cắt chuỗi', 'WLL-', 2],
    ['trận hoãn nằm giữa không cắt chuỗi', 'WL-L', 2],
  ])('%s', (_name, results, expected) => {
    expect(computeLosingStreak(season(results))).toBe(expected)
  })

  it('không phụ thuộc thứ tự mảng, không sửa mảng truyền vào', () => {
    const matches = season('WLDLLL')
    const reversed = [...matches].reverse()
    const snapshot = structuredClone(reversed)
    expect(computeLosingStreak(reversed)).toBe(3)
    expect(reversed).toEqual(snapshot)
  })

  it('so theo thời điểm thật khi múi giờ khác nhau', () => {
    const matches: Match[] = [
      // 17:00Z, sớm hơn trận dưới dù chuỗi "2026-12-21" lớn hơn "2026-12-20".
      { playedAt: '2026-12-21T00:00:00+07:00', goalsFor: 3, goalsAgainst: 0 },
      { playedAt: '2026-12-20T19:00:00Z', goalsFor: 0, goalsAgainst: 1 },
    ]
    expect(computeLosingStreak(matches)).toBe(1)
    expect(playedMatches(matches)[0]?.goalsFor).toBe(0)
  })
})

describe('sortTable', () => {
  const order = (table: TableRow[]) => sortTable(table).map(({ team }) => team)

  it('bằng điểm → hiệu số cao hơn đứng trên', () => {
    expect(order([row('A', 12, 20, 20), row('B', 12, 9, 8)])).toEqual(['B', 'A'])
  })

  it('bằng điểm, bằng hiệu số → ghi nhiều bàn hơn đứng trên', () => {
    expect(order([row('A', 12, 9, 8), row('B', 12, 15, 14)])).toEqual(['B', 'A'])
  })

  it('bằng cả ba → theo tên, không phụ thuộc thứ tự truyền vào', () => {
    expect(order([row('B', 0), row('A', 0)])).toEqual(order([row('A', 0), row('B', 0)]))
  })
})

describe('standingsDelta', () => {
  // 3 suất xuống hạng: vị trí 3 là an toàn cuối cùng, vị trí 5 là áp chót.
  const table = [row('Nhất', 30), row('Nhì', 20), row('An toàn', 14), row('Bốn', 12), row('Áp chót', 9), row('Chót', 5)]

  it('đội áp chót: cách chính vị trí đó 0, kém vị trí an toàn 5 điểm', () => {
    expect(standingsDelta(table, 'Áp chót')).toMatchObject({
      position: 5,
      inRelegationZone: true,
      toSecondFromBottom: { position: 5, points: 0 },
      toSafety: { position: 3, team: 'An toàn', points: -5 },
    })
  })

  it('đội chót: kém cả áp chót lẫn an toàn', () => {
    expect(standingsDelta(table, 'Chót')).toMatchObject({
      position: 6,
      toSecondFromBottom: { points: -4 },
      toSafety: { points: -9 },
    })
  })

  it('đội đầu bảng: hơn cả hai mốc, không ở khu xuống hạng', () => {
    expect(standingsDelta(table, 'Nhất')).toMatchObject({
      position: 1,
      inRelegationZone: false,
      toSecondFromBottom: { points: 21 },
      toSafety: { points: 16 },
    })
  })

  it('đội ở đúng vị trí an toàn cuối cùng không tính là xuống hạng', () => {
    expect(standingsDelta(table, 'An toàn')).toMatchObject({ inRelegationZone: false, toSafety: { points: 0 } })
  })

  it('bằng điểm vị trí an toàn nhưng kém hiệu số → vẫn ở khu xuống hạng', () => {
    const tied = [row('A', 30), row('Trụ', 12, 10, 8), row('Rớt', 12, 10, 11), row('C', 9), row('D', 1)]
    expect(standingsDelta(tied, 'Rớt')).toMatchObject({
      position: 3,
      inRelegationZone: true,
      toSafety: { team: 'Trụ', points: 0, goalDifference: -3 },
    })
  })

  it('bằng điểm, bằng hiệu số → bàn thắng quyết định ai áp chót', () => {
    const tied = [row('A', 30), row('B', 20), row('C', 9), row('Ít bàn', 5, 4, 9), row('Nhiều bàn', 5, 8, 13)]
    expect(standingsDelta(tied, 'Ít bàn')).toMatchObject({
      position: 5,
      toSecondFromBottom: { team: 'Nhiều bàn', points: 0, goalDifference: 0, goalsFor: -4 },
    })
  })

  it('đội không có trong bảng → null', () => {
    expect(standingsDelta(table, 'Đội lạ')).toBeNull()
  })

  it('số suất xuống hạng không hợp lệ với bảng → ném lỗi', () => {
    expect(() => standingsDelta([], 'A')).toThrow(RangeError)
    expect(() => standingsDelta(table, 'Nhất', 6)).toThrow(RangeError)
  })
})
