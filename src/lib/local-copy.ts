// API 없이 배너 문구 3안을 만든다 — 입력한 혜택을 조각(기한·혜택·조건)으로 나눠
// 틀에 끼운다. 서버·API 키·비용이 필요 없다.
//
// AI 생성(copy-generate.ts)만큼 문맥을 읽지는 못한다. 대신 같은 규칙은 지킨다:
// 서브 15자·메인 14자, 같은 문구 반복 금지, 오브젝트명 반복 금지, 금융/증권 단정 표현
// 금지, **입력에 없는 숫자·조건을 지어내지 않기**.
//
// 칸마다 후보를 "구체적인 것 → 일반적인 것" 순서의 묶음으로 두고, 규칙을 통과한 첫
// 묶음에서 고른다. `variant`를 올리면 그 묶음 안에서 다음 표현으로 바뀐다.

import { resolveObjectCategory } from '@/lib/object-category-map';
import { MAINTITLE_LIMIT, SUBTITLE_LIMIT } from '@/types/banner-flow';
import type { GenerateCopyRequest, GenerateCopyResponse } from '@/types/copy-generation';

const BANNED_IN_SECURITIES = ['무조건', '보장', '확정 수익', '확정수익', '손실 없이', '손실없이', '무위험'];

const DEADLINE =
  /(선착순\s?\d[\d,]*\s?명|(?:오늘|내일|이번\s?주말|이번\s?주|이번\s?달|올해|주말|\d{1,2}월(?:\s?\d{1,2}일)?|\d{1,2}\/\d{1,2})(?:\s?(?:까지만|까지|한정))?)/;

const REWARD_WORD = '(?:할인|적립|환급|캐시백|지급|증정|쿠폰|포인트|혜택|리워드|추가\\s?금리|금리)';
const AMOUNT = '\\d[\\d,.]*\\s?(?:%p|%|퍼센트|억\\s?원|만\\s?원|천\\s?원|원|만\\s?P|P|포인트|배|개월)';
const REWARDS = [
  // 최대 15% 할인 / 3만원 캐시백
  new RegExp(`(?:최대\\s?)?${AMOUNT}(?:\\s?${REWARD_WORD})?`),
  // 수수료 무료
  /(?:[가-힣A-Za-z]+(?:비|료)\s?)?(?:\d+\s?개월\s?)?무료(?:\s?(?:배송|체험|수수료))?/,
  new RegExp(`(?:[가-힣A-Za-z]+\\s?)?${REWARD_WORD}`),
];

export interface BenefitParts {
  deadline: string | null;
  reward: string | null;
  condition: string | null;
}

/** 혜택 한 줄을 기한·혜택·조건으로 나눈다. 못 찾은 조각은 null. */
export function parseBenefit(benefit: string): BenefitParts {
  let rest = benefit.replace(/\s+/g, ' ').trim();

  const take = (pattern: RegExp): string | null => {
    const match = rest.match(pattern);
    if (!match) return null;
    rest = `${rest.slice(0, match.index)} ${rest.slice((match.index ?? 0) + match[0].length)}`
      .replace(/\s+/g, ' ')
      .trim();
    return match[0].trim();
  };

  const deadline = take(DEADLINE);
  let reward: string | null = null;
  for (const pattern of REWARDS) {
    reward = take(pattern);
    if (reward) break;
  }
  // "증정"·"지급"만 남은 건 조건이 아니라 혜택을 주는 동작이다.
  const condition =
    rest
      .replace(/(?:^|\s)(?:증정|지급|제공)(?=$|[\s!.])/g, '')
      .replace(/^[\s,·]+|[\s,·!.]+$/g, '') || null;

  return { deadline, reward, condition };
}

/** 입력 앞쪽부터 한도에 들어가는 만큼의 어절. 첫 어절도 넘으면 null. */
function leadingWords(text: string, limit: number): string | null {
  let result = '';
  for (const word of text.split(/\s+/)) {
    const next = result ? `${result} ${word}` : word;
    if (next.length > limit) break;
    result = next;
  }
  return result || null;
}

type Tier = Array<string | null | false>;

function situationLines(category: string, text: string): string[] {
  if (text.includes('보험')) return ['보험료가 부담된다면', '보장 점검이 필요하다면'];
  switch (category) {
    case '금융/증권':
      return ['투자를 시작한다면', '수수료가 아깝다면'];
    case '금융/결제':
      return ['결제할 때 아쉬웠다면', '매달 나가는 돈 보며'];
    case '금융/저축':
      return ['돈 모으기 어렵다면', '새는 돈이 궁금하다면'];
    case '리워드/혜택':
      return ['놓친 혜택이 아쉽다면', '챙길 건 챙기고 싶다면'];
    case '커머스/생활':
      return ['오늘 뭐 살지 고민될 때', '잠깐 들를 곳을 찾을 때'];
    case '여행':
      return ['떠날 준비를 한다면', '여행을 앞두고 있다면'];
    case '건강':
      return ['몸 챙기고 싶어질 때', '건강이 신경 쓰인다면'];
    default:
      return ['알뜰하게 챙기고 싶다면', '이런 기회 찾고 있었다면'];
  }
}

