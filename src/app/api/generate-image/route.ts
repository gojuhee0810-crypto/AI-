// Design Ref: §3 API — 오브젝트 입력 → 스타일1(3D)+스타일2(2D) 이미지 생성.
// 각 스타일: 라이브러리 우선(findLibraryAsset/findStyle2LibraryAsset) → 없으면 동적 생성.
// 2026-08-05: Supabase Storage 연동 전이라 이미지는 base64 data URL로 반환한다 —
// 프로젝트에 Supabase 키가 연결되면 업로드 후 실제 URL을 반환하도록 교체할 것.

import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';

// Gemini/OpenAI 생성 + 배경 제거가 Vercel 기본 제한(10초)보다 오래 걸릴 수 있다.
export const maxDuration = 60;
import path from 'path';
import { toBannerPng } from '@/lib/banner-image';
import { findLibraryAsset } from '@/lib/asset-library';
import { findStyle2LibraryAsset } from '@/lib/style2-asset-library';
import { generateStyle2Dynamic } from '@/lib/style2-generate';
import { isMockMode, mockDelay, mockImages } from '@/lib/mock-mode';
import { API_LIMITS, GENERATION_FAILED_MESSAGE, checkRequired } from '@/lib/api-input';
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  GenerateImageErrorResponse,
  GeneratedImage,
  ImageStyleKey,
} from '@/types/image-generation';

function errorResponse(
  code: GenerateImageErrorResponse['error']['code'],
  message: string,
  status: number,
): NextResponse<GenerateImageErrorResponse> {
  return NextResponse.json({ error: { code, message } }, { status });
}

async function libraryImageToGeneratedImage(
  style: ImageStyleKey,
  publicPath: string,
): Promise<GeneratedImage> {
  const absolutePath = path.join(process.cwd(), 'public', publicPath);
  // 라이브러리 원본은 240×240이 아닐 수 있으므로(예: 1024×1536) 항상 규격에 맞춘다.
  const { buffer, sizeBytes } = await toBannerPng(await readFile(absolutePath));
  return bufferToGeneratedImage(style, buffer, sizeBytes);
}

// style-1 미등록 오브젝트는 무거운 배경제거 의존성을 쓰는 별도 함수로 넘긴다
// (이 파일의 용량 제한 문제 — 상단 Design Ref 참고).
async function generateStyle1DynamicRemote(primaryObject: string, requestUrl: string): Promise<GeneratedImage> {
  const target = new URL('/api/generate-image-style1-dynamic', requestUrl);
  const res = await fetch(target, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ primaryObject }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? `style-1 동적 생성 실패 (${res.status})`);
  }
  const { imageBase64, sizeBytes } = (await res.json()) as { imageBase64: string; sizeBytes: number };
  return bufferToGeneratedImage('style-1-3d-basic', Buffer.from(imageBase64, 'base64'), sizeBytes);
}

function bufferToGeneratedImage(style: ImageStyleKey, buffer: Buffer, sizeBytes: number): GeneratedImage {
  return {
    style,
    imageUrl: `data:image/png;base64,${buffer.toString('base64')}`,
    widthPx: 240,
    heightPx: 240,
    sizeBytes,
  };
}

export async function POST(request: Request): Promise<NextResponse<GenerateImageResponse | GenerateImageErrorResponse>> {
  let body: GenerateImageRequest;
  try {
    body = await request.json();
  } catch {
    return errorResponse('INVALID_INPUT', '요청 본문이 올바른 JSON이 아닙니다.', 400);
  }

  const invalid = checkRequired('primaryObject', body.primaryObject, API_LIMITS.objectTag);
  if (invalid) return errorResponse('INVALID_INPUT', invalid, 400);
  const { primaryObject } = body;

  const ALL_STYLES: ImageStyleKey[] = ['style-1-3d-basic', 'style-2-2d-flat'];
  // 모르는 값은 조용히 전부 만들지 않고 거절한다 — 비용이 드는 호출이다.
  if (body.regenerateStyle !== undefined && !ALL_STYLES.includes(body.regenerateStyle)) {
    return errorResponse('INVALID_INPUT', '알 수 없는 이미지 스타일입니다.', 400);
  }
  const stylesToGenerate: ImageStyleKey[] = body.regenerateStyle ? [body.regenerateStyle] : ALL_STYLES;

  // 라이브러리에 있는 오브젝트는 외부 호출이 없고, 미등록 오브젝트만 Gemini/OpenAI를
  // 부른다. MOCK_AI=1이면 전부 건너뛴다.
  if (isMockMode()) {
    console.warn('[generate-image] MOCK_AI=1 — 실제 호출 없이 목업 이미지를 반환합니다.');
    await mockDelay();
    return NextResponse.json({ images: mockImages(stylesToGenerate) });
  }

  async function generateOneStyle(style: ImageStyleKey): Promise<GeneratedImage> {
    if (style === 'style-1-3d-basic') {
      const libraryMatch = findLibraryAsset(primaryObject);
      if (libraryMatch) {
        return libraryImageToGeneratedImage('style-1-3d-basic', `/images/library/${path.basename(libraryMatch.path)}`);
      }
      return generateStyle1DynamicRemote(primaryObject, request.url);
    }
    const libraryMatch = findStyle2LibraryAsset(primaryObject);
    if (libraryMatch) {
      return libraryImageToGeneratedImage('style-2-2d-flat', `/images/library-2d/${path.basename(libraryMatch.path)}`);
    }
    const { buffer, sizeBytes } = await generateStyle2Dynamic(primaryObject);
    return bufferToGeneratedImage('style-2-2d-flat', buffer, sizeBytes);
  }

  // 스타일마다 독립적으로 시도한다 — 하나가 실패해도(예: 스타일2 실패) 이미 만들어진
  // 다른 스타일(예: 스타일1, 이미 API 비용이 든 결과)까지 통째로 버리지 않는다.
  const settled = await Promise.allSettled(stylesToGenerate.map((style) => generateOneStyle(style)));

  const images: GeneratedImage[] = [];
  const partialErrors: NonNullable<GenerateImageResponse['partialErrors']> = [];

  settled.forEach((result, index) => {
    const style = stylesToGenerate[index];
    if (result.status === 'fulfilled') {
      images.push(result.value);
    } else {
      // 원문은 로그에만 남긴다 — 응답에 실으면 상위 URL·조직 ID·키 조각이
      // 브라우저까지 가고, 이 문구는 화면에 그대로 노출된다.
      console.error(`[generate-image] ${style} 생성 실패:`, result.reason);
      partialErrors.push({ style, message: GENERATION_FAILED_MESSAGE });
    }
  });

  if (images.length === 0) {
    return errorResponse('IMAGE_GENERATION_FAILED', GENERATION_FAILED_MESSAGE, 502);
  }

  const response: GenerateImageResponse = {
    images,
    ...(partialErrors.length > 0 ? { partialErrors } : {}),
  };
  return NextResponse.json(response);
}
