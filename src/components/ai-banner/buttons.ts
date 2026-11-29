import type { ButtonTone } from '@/types/banner-flow';

// 여러 단계에서 같이 쓰는 버튼 스타일 — 디자인 시스템 §6-1.
//
// 단계마다 따로 적어두면 반드시 어긋난다. 실제로 "AI 생성" 버튼이 1단계는 48/radius24/
// Medium, 2단계는 54/radius27/SemiBold로 벌어져 있었다.

/**
 * "AI로 만들기" 버튼 — 각 단계 폼 아래 놓이는 전체폭 버튼.
 *
 * 어떤 색인지는 여기서 정하지 않는다 — resolveButtonTone이 정한 걸 받아 칠하기만
 * 한다. 화면이 스스로 판단하기 시작하면 반드시 어긋난다(세 번 겪었다).
 */
export function aiGenerateButtonClass(tone: ButtonTone): string {
  return [
    'flex h-12 w-full items-center justify-center gap-2 rounded-[24px] border',
    'text-[16px] leading-[26px] font-medium',
    // border-transparent는 TONE_CLASS 쪽으로 옮겼다 — 여기 두면 support의
    // border-line과 같은 자리(border-color)를 다투게 되어, 클래스 문자열
    // 뒤에 놓아도 이겼다 지는 게 Tailwind 컴파일 순서에 달려 있었다.
    'transition-[background-color,scale] duration-150 enabled:active:scale-[0.98]',
    'disabled:cursor-not-allowed',
    TONE_CLASS[tone],
  ].join(' ');
}

/**
 * 색 세 가지. 여기 없는 조합은 쓰지 않는다.
 *
 *   brand     지금 눌러야 진행된다. 화면에 하나만.
 *   support   누를 수 있지만 주인공은 아니다.
 *   disabled  정말 못 누른다. 라벨 32%.
 *
 * "다시 생성하기"처럼 누를 수 있는 버튼에 옅은 노랑을 쓰면 못 누르는 버튼과
 * 같은 색이 되어 구분이 사라진다. 실제로 그렇게 만들었다가 되돌렸다.
 *
 * support는 2026-08-18까지 `background/support`(#EFF2F4) 배경에 테두리가 없는
 * 원본 그대로였는데, 사용자가 실제로 눌러보고 "너무 옅어서 비활성처럼 보인다"고
 * 확인했다. 디자인 시스템 색 참조(`2-tokens/color.md` background/support 행)가
 * 이미 이 경우를 각주로 예상해뒀다 — "흰 배경+테두리 형태로 만들 때 (원본 아님)".
 * 처음엔 흰 배경(`bg-surface`)으로 바꿨는데 이번엔 반대로 "가시성이 떨어진다"고
 * 확인돼, 배경은 원래 쓰던 `bg-fill`(#EFF2F4)로 되돌리고 테두리(`border-line`,
 * `divider/grey300`)만 더했다 — 흰 배경이 아니라 "옅은 회색 배경 + 테두리"가
 * 최종형이다. disabled는 그대로 뒀다 — 이 세 버튼(AI 생성 2개 + 하단 CTA)은 전부
 * Primary 변형이라 `background/brand disabled`(옅은 노랑)가 스펙에 맞고, 그 옅은
 * 노랑의 대비 계산(2.14, 위 disabled 톤 주석 참조)도 이미 이 값을 전제로 했다.
 * 회색 disabled로 바꾸려면 그 계산부터 다시 해야 한다.
 */
/**
 * disabled 톤의 라벨이 조건부인 이유:
 *
 * 옅은 노랑 위 32% 검정은 대비가 **2.14**다. WCAG 1.4.3이 이걸 봐주는 건 정말로
 * 조작할 수 없는 요소일 때뿐인데, 우리 하단 CTA는 눌러서 "무엇이 비었는지"를
 * 알려주는 게 설계다(에러 표현 §3). 조작 가능한 버튼이라 면제 대상이 아니다.
 *
 * 그래서 32%는 `disabled:` 접두사에 둔다 — HTML disabled가 실제로 걸린 버튼(AI
 * 생성)에만 적용되고, 눌리는 버튼(하단 CTA)은 100%로 남는다. 정의는 하나인데
 * 두 경우가 각자 맞게 된다.
 */