export function makeLocalCopy(
  { objectTag, benefit }: GenerateCopyRequest,
  variant = 0,
): GenerateCopyResponse {
  const category = resolveObjectCategory(objectTag);
  const parts = parseBenefit(benefit);
  const { deadline, condition } = parts;
  const tag = objectTag.replace(/\s+/g, '');
  // "커피 쿠폰"처럼 오브젝트명이 섞였으면 그 낱말만 뺀다 — 혜택 자체는 남긴다.
  const reward =
    parts.reward &&
    (parts.reward
      .split(' ')
      .filter((word) => !tag || !word.includes(tag))
      .join(' ') ||
      parts.reward);
  const used = new Set<string>();

  function pick(limit: number, tiers: Tier[]): string {
    const allowed = (line: string) =>
      line.length <= limit &&
      !used.has(line) &&
      !(category === '금융/증권' && BANNED_IN_SECURITIES.some((word) => line.includes(word)));
    const noTag = (line: string) => !tag || !line.replace(/\s+/g, '').includes(tag);

    // 오브젝트명 반복은 되도록 피하되, 그 때문에 빈 칸이 되지는 않게 한 번 풀어준다.
    for (const accept of [(line: string) => allowed(line) && noTag(line), allowed]) {
      for (const tier of tiers) {
        const lines = tier.filter((line): line is string => typeof line === 'string' && accept(line));
        if (lines.length > 0) {
          const line = lines[variant % lines.length];
          used.add(line);
          return line;
        }
      }
    }
    throw new Error('조건에 맞는 문구가 없습니다.');
  }

  const isFree = reward?.includes('무료') ?? false;
  const raw = benefit.replace(/\s+/g, ' ').trim();

  // 1. 상황 + 질문
  const situationSub = pick(SUBTITLE_LIMIT, [situationLines(category, `${objectTag} ${benefit}`)]);
  const situationMain = pick(MAINTITLE_LIMIT, [
    isFree
      ? [`${reward}인 거 아세요?`]
      : [reward && `${reward} 챙기셨나요?`, reward && `${reward} 아세요?`],
    [reward && `${reward}?`],
    ['이 혜택 알고 계세요?', '지금 확인해 보셨나요?'],
  ]);

  // 2. 조건 + 결과
  const conditionSub = pick(SUBTITLE_LIMIT, [
    [deadline && condition && `${deadline} ${condition}`],
    [condition, deadline && `${deadline} 챙기세요`],
    [condition && leadingWords(condition, SUBTITLE_LIMIT)],
    ['놓치기 아까운 기회', '꼭 챙겨야 할 소식'],
  ]);
  const conditionMain = pick(MAINTITLE_LIMIT, [
    [reward === '무료' && '무료로 만나보세요'],
    [reward && isFree && `${reward}예요`, reward && !isFree && `${reward} 받아요`],
    [reward && `${reward} 혜택`, reward],
    [leadingWords(raw, MAINTITLE_LIMIT)],
    ['준비한 혜택이 있어요', '혜택을 만나보세요'],
  ]);

  // 3. 혜택 + 행동 유도
  const actionSub = pick(SUBTITLE_LIMIT, [
    [deadline && reward && `${deadline} ${reward}`],
    [reward && `${reward} 혜택`, reward],
    [leadingWords(raw, SUBTITLE_LIMIT)],
    ['지금 준비된 혜택', '새로 열린 혜택'],
  ]);
  const actionMain = pick(MAINTITLE_LIMIT, [
    ['지금 확인하세요!', '바로 받아보세요!', '혜택 보러 가기!'],
    ['지금 눌러보세요!'],
  ]);

  return {
    category,
    recommendations: [
      {
        pattern: '상황기반+문제제기',
        subtitle: situationSub,
        maintitle: situationMain,
        reason: '상황을 먼저 보여주고 질문으로 눈길을 끄는 구성이에요.',
      },
      {
        pattern: '혜택조건+결과형',
        subtitle: conditionSub,
        maintitle: conditionMain,
        reason: '조건과 혜택을 나눠 한눈에 읽히게 했어요.',
      },
      {
        pattern: '혜택+CTA형',
        subtitle: actionSub,
        maintitle: actionMain,
        reason: '혜택을 먼저 말하고 바로 행동을 권해요.',
      },
    ],
  };
}
