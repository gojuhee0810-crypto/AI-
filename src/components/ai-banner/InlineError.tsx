// 결과 자리 인라인 오류 — docs/guides/screen-decisions.md §3의 넷째 방식.
//
// 같은 분홍 줄이 이미지 단계와 카피 단계에 각각 복사돼 있었다. 두 곳에 있으면
// 반드시 갈라지므로 하나로 모았다. Figma의 `Inline Error` 컴포넌트와 1:1이다.
//
// 문구는 여기서 만들지 않는다 — failure-messages.ts가 "무엇이 안 됐는지 + 다음
// 행동"을 한 문장으로 만든다. 색만으로 알리지 않는다(원본의 예외 없는 규칙):
// 붉은 면 안에 반드시 문구가 있다.
//
// role="alert" — 실패는 사용자가 누른 버튼의 결과로 뒤늦게 나타나므로 스크린리더에도
// 바로 읽혀야 한다. 이 컴포넌트는 메시지가 있을 때만 마운트되니 빈 알림 영역은 생기지 않는다.
export function InlineError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg bg-error-surface px-4 py-3 text-[14px] leading-[22px] text-pretty text-error"
    >
      {message}
    </p>
  );
}
