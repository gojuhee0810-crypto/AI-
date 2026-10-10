import { UNCERTAIN_RESULT_LEAD, UNCERTAIN_RESULT_NEXT } from '@/lib/failure-messages';

// 결과는 나왔지만 확신이 낮을 때의 안내(예: 오브젝트와 혜택 업종이 안 맞음).
//
// 막지 않는다 — 결과는 그대로 아래에 있고, 이유 한 줄과 다음 행동만 위에 둔다.
// 에러가 아니라서 붉게 칠하지 않고 이미 쓰는 중립 면(bg-sidebar)을 쓴다. 원본
// Blockquote의 Info 변형(연파랑)은 원본 화면에 근거가 없는 확장이고 코드에도 그
// 토큰이 없어서, 이 한 곳 때문에 새 색을 들이지 않았다.
// 색만으로 알리지 않는다 — 앞의 "확인해 주세요"가 문구로 먼저 말한다.
export function ResultNotice({ reason }: { reason: string }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-1 rounded-lg bg-sidebar px-4 py-3 text-[14px] leading-[22px] text-pretty text-ink"
    >
      <p className="font-medium">{UNCERTAIN_RESULT_LEAD}</p>
      <p>{reason}</p>
      <p className="text-ink-muted">{UNCERTAIN_RESULT_NEXT}</p>
    </div>
  );
}
