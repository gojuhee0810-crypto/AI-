// 실패했을 때 화면이 하는 말. 무엇이 안 됐는지와 다음에 할 일을 한 문장에 함께 둔다.
//
// 이미지 쪽 catch는 "이미지 생성에 실패했습니다."뿐이라, 서버가 주는 "잠시 후 다시
// 시도해주세요"와 달리 다음 행동이 없었다. 문구가 화면마다 흩어져 있으면 한쪽만
// 빠지므로 여기 한 곳에 모으고, 테스트가 "다시 시도" 안내가 빠진 문구를 잡는다.

import type { ImageStyleKey } from '@/types/image-generation';

export const RETRY_HINT = '잠시 후 다시 시도해 주세요.';

export const COPY_FAILURE_MESSAGE = `문구를 생성하지 못했어요. ${RETRY_HINT}`;

/**
 * 카피 실패 문구. 다시 만들다 실패했으면(이전 결과가 화면에 남아 있으면) 그건 그대로
 * 쓸 수 있다고 알린다 — 재시도가 실패해도 이미 만든 결과는 버리지 않는다.
 */
export function copyFailureMessage(hasPreviousResults: boolean): string {
  return hasPreviousResults
    ? `문구를 생성하지 못했어요. 이전 문구는 그대로 쓸 수 있어요. ${RETRY_HINT}`
    : COPY_FAILURE_MESSAGE;
}

/**
 * 일부만 실패했을 때 만들지 못한 칸 **안에** 놓는 말. 어느 스타일인지는 카드 라벨이 이미
 * 말하고, 카드 밖에는 줄을 두지 않는다 — 같은 사실이 세 번 나오지 않게.
 *
 * 우상단 되돌리기를 눌러 또 실패하면(`retried`) 문구가 달라야 한다 — 같은 문구면 눌러도
 * 아무 일도 없었던 것처럼 보인다.
 */
export function imageSlotFailureMessage(retried: boolean, label: string): string {
  // 스타일 이름은 "3D 아이콘"·"2D 아이콘"이라 받침이 같다(조사 "을").
  return retried ? `${label}을 생성하지 못했어요. ${RETRY_HINT}` : '생성하지 못했어요.';
}

/**
 * 이미지 실패 문구 — **전부 실패했을 때만** 줄로 알린다.
 *
 * 일부만 실패하면 여기서 말하지 않는다(빈 배열) — 만들지 못한 칸이 직접 말한다
 * (imageSlotFailureMessage).
 *
 * `hasPreviousResults`는 전부 실패했는데 이전에 만든 이미지가 화면에 남아 있을 때다.
 * 그 이미지와 선택은 그대로 두므로 "그대로 쓸 수 있다"고 말해야 사실과 맞는다.
 */
export function imageFailureLines(
  failedStyles: ImageStyleKey[],
  allStyles: ImageStyleKey[],
  hasPreviousResults = false,
): string[] {
  if (failedStyles.length === 0) return [];
  if (failedStyles.length >= allStyles.length) {
    return [
      hasPreviousResults
        ? `이미지를 생성하지 못했어요. 이전에 만든 이미지는 그대로 쓸 수 있어요. ${RETRY_HINT}`
        : `이미지를 생성하지 못했어요. ${RETRY_HINT}`,
    ];
  }
  return [];
}

/**
 * 카피 수정 중 글자수가 한도를 넘었을 때(필드 인라인 오류 사유).
 * 라벨은 "서브타이틀"·"메인타이틀"뿐이라 받침이 같다 — 조사는 "은"으로 고정한다.
 */
export function copyOverLimitMessage(label: '서브타이틀' | '메인타이틀', limit: number): string {
  return `${label}은 ${limit}자까지 입력할 수 있어요.`;
}
