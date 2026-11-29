// Design Ref: §3.1 Data Model — 오브젝트 입력 → 이미지 2종(스타일1+2) 생성 요청/응답 타입
// 2026-08-04: 스타일 3(듀얼 오브젝트) 범위 제외, 항상 스타일1+2 두 장을 함께 생성

export type ImageStyleKey = 'style-1-3d-basic' | 'style-2-2d-flat';

export interface GenerateImageRequest {
  /** prompt-compiler가 블루프린트로 보강할 실물/은유 오브젝트 */
  primaryObject: string;
  /**
   * 한 스타일만 다시 만든다. 일부 실패 뒤 실패한 칸의 "다시 생성하기"가 쓴다 —
   * 이미 만들어진 다른 스타일은 건드리지 않는다(생성마다 API 비용이 든다).
   * 비우면 두 스타일 모두 만든다.
   */
  regenerateStyle?: ImageStyleKey;
}

export interface GeneratedImage {
  style: ImageStyleKey;
  imageUrl: string;
  widthPx: 240;
  heightPx: 240;
  sizeBytes: number;
}

export interface GenerateImageResponse {
  images: GeneratedImage[];
  visualizationNote?: string;
  /** 요청한 스타일 중 일부만 실패했을 때, 성공한 이미지는 그대로 반환하고 실패한 스타일만 여기 담는다. */
  partialErrors?: Array<{ style: ImageStyleKey; message: string }>;
}

export interface GenerateImageErrorResponse {
  error: {
    code: 'INVALID_INPUT' | 'IMAGE_GENERATION_FAILED' | 'IMAGE_SPEC_VIOLATION';
    message: string;
    details?: Record<string, unknown>;
  };
}
