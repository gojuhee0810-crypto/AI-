// 라이브러리에 등록된 오브젝트는 서버를 거치지 않고 브라우저가 정적 파일을 바로 쓴다.
//
// 왜: 등록된 이미지는 만들 게 없는데도 /api/generate-image를 거치고 있었다. 그래서
// 서버 함수가 죽으면(2026-09-18부터 배포본에서 500) 이미 가진 자동차 그림조차
// "생성 실패"가 됐다. 파일을 읽어 규격에 맞추는 일은 브라우저가 할 수 있다 —
// 서버·API 키·비용 어느 것도 필요 없다.
//
// 서버 API는 라이브러리에 없는 스타일이 있을 때만 부른다. 라우트의 라이브러리 분기는
// 그대로 둔다(다른 호출자가 있어도 같은 결과가 나오게).

import { findLibraryAsset } from '@/lib/asset-library';
import { findStyle2LibraryAsset } from '@/lib/style2-asset-library';
import { fitToBannerSpec } from '@/lib/banner-image-client';
import { BANNER_IMAGE_PX } from '@/lib/banner-image-spec';
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  GeneratedImage,
  ImageStyleKey,
} from '@/types/image-generation';

const ALL_STYLES: ImageStyleKey[] = ['style-1-3d-basic', 'style-2-2d-flat'];

/** 이 오브젝트·스타일에 등록해 둔 이미지의 공개 경로. 없으면 null. */
export function findLibraryPath(style: ImageStyleKey, primaryObject: string): string | null {
  const match =
    style === 'style-1-3d-basic'
      ? findLibraryAsset(primaryObject)
      : findStyle2LibraryAsset(primaryObject);
  return match?.path ?? null;
}

/** 정적 파일을 읽어 배너 규격(240×240 PNG)으로 맞춘다. 브라우저 전용. */
async function loadLibraryImage(style: ImageStyleKey, path: string): Promise<GeneratedImage> {
  const imageUrl = await fitToBannerSpec(path);
  const base64 = imageUrl.slice(imageUrl.indexOf(',') + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return {
    style,
    imageUrl,
    widthPx: BANNER_IMAGE_PX,
    heightPx: BANNER_IMAGE_PX,
    sizeBytes: (base64.length / 4) * 3 - padding,
  };
}

/**
 * 라이브러리를 먼저 쓰고, 남는 스타일만 서버에 요청한다.
 *
 * 서버 요청이 실패해도 라이브러리에서 얻은 이미지는 돌려준다 — 한쪽만 등록된
 * 오브젝트에서 서버가 죽었다고 가진 그림까지 버릴 이유가 없다. 하나도 못 얻으면
 * 서버 오류를 그대로 던진다.
 */
export async function generateImages(
  body: GenerateImageRequest,
  requestServer: (body: GenerateImageRequest) => Promise<GenerateImageResponse>,
  loadLibrary: typeof loadLibraryImage = loadLibraryImage,
): Promise<GenerateImageResponse> {
  const styles = body.regenerateStyle ? [body.regenerateStyle] : ALL_STYLES;

  const local = await Promise.all(
    styles.map(async (style) => {
      const path = findLibraryPath(style, body.primaryObject);
      if (!path) return null;
      // 파일을 못 읽으면 서버에 맡긴다.
      return loadLibrary(style, path).catch(() => null);
    }),
  );
  const found = local.filter((image): image is GeneratedImage => image !== null);
  const missing = styles.filter((style) => !found.some((image) => image.style === style));

  if (missing.length === 0) return { images: found };
  if (found.length === 0) return requestServer(body);

  try {
    // 여기 왔으면 두 스타일 중 하나만 비었다 — 그 하나만 요청한다(비용이 드는 호출이다).
    const remote = await requestServer({ ...body, regenerateStyle: missing[0] });
    const created = remote.images.filter((image) => missing.includes(image.style));
    return {
      images: styles.flatMap(
        (style) => [...found, ...created].find((image) => image.style === style) ?? [],
      ),
      ...(remote.partialErrors ? { partialErrors: remote.partialErrors } : {}),
    };
  } catch {
    return {
      images: found,
      partialErrors: missing.map((style) => ({ style, message: '' })),
    };
  }
}
