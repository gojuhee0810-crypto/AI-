/** @jsxRuntime automatic */
/** @jsxImportSource react */
//
// 결과 자리 인라인 오류가 실제로 그리는 마크업.
//
// 이 줄은 이미지·카피 두 곳에 복사돼 있었다. 하나로 모은 뒤에도 "색만으로 알리지
// 않는다"가 지켜지는지(붉은 면 안에 문구가 있는지)를 여기서 본다.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { InlineError } from './InlineError';

test('문구를 그대로 그린다', () => {
  const html = renderToStaticMarkup(<InlineError message="이미지 생성에 실패했어요. 잠시 후 다시 시도해주세요." />);
  assert.ok(html.includes('이미지 생성에 실패했어요. 잠시 후 다시 시도해주세요.'));
});

test('에러 면과 에러 글자 토큰을 함께 쓴다', () => {
  const html = renderToStaticMarkup(<InlineError message="x" />);
  assert.ok(html.includes('bg-error-surface'));
  assert.ok(html.includes('text-error'));
});

test('비어 있지 않은 문구가 면 안에 있다 (색만으로 알리지 않는다)', () => {
  const html = renderToStaticMarkup(<InlineError message="카피 생성에 실패했어요. 잠시 후 다시 시도해주세요." />);
  const text = html.replace(/<[^>]+>/g, '').trim();
  assert.ok(text.length > 0);
});

test('role="alert"로 결과 뒤늦게 나타난 실패를 스크린리더에 알린다', () => {
  const html = renderToStaticMarkup(<InlineError message="x" />);
  assert.ok(html.includes('role="alert"'));
});
