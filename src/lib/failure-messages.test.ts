import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COPY_FAILURE_MESSAGE,
  RETRY_HINT,
  UNCERTAIN_RESULT_NEXT,
  imageFailureLines,
} from './failure-messages';
import type { ImageStyleKey } from '@/types/image-generation';

const ALL: ImageStyleKey[] = ['style-1-3d-basic', 'style-2-2d-flat'];
const LABEL: Record<ImageStyleKey, string> = {
  'style-1-3d-basic': '3D 아이콘',
  'style-2-2d-flat': '2D 아이콘',
};

test('실패가 없으면 아무 말도 하지 않는다', () => {
  assert.deepEqual(imageFailureLines([], ALL, LABEL), []);
});

test('전부 실패하면 한 줄만, 다음 행동과 함께 말한다', () => {
  const lines = imageFailureLines(ALL, ALL, LABEL);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes(RETRY_HINT));
});

test('일부만 실패하면 실패한 쪽만 말하고, 만들어진 건 쓸 수 있다고 알린다', () => {
  const lines = imageFailureLines(['style-1-3d-basic'], ALL, LABEL);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith('3D 아이콘'), '실패한 스타일 이름으로 시작해야 한다');
  assert.ok(!lines[0].includes('2D 아이콘'), '성공한 쪽을 실패처럼 말하면 안 된다');
  assert.ok(lines[0].includes('그대로 쓸 수 있어요'));
});

test('실패 문구는 어느 경우에도 다음 행동(다시 시도)을 담는다', () => {
  const all = [
    COPY_FAILURE_MESSAGE,
    ...imageFailureLines(ALL, ALL, LABEL),
    ...imageFailureLines(['style-2-2d-flat'], ALL, LABEL),
  ];
  for (const message of all) {
    assert.ok(message.includes('다시 시도'), `다음 행동이 없다: ${message}`);
  }
});

test('불확실한 결과 안내는 막지 않고 다음 행동을 말한다', () => {
  assert.ok(UNCERTAIN_RESULT_NEXT.includes('그대로 쓸 수 있어요'));
  assert.ok(UNCERTAIN_RESULT_NEXT.includes('1단계'));
});
