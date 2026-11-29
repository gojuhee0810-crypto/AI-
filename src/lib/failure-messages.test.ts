import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COPY_FAILURE_MESSAGE,
  RETRY_HINT,
  copyFailureMessage,
  copyOverLimitMessage,
  imageFailureLines,
  imageSlotFailureMessage,
} from './failure-messages';
import type { ImageStyleKey } from '@/types/image-generation';

const ALL: ImageStyleKey[] = ['style-1-3d-basic', 'style-2-2d-flat'];

test('실패가 없으면 아무 말도 하지 않는다', () => {
  assert.deepEqual(imageFailureLines([], ALL), []);
});

test('전부 실패하면 한 줄만, 다음 행동과 함께 말한다', () => {
  const lines = imageFailureLines(ALL, ALL);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes(RETRY_HINT));
});

test('일부만 실패하면 이 함수는 말하지 않는다 — 만들지 못한 칸이 직접 말한다', () => {
  assert.deepEqual(imageFailureLines(['style-1-3d-basic'], ALL), []);
});

test('칸 안 문구는 되돌리기가 또 실패하면 다른 문구로 알린다', () => {
  const first = imageSlotFailureMessage(false, '3D 아이콘');
  const again = imageSlotFailureMessage(true, '3D 아이콘');
  assert.notEqual(first, again, '같은 문구면 눌러도 반응이 없어 보인다');
  assert.ok(again.includes('다시 시도'));
});

test('실패 문구는 어느 경우에도 다음 행동(다시 시도)을 담는다', () => {
  const all = [
    COPY_FAILURE_MESSAGE,
    copyFailureMessage(true),
    ...imageFailureLines(ALL, ALL),
    ...imageFailureLines(ALL, ALL, true),
    imageSlotFailureMessage(true, '2D 아이콘'),
  ];
  for (const message of all) {
    assert.ok(message.includes('다시 시도'), `다음 행동이 없다: ${message}`);
  }
});

test('이전 결과가 남아 있으면 그건 그대로 쓸 수 있다고 알린다', () => {
  assert.ok(copyFailureMessage(true).includes('그대로 쓸 수 있어요'));
  assert.ok(!copyFailureMessage(false).includes('그대로 쓸 수 있어요'), '남은 게 없는데 쓸 수 있다고 하면 거짓이다');
  assert.ok(imageFailureLines(ALL, ALL, true)[0].includes('그대로 쓸 수 있어요'));
  assert.ok(!imageFailureLines(ALL, ALL, false)[0].includes('그대로 쓸 수 있어요'));
});

test('글자수 초과 문구는 어느 필드가 몇 자까지인지 말한다', () => {
  assert.equal(copyOverLimitMessage('서브타이틀', 15), '서브타이틀은 15자까지 입력할 수 있어요.');
  assert.equal(copyOverLimitMessage('메인타이틀', 14), '메인타이틀은 14자까지 입력할 수 있어요.');
});
