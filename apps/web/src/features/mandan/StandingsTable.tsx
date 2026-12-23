import { TEAM } from './matchday.ts'
import { goalDifference, RELEGATION_SLOTS, sortTable, type TableRow } from './streak.ts'

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0')

/** Mỗi vị trí đặc biệt đều có chữ, viền và nền: không chỉ dựa vào màu (WCAG 1.4.1). */
export function StandingsTable({ table }: { table: readonly TableRow[] }) {
  const rows = sortTable(table)
  const secondFromBottom = rows.length - 1
  const firstRelegated = rows.length - RELEGATION_SLOTS + 1

  return (
    <table className="standings">
      <caption>
        Bảng xếp hạng. {RELEGATION_SLOTS} đội cuối xuống hạng; bằng điểm thì xét hiệu số, rồi bàn thắng.
      </caption>
      <thead>
        <tr>
          <th scope="col">Hạng</th>
          <th scope="col">Đội</th>
          <th scope="col">Trận</th>
          <th scope="col">
            <abbr title="Bàn thắng">BT</abbr>
          </th>
          <th scope="col">
            <abbr title="Hiệu số">HS</abbr>
          </th>
          <th scope="col">Điểm</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const position = index + 1
          const classes = [
            position === secondFromBottom && 'standings-second-last',
            position === firstRelegated && 'standings-cutoff',
            row.team === TEAM && 'standings-current',
          ].filter(Boolean)
          return (
            <tr key={row.team} className={classes.join(' ') || undefined} aria-current={row.team === TEAM || undefined}>
              <td>{position}</td>
              <th scope="row">
                {row.team}
                {position === secondFromBottom && <span className="standings-tag">Áp chót</span>}
                {position >= firstRelegated && position !== secondFromBottom && (
                  <span className="standings-tag standings-tag--plain">Xuống hạng</span>
                )}
              </th>
              <td>{row.played}</td>
              <td>{row.goalsFor}</td>
              <td>{signed(goalDifference(row))}</td>
              <td>
                <strong>{row.points}</strong>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
