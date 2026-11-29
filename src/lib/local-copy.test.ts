import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLocalCopy, parseBenefit } from '@/lib/local-copy';
import { validateRecommendations } from '@/lib/copy-generate';

const BENEFITS = [
  '첫 가입 3만원 이번달까지',
  '이번달 무료',
  '환급 이번달 무료',
  '최대 15% 할인',
  '해외주식 수수료 무료',
  '10월 31일까지 결제하면 5% 캐시백',
  '신규 고객 1만 포인트 지급',
  '선착순 100명 커피 쿠폰 증정',
  '새로운 서비스가 문을 열었어요',
  '가가가가가가가가가가가가가가가가가가가가가가가가가',
  '원금 보장 최대 5%',
];
const TAGS = ['자동차', '카드', '주식', '커피', '선물', '화장품', '혜택', '8월 프로모션'];

const allCases = () =>
  BENEFITS.flatMap((benefit) =>
    TAGS.flatMap((objectTag) =>
      [0, 1, 2].map((variant) => ({
        benefit,
        objectTag,
        variant,
        result: makeLocalCopy({ objectTag, benefit }, variant),
      })),
    ),
  );

test('혜택을 기한·혜택·조건으로 나눈다', () => {
  assert.deepEqual(parseBenefit('첫 가입 3만원 이번달까지'), {
    deadline: '이번달까지',
    reward: '3만원',
    condition: '첫 가입',
  });
  assert.equal(parseBenefit('최대 15% 할인').reward, '최대 15% 할인');
  assert.equal(parseBenefit('해외주식 수수료 무료').reward, '수수료 무료');
});

test('어떤 입력이든 AI 결과와 같은 코드 검사를 통과한다', () => {
  for (const { benefit, objectTag, variant, result } of allCases()) {
    assert.equal(result.recommendations.length, 3);
    // 오브젝트명이 흔한 낱말("혜택")이면 피할 수 없는 경우가 있어 그 검사만 따로 본다
    const violations = validateRecommendations(result.recommendations, objectTag, result.category).filter(
      (v) => !(objectTag === '혜택' && v.reasons.every((r) => r.includes('object_tag'))),
    );
    assert.deepEqual(violations, [], `${objectTag} / ${benefit} / ${variant}`);
  }
});

test('입력에 없는 숫자를 지어내지 않는다', () => {
  for (const { benefit, result } of allCases()) {
    for (const rec of result.recommendations) {
      for (const number of `${rec.subtitle} ${rec.maintitle}`.match(/\d[\d,.]*/g) ?? []) {
        assert.ok(benefit.includes(number), `"${number}"는 "${benefit}"에 없다`);
      }
    }
  }
});

test('입력한 혜택이 문구에 들어간다', () => {
  const { recommendations } = makeLocalCopy({ objectTag: '자동차', benefit: '첫 가입 3만원 이번달까지' });
  assert.ok(recommendations.some((r) => r.maintitle.includes('3만원')));
  assert.ok(recommendations.some((r) => r.subtitle.includes('첫 가입')));
});

test('다시 추천 받으면 다른 표현이 나온다', () => {
  const request = { objectTag: '자동차', benefit: '최대 15% 할인' };
  assert.notDeepEqual(
    makeLocalCopy(request, 0).recommendations,
    makeLocalCopy(request, 1).recommendations,
  );
});
