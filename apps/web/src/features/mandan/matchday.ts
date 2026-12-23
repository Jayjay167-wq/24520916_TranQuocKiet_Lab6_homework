import { z } from 'zod'
import { matchResult, playedMatches, RELEGATION_SLOTS, type Gap, type Match, type TableRow } from './streak.ts'

export const TEAM = 'Man Dan FC'

const Goals = z.number().int().min(0).max(30)

const ManDanMatchSchema = z.object({
  _id: z.string().min(1),
  opponent: z.string().trim().min(1).max(40),
  home: z.boolean(),
  playedAt: z.iso.datetime({ offset: true }),
  goalsFor: Goals,
  goalsAgainst: Goals,
}) satisfies z.ZodType<Match>

const TableSchema = z
  .array(
    z.object({
      team: z.string().trim().min(1).max(40),
      played: z.number().int().nonnegative(),
      goalsFor: z.number().int().nonnegative(),
      goalsAgainst: z.number().int().nonnegative(),
      points: z.number().int(),
    }) satisfies z.ZodType<TableRow>,
  )
  .min(RELEGATION_SLOTS + 1)
  .refine((table) => new Set(table.map(({ team }) => team)).size === table.length, { error: 'Bảng có đội bị trùng' })
  .refine((table) => table.some(({ team }) => team === TEAM), { error: `Bảng thiếu ${TEAM}` })

const FanReactionSchema = z.object({
  _id: z.string().min(1),
  username: z.string().trim().min(1).max(30),
  mood: z.enum(['angry', 'sad', 'joking', 'hopeful']),
  text: z.string().trim().min(1).max(280),
  seen: z.boolean().default(false),
})

/** Payload của Pusher `mandan` / `matchday`: kết quả một trận kèm bảng xếp hạng mới sau trận đó. */
export const MatchdaySchema = z.object({
  match: ManDanMatchSchema,
  table: TableSchema,
  reactions: z.array(FanReactionSchema).max(20).default([]),
})

export type ManDanMatch = z.infer<typeof ManDanMatchSchema>
export type FanReaction = z.infer<typeof FanReactionSchema>

export type MatchdayState = {
  matches: readonly ManDanMatch[]
  table: readonly TableRow[]
  /** Phản ứng sau trận gần nhất. */
  reactions: readonly FanReaction[]
}

export type MatchdayAction = { type: 'matchday'; payload: unknown } | { type: 'reaction-seen'; id: string }

export function matchdayReducer(state: MatchdayState, action: MatchdayAction): MatchdayState {
  if (action.type === 'reaction-seen') {
    return {
      ...state,
      reactions: state.reactions.map((reaction) =>
        reaction._id === action.id ? { ...reaction, seen: true } : reaction,
      ),
    }
  }

  const parsed = MatchdaySchema.safeParse(action.payload)
  if (!parsed.success) return state
  const { match, table, reactions } = parsed.data

  // Trùng _id là ban tổ chức sửa tỉ số: thay trận cũ, không đếm thêm một trận thua.
  const matches = [...state.matches.filter(({ _id }) => _id !== match._id), match]
  // Pusher không đảm bảo thứ tự: event của trận cũ tới muộn không được ghi đè bảng mới hơn.
  const isLatest = playedMatches(matches)[0]?._id === match._id
  return isLatest ? { matches, table, reactions } : { ...state, matches }
}

const RESULT_LABEL = { win: 'Thắng', draw: 'Hoà', loss: 'Thua' } as const

export function resultLabel(match: Match): string {
  const result = matchResult(match)
  return result ? RESULT_LABEL[result] : 'Chưa đá'
}

/** "Kém 3 điểm", hoặc chỉ số phụ khi bằng điểm. */
export function describeGap(gap: Gap, currentPosition: number): string {
  if (gap.position === currentPosition) return 'Đang ở đúng vị trí này'
  const compare = (value: number, unit: string) => `${value < 0 ? 'Kém' : 'Hơn'} ${Math.abs(value)} ${unit}`
  if (gap.points !== 0) return compare(gap.points, 'điểm')
  if (gap.goalDifference !== 0) return `Bằng điểm, ${compare(gap.goalDifference, 'hiệu số').toLowerCase()}`
  if (gap.goalsFor !== 0) return `Bằng điểm và hiệu số, ${compare(gap.goalsFor, 'bàn thắng').toLowerCase()}`
  return 'Ngang bằng mọi chỉ số'
}
