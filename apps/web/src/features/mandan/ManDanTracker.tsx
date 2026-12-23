import { useId } from 'react'
import { FanReactions } from './FanReactions.tsx'
import { describeGap, resultLabel, TEAM } from './matchday.ts'
import { MOCK_MATCHDAY } from './mockMatchday.ts'
import { StandingsTable } from './StandingsTable.tsx'
import { computeLosingStreak, matchResult, playedMatches, standingsDelta } from './streak.ts'
import { useMatchday } from './useMatchday.ts'
import './mandan.css'

const RECENT_MATCHES = 5
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })

export default function ManDanTracker() {
  const { state, dispatch, connection } = useMatchday(MOCK_MATCHDAY)
  const headingId = useId()
  const streak = computeLosingStreak(state.matches)
  const delta = standingsDelta(state.table, TEAM)

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>{TEAM} Tracker</h2>

      <div className="card streak">
        {/* role="status": trình đọc màn hình đọc lại khi có kết quả mới qua Pusher. */}
        <p role="status" className="streak-counter">
          <span className="streak-number">{streak}</span> trận thua liên tiếp
        </p>
        <h3 id={`${headingId}-recent`}>{RECENT_MATCHES} trận gần nhất</h3>
        <ol className="recent-matches" aria-labelledby={`${headingId}-recent`}>
          {playedMatches(state.matches)
            .slice(0, RECENT_MATCHES)
            .map((match) => (
              <li key={match._id}>
                <span className={`result result--${matchResult(match)}`}>{resultLabel(match)}</span>{' '}
                {match.goalsFor}–{match.goalsAgainst} {match.home ? 'tiếp' : 'trên sân'} {match.opponent} ·{' '}
                <time dateTime={match.playedAt}>{dateFormat.format(new Date(match.playedAt))}</time>
              </li>
            ))}
        </ol>
      </div>

      <div className="card">
        {delta && (
          <dl className="gaps">
            <div>
              <dt>Thứ hạng</dt>
              <dd>
                {delta.position}/{state.table.length}
                {delta.inRelegationZone && ', trong khu xuống hạng'}
              </dd>
            </div>
            <div>
              <dt>So với áp chót (hạng {delta.toSecondFromBottom.position})</dt>
              <dd>{describeGap(delta.toSecondFromBottom, delta.position)}</dd>
            </div>
            <div>
              <dt>So với vị trí an toàn (hạng {delta.toSafety.position})</dt>
              <dd>{describeGap(delta.toSafety, delta.position)}</dd>
            </div>
          </dl>
        )}
        <StandingsTable table={state.table} />
      </div>

      <FanReactions reactions={state.reactions} onSeen={(id) => dispatch({ type: 'reaction-seen', id })} />

      <p className="muted">
        Dữ liệu mẫu, giải đấu hư cấu. Realtime: {connection === 'disabled' ? 'chưa cấu hình Pusher' : connection}
      </p>
    </section>
  )
}
