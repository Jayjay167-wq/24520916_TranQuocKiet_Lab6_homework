import type { MatchdayState } from './matchday.ts'

// Giải hư cấu, mô phỏng 12 vòng nên các con số khớp nhau: điểm và bàn thắng của Man Dan FC
// trong bảng đúng bằng tổng của 12 trận bên dưới (matchday.test.ts kiểm điều này).
export const MOCK_MATCHDAY: MatchdayState = {
  matches: [
    { _id: 'v01', opponent: 'Sông Hồng FC', home: true, playedAt: '2026-10-04T12:00:00.000Z', goalsFor: 0, goalsAgainst: 0 },
    { _id: 'v02', opponent: 'Cầu Rồng FC', home: true, playedAt: '2026-10-11T12:00:00.000Z', goalsFor: 3, goalsAgainst: 1 },
    { _id: 'v03', opponent: 'Cao Nguyên FC', home: false, playedAt: '2026-10-18T12:00:00.000Z', goalsFor: 2, goalsAgainst: 0 },
    { _id: 'v04', opponent: 'Cảng Bắc FC', home: true, playedAt: '2026-10-25T12:00:00.000Z', goalsFor: 0, goalsAgainst: 2 },
    { _id: 'v05', opponent: 'Biển Xanh United', home: false, playedAt: '2026-11-01T12:00:00.000Z', goalsFor: 1, goalsAgainst: 1 },
    { _id: 'v06', opponent: 'Hải Đăng FC', home: false, playedAt: '2026-11-08T12:00:00.000Z', goalsFor: 1, goalsAgainst: 1 },
    { _id: 'v07', opponent: 'Sao Đêm FC', home: true, playedAt: '2026-11-15T12:00:00.000Z', goalsFor: 1, goalsAgainst: 0 },
    { _id: 'v08', opponent: 'Đồng Bằng City', home: false, playedAt: '2026-11-22T12:00:00.000Z', goalsFor: 0, goalsAgainst: 1 },
    { _id: 'v09', opponent: 'Phố Núi FC', home: true, playedAt: '2026-11-29T12:00:00.000Z', goalsFor: 0, goalsAgainst: 2 },
    { _id: 'v10', opponent: 'Sông Hồng FC', home: false, playedAt: '2026-12-06T12:00:00.000Z', goalsFor: 0, goalsAgainst: 2 },
    { _id: 'v11', opponent: 'Cầu Rồng FC', home: false, playedAt: '2026-12-13T12:00:00.000Z', goalsFor: 0, goalsAgainst: 1 },
    { _id: 'v12', opponent: 'Cao Nguyên FC', home: true, playedAt: '2026-12-20T12:00:00.000Z', goalsFor: 1, goalsAgainst: 2 },
  ],
  table: [
    { team: 'Sông Hồng FC', played: 12, goalsFor: 21, goalsAgainst: 13, points: 23 },
    { team: 'Phố Núi FC', played: 12, goalsFor: 23, goalsAgainst: 21, points: 21 },
    { team: 'Cao Nguyên FC', played: 12, goalsFor: 15, goalsAgainst: 16, points: 21 },
    { team: 'Biển Xanh United', played: 12, goalsFor: 21, goalsAgainst: 18, points: 20 },
    { team: 'Cảng Bắc FC', played: 12, goalsFor: 20, goalsAgainst: 19, points: 19 },
    { team: 'Đồng Bằng City', played: 12, goalsFor: 18, goalsAgainst: 18, points: 16 },
    { team: 'Hải Đăng FC', played: 12, goalsFor: 18, goalsAgainst: 19, points: 15 },
    { team: 'Sao Đêm FC', played: 12, goalsFor: 21, goalsAgainst: 19, points: 13 },
    { team: 'Man Dan FC', played: 12, goalsFor: 9, goalsAgainst: 13, points: 12 },
    { team: 'Cầu Rồng FC', played: 12, goalsFor: 13, goalsAgainst: 23, points: 11 },
  ],
  reactions: [
    { _id: 'r1', username: 'fan.cung.2008', mood: 'angry', text: 'Dẫn trước rồi vẫn thua ngược. Năm trận liền rồi, ai đó tắt máy hộ tôi với!', seen: false },
    { _id: 'r2', username: 'ghe.khandai.b12', mood: 'sad', text: 'Mưa vẫn đi, thua vẫn đi. Hôm nay về sớm mười phút, xin lỗi đội.', seen: false },
    { _id: 'r3', username: 'thong.ke.vien', mood: 'joking', text: 'Tin vui: chúng ta vẫn hơn đội chót đúng 1 điểm. Phong độ ổn định nhất giải!', seen: false },
    { _id: 'r4', username: 'lac.quan.fc', mood: 'hopeful', text: 'Kém vị trí an toàn có 3 điểm. Một trận thắng là thở được, tuần sau gặp nhau trên sân nhé.', seen: false },
  ],
}