export const TONE_CLASS: Record<ButtonTone, string> = {
  brand: 'border-transparent bg-brand text-ink enabled:hover:bg-[#f2df00]',
  // 흰 배경만으로는 옅어서 가시성이 떨어진다고 확인됐다(2026-08-18) — 흰 배경 대신
  // 원래 support 배경(bg-fill)에 테두리만 더했다. 두 속성 다 새 값이 아니라
  // 이미 쓰던 토큰이다.
  support: 'border-line bg-fill text-ink enabled:hover:border-ink-muted enabled:hover:bg-[#e5e9ec]',
  disabled: 'border-transparent bg-brand-disabled text-ink disabled:text-ink/32',
};

/**
 * 실패한 이미지 카드 우상단의 되돌리기 아이콘 버튼 — 원본 Button Icon(1-components/action/
 * button-icon.yaml): 46×46 정사각, radius/8, 아이콘 검정. 눌리는 영역은 아이콘이 아니라
 * 버튼 46px 전체다. 호버 때만 연한 면이 생기고, 비활성은 sunken 면 + 테두리(원본 그대로).
 *
 * 처음엔 32×32로 줄여 썼는데 옆의 48px 생성 버튼에 비해 너무 작았다. 카드 헤더 줄은 26px라
 * 46px를 그대로 넣으면 헤더가 커져 두 카드의 이미지 칸 높이가 어긋난다 — 위아래 음수
 * 여백(-my-2.5)으로 줄 높이는 지키고 눌리는 영역만 키운다.
 *
 * 2026-08-11에 카드마다 있던 글자 버튼 `다시 생성하기`를 걷은 이유는 카드의 주 액션
 * `고르기`와 뒤섞였기 때문이다. 만들지 못한 카드에는 고를 게 없어 그 자리가 비어
 * 있고, 아이콘 하나는 카드를 무겁게 하지 않는다. 성공한 카드에는 두지 않는다.
 */
export const RETRY_ICON_BUTTON = [
  '-my-2.5 flex size-[46px] shrink-0 items-center justify-center rounded-lg text-ink',
  'transition-[background-color,scale] duration-150 enabled:hover:bg-ink/[0.06] enabled:active:scale-[0.96]',
  'disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-sidebar',
].join(' ');

// Chip(CHIP_BASE·CHIP_OUTLINE)은 지웠다. 원본 Button은 md 36 / lg 48 두 크기뿐이라
// h-8·13px은 근거가 없었고, 문서가 "13/20은 Chip 전용"으로 허용해둔 예외가 오히려
// 스케일 이탈의 우회로가 됐다 — 2026-08-11 감사에서 13px 쓰임 4곳 중 칩은 0곳이고
// CHIP_* 는 한 번도 불리지 않았다. 인라인 액션이 필요하면 TEXT_BUTTON을 쓴다.

/**
 * 배경 없는 텍스트 버튼 — 원본 Button Text.
 *
 * 카드 안에서 한 항목에만 붙는 가벼운 액션에 쓴다. 칩보다 조용해서 카드의 주
 * 액션(고르기)을 가리지 않는다.
 *
 * 상하 패딩이 있는 건 장식이 아니다. 14px 글자만 두면 높이가 22px이라 WCAG 2.5.8의
 * 24×24에 못 미친다. min-h-6과 px-1로 눌리는 영역을 넓힌다.
 */
export const TEXT_BUTTON =
  'flex min-h-6 shrink-0 items-center gap-1 px-1 text-[14px] leading-[22px] font-medium text-ink underline underline-offset-4 transition-colors duration-150 hover:text-fill-strong';
