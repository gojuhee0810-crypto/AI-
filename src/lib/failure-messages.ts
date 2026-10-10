// 실패했을 때 화면이 하는 말. 무엇이 안 됐는지와 다음에 할 일을 한 문장에 함께 둔다.
//
// 이미지 쪽 catch는 "이미지 생성에 실패했습니다."뿐이라, 서버가 주는 "잠시 후 다시
// 시도해주세요"와 달리 다음 행동이 없었다. 문구가 화면마다 흩어져 있으면 한쪽만
// 빠지므로 여기 한 곳에 모으고, 테스트가 "다시 시도" 안내가 빠진 문구를 잡는다.

import type { ImageStyleKey } from '@/types/image-generation';

export const RETRY_HINT = '잠시 후 다시 시도해주세요.';

export const COPY_FAILURE_MESSAGE = `카피 생성에 실패했어요. ${RETRY_HINT}`;

/**
 * 이미지 실패 문구. 전부 실패하면 한 줄, 일부만 실패하면 실패한 쪽만 말하고
 * 만들어진 건 그대로 쓸 수 있다고 알린다(이미 만든 결과는 버리지 않는다).
 */
export function imageFailureLines(
  failedStyles: ImageStyleKey[],
  allStyles: ImageStyleKey[],
  labelOf: Record<ImageStyleKey, string>,
): string[] {
  if (failedStyles.length === 0) return [];
  if (failedStyles.length >= allStyles.length) {
    return [`이미지 생성에 실패했어요. ${RETRY_HINT}`];
  }
  return failedStyles.map(
    (style) => `${labelOf[style]} 생성에 실패했어요. 만들어진 이미지는 그대로 쓸 수 있어요. ${RETRY_HINT}`,
  );
}

/** 결과는 나왔지만 확신이 낮을 때 — 막지 않고, 이유와 다음 행동을 같이 말한다. */
export const UNCERTAIN_RESULT_LEAD = '확인해 주세요';
export const UNCERTAIN_RESULT_NEXT = '카피는 그대로 쓸 수 있어요. 오브젝트를 바꾸려면 1단계로 돌아가세요.';
