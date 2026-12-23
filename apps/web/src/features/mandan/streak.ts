/** Một trận của đội đang theo dõi. Tỉ số null là trận chưa đá. */
export type Match = {
  /** ISO 8601. */
  playedAt: string
  goalsFor: number | null
  goalsAgainst: number | null
}

export type TableRow = {
  team: string
  played: number
  goalsFor: number
  goalsAgainst: number
  /** Lấy từ ban tổ chức, không tự tính từ thắng/hoà: đội có thể bị trừ điểm. */
  points: number
}

export type MatchResult = 'win' | 'draw' | 'loss'

/** null khi trận chưa đá. */
export function matchResult({ goalsFor, goalsAgainst }: Match): MatchResult | null {
  if (goalsFor === null || goalsAgainst === null) return null
  if (goalsFor === goalsAgainst) return 'draw'
  return goalsFor > goalsAgainst ? 'win' : 'loss'
}

/** Các trận đã đá, mới nhất đứng đầu. So bằng Date.parse vì chuỗi ISO có thể khác múi giờ. */
export function playedMatches<T extends Match>(matches: readonly T[]): T[] {
  return matches
    .filter((match) => matchResult(match) !== null)
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
}

/** Số trận thua liên tiếp tính từ trận gần nhất. Hoà hoặc thắng cắt chuỗi. */
export function computeLosingStreak(matches: readonly Match[]): number {
  const played = playedMatches(matches)
  const streakEnd = played.findIndex((match) => matchResult(match) !== 'loss')
  return streakEnd === -1 ? played.length : streakEnd
}

export function goalDifference({ goalsFor, goalsAgainst }: TableRow): number {
  return goalsFor - goalsAgainst
}

/** Điểm → hiệu số → bàn thắng. Bằng nhau cả ba thì xếp theo tên để thứ tự không đổi giữa các lần render. */
export function sortTable(table: readonly TableRow[]): TableRow[] {
  return [...table].sort(
    (a, b) =>
      b.points - a.points ||
      goalDifference(b) - goalDifference(a) ||
      b.goalsFor - a.goalsFor ||
      a.team.localeCompare(b.team, 'vi'),
  )
}

/** Số đội xuống hạng cuối mùa. */
export const RELEGATION_SLOTS = 3

/** Chênh lệch = đội đang xét trừ đội ở vị trí mốc: âm là kém, dương là hơn. */
export type Gap = {
  position: number
  team: string
  points: number
  /** Dùng khi points = 0: bằng điểm thì hiệu số, rồi bàn thắng quyết định thứ hạng. */
  goalDifference: number
  goalsFor: number
}

export type StandingsDelta = {
  position: number
  inRelegationZone: boolean
  toSecondFromBottom: Gap
  /** So với vị trí cuối cùng còn trụ hạng. */
  toSafety: Gap
}

/** null khi đội không có trong bảng. */
export function standingsDelta(
  table: readonly TableRow[],
  team: string,
  relegationSlots = RELEGATION_SLOTS,
): StandingsDelta | null {
  if (relegationSlots < 1 || table.length <= relegationSlots) {
    throw new RangeError(`Bảng ${table.length} đội không thể có ${relegationSlots} suất xuống hạng`)
  }

  const sorted = sortTable(table)
  const index = sorted.findIndex((row) => row.team === team)
  const current = sorted[index]
  if (!current) return null

  const gapTo = (position: number): Gap => {
    const target = sorted[position - 1]!
    return {
      position,
      team: target.team,
      points: current.points - target.points,
      goalDifference: goalDifference(current) - goalDifference(target),
      goalsFor: current.goalsFor - target.goalsFor,
    }
  }

  const position = index + 1
  const lastSafePosition = sorted.length - relegationSlots
  return {
    position,
    inRelegationZone: position > lastSafePosition,
    toSecondFromBottom: gapTo(sorted.length - 1),
    toSafety: gapTo(lastSafePosition),
  }
}
