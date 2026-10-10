/** @jsxRuntime automatic */
/** @jsxImportSource react */
//
// 불확실한 결과 안내가 화면에 실제로 그려지는가.
//
// 카피 API는 오브젝트와 혜택 업종이 안 맞을 때 warning을 만들어 주는데, 한동안
// 화면에 그걸 그리는 코드가 없어서(타입에만 있었다) 만든 신호가 사용자에게 닿지
// 않았다. 이 테스트는 "이유 + 다음 행동이 함께 나온다"를 지킨다.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResultNotice } from './ResultNotice';
import { UNCERTAIN_RESULT_LEAD, UNCERTAIN_RESULT_NEXT } from '@/lib/failure-messages';

const REASON = '오브젝트는 자동차지만 혜택은 예적금 관련입니다';

test('서버가 준 이유를 그대로 보여준다', () => {
  const html = renderToStaticMarkup(<ResultNotice reason={REASON} />);
  assert.ok(html.includes(REASON));
});

test('이유만 던지지 않고 다음 행동을 같이 말한다', () => {
  const html = renderToStaticMarkup(<ResultNotice reason={REASON} />);
  assert.ok(html.includes(UNCERTAIN_RESULT_LEAD));
  assert.ok(html.includes(UNCERTAIN_RESULT_NEXT));
});

test('에러가 아니라서 붉은 면이나 글자를 쓰지 않는다', () => {
  const html = renderToStaticMarkup(<ResultNotice reason={REASON} />);
  assert.ok(!html.includes('bg-error-surface'));
  assert.ok(!html.includes('text-error'));
});

test('스크린 리더에 상태로 읽힌다', () => {
  const html = renderToStaticMarkup(<ResultNotice reason={REASON} />);
  assert.ok(html.includes('role="status"'));
});
