import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { findLibraryPath, generateImages } from '@/lib/generate-images';
import type { GenerateImageRequest, GeneratedImage, ImageStyleKey } from '@/types/image-generation';

const image = (style: ImageStyleKey, imageUrl: string): GeneratedImage => ({
  style,
  imageUrl,
  widthPx: 240,
  heightPx: 240,
  sizeBytes: 100,
});

const fromLibrary = async (style: ImageStyleKey, url: string) => image(style, url);

function fakeServer(fail = false) {
  const calls: GenerateImageRequest[] = [];
  const request = async (body: GenerateImageRequest) => {
    calls.push(body);
    if (fail) throw new Error('서버 실패');
    const styles: ImageStyleKey[] = body.regenerateStyle
      ? [body.regenerateStyle]
      : ['style-1-3d-basic', 'style-2-2d-flat'];
    return { images: styles.map((s) => image(s, 'server')) };
  };
  return { calls, request };
}

test('자동차는 두 스타일 모두 등록돼 있고 파일도 있다', () => {
  for (const style of ['style-1-3d-basic', 'style-2-2d-flat'] as const) {
    const found = findLibraryPath(style, '자동차');
    assert.ok(found, `${style} 매핑 없음`);
    assert.ok(existsSync(path.join(process.cwd(), 'public', found)), `${found} 파일 없음`);
  }
});

test('등록된 오브젝트는 서버를 부르지 않는다', async () => {
  const server = fakeServer(true); // 서버가 죽어 있어도 성공해야 한다
  const result = await generateImages({ primaryObject: '자동차' }, server.request, fromLibrary);

  assert.equal(server.calls.length, 0);
  assert.deepEqual(
    result.images.map((i) => i.style),
    ['style-1-3d-basic', 'style-2-2d-flat'],
  );
});

test('등록 안 된 오브젝트는 요청을 그대로 서버에 넘긴다', async () => {
  const server = fakeServer();
  await generateImages({ primaryObject: '우주선' }, server.request, fromLibrary);
  assert.deepEqual(server.calls, [{ primaryObject: '우주선' }]);
});

test('한쪽만 등록됐으면 없는 스타일만 서버에 요청한다', async () => {
  // '치아'는 2D에만 있다
  const server = fakeServer();
  const result = await generateImages({ primaryObject: '치아' }, server.request, fromLibrary);

  assert.deepEqual(server.calls, [{ primaryObject: '치아', regenerateStyle: 'style-1-3d-basic' }]);
  assert.deepEqual(
    result.images.map((i) => i.style),
    ['style-1-3d-basic', 'style-2-2d-flat'],
  );
});

test('서버가 실패해도 라이브러리 이미지는 남긴다', async () => {
  const server = fakeServer(true);
  const result = await generateImages({ primaryObject: '치아' }, server.request, fromLibrary);

  assert.deepEqual(result.images.map((i) => i.style), ['style-2-2d-flat']);
  assert.deepEqual(result.partialErrors?.map((e) => e.style), ['style-1-3d-basic']);
});

test('파일을 못 읽으면 서버에 맡긴다', async () => {
  const server = fakeServer();
  await generateImages({ primaryObject: '자동차' }, server.request, async () => {
    throw new Error('404');
  });
  assert.equal(server.calls.length, 1);
});
