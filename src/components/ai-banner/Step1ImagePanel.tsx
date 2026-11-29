'use client';

// Design Ref: Figma 1211:3115 — 이미지 생성 화면.
// 위에서 아래로: 이미지 유형 → (그래픽) 오브젝트 명칭·생성 → AI 이미지 생성(결과 선택)
//                          → (제품) 업로드
//              → 배너 강조 요소 → 로고 업로드
// (소재 이름은 구분선 위 헤더 영역에 있어 page.tsx가 그린다)
//
// 2026-08-10: 입력 순서 강제를 걷어냈다. 소재 이름 없이 이미지 유형을 고르면 곧바로
// 빨간 에러를 띄웠는데, 아직 아무것도 잘못하지 않은 시점에 혼내는 꼴이었다.
// 빈 필수 칸은 하단 CTA를 눌렀을 때만 표시한다(showErrors).

import { useId, useRef, useState } from 'react';
import {
  BADGE_STYLES,
  BADGE_TEXT_LIMIT,
  IMAGE_STYLE_LABEL,
  IMAGE_TYPE_LABEL,
  resolveButtonTone,
  type AiBannerFlowState,
  type BadgeStyle,
  type ImageSourceType,
} from '@/types/banner-flow';
import { fitToBannerSpec } from '@/lib/banner-image-client';
import { generateImages } from '@/lib/generate-images';
import { imageFailureLines, imageSlotFailureMessage } from '@/lib/failure-messages';
import { IconArrowCounterclockwiseCircularLine } from '@karrotmarket/react-monochrome-icon';
import { AlertDialog } from '@/components/ai-banner/AlertDialog';
import { BenefitBadge } from '@/components/ai-banner/BenefitBadge';
import { CharCounter } from '@/components/ai-banner/CharCounter';
import { InlineError } from '@/components/ai-banner/InlineError';
import { RETRY_ICON_BUTTON, aiGenerateButtonClass } from '@/components/ai-banner/buttons';
import { FORM_FIELD, FORM_LABEL, FORM_OPTIONS, FORM_STACK, inputClass } from '@/components/ai-banner/fields';
import { ProgressStatus, Shimmer } from '@/components/ai-banner/GenerativeLoading';
import { Radio } from '@/components/ai-banner/Radio';
import { InfoTooltip } from '@/components/ai-banner/InfoTooltip';
import {
  UPLOAD_ERROR_MESSAGES,
  checkUploadFile,
  checkUploadPixels,
  type UploadErrorKind,
  type UploadRule,
} from '@/lib/upload-errors';
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  GenerateImageErrorResponse,
  ImageStyleKey,
} from '@/types/image-generation';

interface Props {
  state: AiBannerFlowState;
  patch: (next: Partial<AiBannerFlowState>) => void;
  /** 제출을 시도했는데 못 넘어간 상태 — 빈 필수 칸을 붉게 표시한다. */
  showErrors: boolean;
  /** 소재 이름이 비었는데 이미지를 만들려 할 때. 그 칸은 이 화면 밖(구분선 위)에 있다. */
  onMissingMaterialName: () => void;
}

// 문구는 banner-flow.ts가 갖고 있다 — 3단계 확인 화면이 같은 이름을 써야 한다.
// 여기엔 화면에 놓는 순서만 남긴다.
const IMAGE_TYPE_ORDER: ImageSourceType[] = ['graphic', 'product'];
const STYLE_ORDER: ImageStyleKey[] = ['style-1-3d-basic', 'style-2-2d-flat'];

const ACCENT_OPTIONS = [
  { value: 'logo', label: '로고', info: '브랜드 로고를 배너 우측에 함께 노출해요' },
  { value: 'badge', label: '혜택 배지', info: '혜택을 강조하는 배지를 배너에 함께 노출해요' },
  { value: 'none', label: '없음', info: null },
] as const;

const PROGRESS_MESSAGES = [
  '오브젝트를 분석하고 있어요',
  '3D 아이콘을 그리는 중이에요',
  '2D 아이콘을 그리는 중이에요',
  '배경을 정리하고 마무리하는 중이에요',
];

/** 화면에 적은 규격과 같은 값이어야 한다 — 다르면 "1MB"라 써놓고 5MB를 받는다. */
const PRODUCT_UPLOAD_RULE: UploadRule = {
  accept: ['image/png', 'image/jpeg'],
  maxBytes: 1024 * 1024,
  maxPixels: { width: 400, height: 400 },
};

/** 로고는 배너 위에 겹쳐지므로 배경이 투명해야 한다 — PNG만 받는다. */
const LOGO_UPLOAD_RULE: UploadRule = {
  accept: ['image/png'],
  maxBytes: 1024 * 1024,
  maxPixels: { width: 1371, height: 1218 },
};

/**
 * 업로드 규격 목록 — 디자인 시스템 §6-5 "목록 안내문".
 *
 * 한 줄에 가운뎃점으로 이어 붙이면 어디까지가 형식이고 어디부터가 용량인지 눈이
 * 매번 다시 갈라야 한다. 항목을 세로로 세우면 필요한 줄만 골라 본다.
 */
function SpecList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((spec) => (
        <li key={spec} className="flex items-start gap-2 text-[14px] leading-[22px] text-ink">
          <span aria-hidden className="pt-2 text-[6px] leading-none">
            ●
          </span>
          {spec}
        </li>
      ))}
    </ul>
  );
}

function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className={FORM_LABEL}>
      {children} <span className="text-error">*</span>
    </label>
  );
}

export function Step1ImagePanel({ state, patch, showErrors, onMissingMaterialName }: Props) {
  const objectId = useId();
  const badgeTextId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  // 업로드 실패는 인라인 문구가 아니라 알럿 모달로 알린다(디자인 시스템 §6-4).
  // 파일 창이 닫히면서 화면이 그대로라, 작은 빨간 글씨는 실패한 줄도 모르고 지나친다.
  const [uploadError, setUploadError] = useState<UploadErrorKind | null>(null);
  const [logoError, setLogoError] = useState<UploadErrorKind | null>(null);
  const alertKind = uploadError ?? logoError;
  // 칸의 되돌리기가 실패한 스타일. 칸 문구를 바꿔 반응이 있었음을 보인다.
  // 일시적인 화면 상태라 저장하지 않는다.
  const [retryFailedStyle, setRetryFailedStyle] = useState<ImageStyleKey | null>(null);

  const isGraphic = state.imageType === 'graphic';
  const isProduct = state.imageType === 'product';
  const hasInput = state.primaryObject.trim().length > 0;
  const hasResult = state.images.length > 0;
  // 색 판단은 resolveButtonTone 하나가 한다 — 화면마다 따로 쓰면 반드시 어긋난다.
  const generateTone = resolveButtonTone(state, 'generate-image');

  /**
   * 규격을 통과한 파일만 data URL로 바꿔 넘긴다.
   *
   * 픽셀 크기는 파일만 봐서는 알 수 없어 한 번 그려본 뒤 검사한다. 그래서 형식·용량
   * (즉시 판단) → 읽기 → 크기 순서가 된다.
   */
  function readUpload(
    file: File,
    rule: UploadRule,
    onDone: (dataUrl: string) => void,
    onFail: (kind: UploadErrorKind) => void,
  ) {
    const fileError = checkUploadFile(file, rule);
    if (fileError) return onFail(fileError);

    const reader = new FileReader();
    reader.onerror = () => onFail('failed');
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (!rule.maxPixels) return onDone(dataUrl);

      const probe = new Image();
      probe.onerror = () => onFail('failed');
      probe.onload = () => {
        const pixelError = checkUploadPixels(
          { width: probe.naturalWidth, height: probe.naturalHeight },
          rule,
        );
        if (pixelError) return onFail(pixelError);
        onDone(dataUrl);
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // 같은 파일을 다시 골라도 change가 걸리도록
    if (!file) return;

    readUpload(
      file,
      PRODUCT_UPLOAD_RULE,
      (dataUrl) => {
        // 업로드 원본을 그대로 두면 배너가 매체 규격을 어긴다 — 업로드 규칙은
        // JPEG·400×400·1MB까지 받지만 매체는 PNG·240×240·500KB다. 여기서 맞추지
        // 않으면 소재를 다 만든 뒤 등록 단계에서야 거절당한다.
        fitToBannerSpec(dataUrl)
          .then((fitted) => patch({ productImageUrl: fitted }))
          .catch(() => setUploadError('failed'));
      },
      setUploadError,
    );
  }

  function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    readUpload(file, LOGO_UPLOAD_RULE, (dataUrl) => patch({ logoUrl: dataUrl }), setLogoError);
  }

  async function requestServer(body: GenerateImageRequest) {
    const res = await fetch('/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data: GenerateImageResponse | GenerateImageErrorResponse = await res.json();
    if (!res.ok || 'error' in data) {
      throw new Error('error' in data ? data.error.message : '이미지 생성에 실패했습니다.');
    }
    return data;
  }

  // 등록해 둔 이미지는 서버를 거치지 않는다 — 없는 스타일만 API를 부른다.
  const callGenerate = (body: GenerateImageRequest) => generateImages(body, requestServer);

  async function handleGenerate() {
    if (!hasInput || !isGraphic) return;
    // 소재 이름이 먼저다. 이름 없이 만든 이미지는 나중에 무엇을 위한 소재였는지
    // 알 수 없고, 3단계 등록에서 어차피 막힌다.
    if (!state.materialName.trim()) {
      onMissingMaterialName();
      return;
    }
    // 선택은 건드리지 않는다. 성공하면 아래에서 새로 고르고, 실패하면 이전 이미지와
    // 선택이 그대로 남아야 한다 — 다시 만들다 실패했다고 이미 고른 걸 잃지 않는다.
    setRetryFailedStyle(null);
    patch({ isGeneratingImages: true, partialErrors: [] });
    try {
      const data = await callGenerate({ primaryObject: state.primaryObject });
      patch({
        images: data.images,
        partialErrors: data.partialErrors ?? [],
        isGeneratingImages: false,
        // 첫 결과는 자동 선택해서 미리보기가 곧바로 채워지게 한다.
        selectedImageStyle: data.images[0]?.style ?? null,
      });
    } catch {
      // 요청 자체가 실패하면 두 스타일 다 못 받은 것이다. 한쪽만 실패했다고 적으면
      // 사실과 다르고(예전엔 "3D 아이콘 생성 실패"만 떴다), 문구도 다음 행동이 없었다.
      patch({
        isGeneratingImages: false,
        partialErrors: STYLE_ORDER.map((style) => ({ style, message: '' })),
      });
    }
  }

  // 일부만 실패했을 때 실패한 칸만 다시 만든다. 이미 만들어진 다른 스타일과 그 선택은
  // 건드리지 않는다 — 전체를 다시 만들면 멀쩡한 결과까지 바뀐다.
  async function handleRetryStyle(style: ImageStyleKey) {
    if (!hasInput || state.regeneratingStyle !== null || state.isGeneratingImages) return;
    setRetryFailedStyle(null);
    patch({
      regeneratingStyle: style,
      partialErrors: state.partialErrors.filter((err) => err.style !== style),
    });
    try {
      const data = await callGenerate({ primaryObject: state.primaryObject, regenerateStyle: style });
      const created = data.images.find((img) => img.style === style);
      if (!created) throw new Error('요청한 스타일의 이미지가 없습니다.');
      patch({
        images: [...state.images.filter((img) => img.style !== style), created],
        regeneratingStyle: null,
        // 고른 게 없으면(전부 실패했다가 한 칸만 살아난 경우) 살아난 쪽을 고른다.
        selectedImageStyle: state.selectedImageStyle ?? style,
      });
    } catch {
      setRetryFailedStyle(style);
      // 실패한 칸을 원래대로 돌려놓는다 — 시작할 때 치웠던 오류 표시를 되살린다.
      patch({ regeneratingStyle: null, partialErrors: state.partialErrors });
    }
  }

  return (
    <div className={FORM_STACK}>
      {/* 이미지 유형 */}
      <section className={FORM_FIELD}>
        <div className="flex items-center gap-2">
          <FieldLabel>이미지 유형</FieldLabel>
          <InfoTooltip text="아이콘은 AI가 자동생성하고 제품 이미지는 업로드 해주세요" />
        </div>
        <div className={FORM_OPTIONS}>
          {IMAGE_TYPE_ORDER.map((value) => (
            // 선택 표시는 라디오 하나로만 한다. 테두리 색까지 같이 바뀌면 인풋 포커스와
            // 뒤섞여 오히려 무엇이 선택된 건지 흐려진다. 호버는 연한 회색 배경만.
            <label
              key={value}
              className="flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-4 transition-colors duration-150 hover:bg-sidebar"
            >
              <input
                type="radio"
                name="imageType"
                value={value}
                checked={state.imageType === value}
                onChange={() => patch({ imageType: value })}
                className="sr-only"
              />
              <Radio checked={state.imageType === value} />
              <span className="text-[16px] leading-[26px] text-ink">
                {IMAGE_TYPE_LABEL[value]}
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* 그래픽 아이콘 — 오브젝트 입력 + AI 생성 */}
      {isGraphic && (
        <>
          <section className={FORM_FIELD}>
            <FieldLabel htmlFor={objectId}>오브젝트 명칭</FieldLabel>
            <div>
              <input
                id={objectId}
                type="text"
                maxLength={15}
                placeholder="생성하고 싶은 오브젝트를 입력해주세요"
                value={state.primaryObject}
                onChange={(e) => patch({ primaryObject: e.target.value })}
                className={inputClass(showErrors && !hasInput, 'h-12')}
              />
              <CharCounter value={state.primaryObject} limit={15} />
            </div>

            {/* 다시 만드는 자리는 여기 하나다. 예전엔 카드마다 "다시 생성하기"가
                따로 있었는데, 카드의 주 액션인 "고르기"와 뒤섞여 무엇을 누르는
                자리인지 흐려졌다(2026-08-11 사용자 확정). */}
            <button
              type="button"
              disabled={!hasInput || state.isGeneratingImages || state.regeneratingStyle !== null}
              onClick={handleGenerate}
              className={aiGenerateButtonClass(generateTone)}
            >
              {hasResult ? (
                <IconArrowCounterclockwiseCircularLine aria-hidden className="size-5 shrink-0" />
              ) : (
                <span aria-hidden>✦</span>
              )}
              {state.isGeneratingImages
                ? '생성 중…'
                : hasResult
                  ? '다시 생성하기'
                  : 'AI 이미지 2종 생성하기'}
            </button>
          </section>

          {/* AI 이미지 생성 — 결과 선택 */}
          <section className={FORM_FIELD}>
            <h3 className="text-[18px] leading-7 font-medium text-ink">AI 이미지 생성</h3>

            {state.isGeneratingImages && <ProgressStatus messages={PROGRESS_MESSAGES} />}

            {/* 생성 전 빈 상태 — 무엇을 하면 여기가 채워지는지 알려준다 */}
            {!hasResult && !state.isGeneratingImages ? (
              <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-sidebar px-6 text-center">
                <span aria-hidden className="text-[28px] leading-none opacity-40">
                  ✦
                </span>
                <p className="text-[16px] leading-[26px] text-ink">
                  아직 만든 이미지가 없어요
                </p>
                <p className="text-[14px] leading-[22px] text-ink-muted">
                  오브젝트 명칭을 입력하고 생성 버튼을 눌러주세요
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {STYLE_ORDER.map((style) => {
                  const image = state.images.find((img) => img.style === style);
                  const isSelected = state.selectedImageStyle === style;
                  const isBusy = state.isGeneratingImages || state.regeneratingStyle === style;

                  return (
                    // 카드 전체가 선택 영역이다. 라디오·라벨만 누를 수 있으면
                    // 이미지를 눌러도 반응이 없어 고장으로 읽힌다.
                    <label
                      key={style}
                      className={`group relative flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 transition-colors duration-150 hover:bg-sidebar ${
                        image ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <input
                        type="radio"
                        name="selectedImageStyle"
                        value={style}
                        checked={isSelected}
                        disabled={!image}
                        onChange={() => patch({ selectedImageStyle: style })}
                        className="sr-only"
                      />

                      <div className="flex items-center gap-2">
                        <Radio checked={isSelected} />
                        <span
                          className={`text-[16px] leading-[26px] ${
                            image ? 'text-ink' : 'text-ink-faint'
                          }`}
                        >
                          {IMAGE_STYLE_LABEL[style]}
                        </span>
                        {/* 만들지 못한 카드에만, 우상단에 아이콘 하나. 글자 버튼은 카드가
                            무거워지고, 성공한 카드의 주 액션(고르기)과도 섞이지 않는다
                            — 고를 게 없는 카드라 이 자리가 비어 있다. 이름은 aria-label로. */}
                        {!image && !isBusy && (
                          <button
                            type="button"
                            aria-label={`${IMAGE_STYLE_LABEL[style]} 다시 생성하기`}
                            title="다시 생성하기"
                            disabled={!hasInput || state.regeneratingStyle !== null}
                            onClick={(e) => {
                              e.preventDefault(); // 카드 전체가 label이라 선택까지 번지는 걸 막는다
                              handleRetryStyle(style);
                            }}
                            className={`ml-auto ${RETRY_ICON_BUTTON}`}
                          >
                            <IconArrowCounterclockwiseCircularLine aria-hidden className="size-5 shrink-0" />
                          </button>
                        )}
                      </div>

                      {isBusy ? (
                        <Shimmer className="h-[132px] w-full rounded-lg" />
                      ) : (
                        <>
                          {image ? (
                            <div className="flex h-[132px] w-full items-center justify-center overflow-hidden rounded-lg">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={image.imageUrl}
                                alt={IMAGE_STYLE_LABEL[style]}
                                className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
                              />
                            </div>
                          ) : (
                            // 빨강은 이 칸이 맞다 — 색만으로 알리지 않도록 분홍 면 안에 문구가 있다.
                            // 칸 안에서 말하므로 카드 밖 줄은 없다.
                            <div className="flex h-[132px] items-center justify-center rounded-lg bg-error-surface px-4">
                              <p
                                role="alert"
                                className="text-center text-[14px] leading-[22px] text-pretty text-error"
                              >
                                {imageSlotFailureMessage(retryFailedStyle === style, IMAGE_STYLE_LABEL[style])}
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </label>
                  );
                })}
              </div>
            )}

            {/* 문구는 failure-messages.ts가 만든다 — 무엇이 안 됐는지와 다음 행동이 한 문장에. */}
            {imageFailureLines(
              state.partialErrors.map((err) => err.style),
              STYLE_ORDER,
              // 전부 실패했는데 이전 이미지가 남아 있으면(다시 만들다 실패) 그걸 알린다.
              state.images.length > 0,
            ).map((line) => (
              <InlineError key={line} message={line} />
            ))}
          </section>
        </>
      )}

      {/* 제품 이미지 — 직접 업로드 */}
      {isProduct && (
        <section className={FORM_FIELD}>
          <FieldLabel>제품 이미지 업로드</FieldLabel>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            onChange={handleFileChange}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            // 높이(240)와 이미지 영역(132)은 그래픽 아이콘 결과 카드의 실측값이다.
            // 두 경로가 같은 자리를 다른 크기로 채우면 유형을 바꿀 때마다 아래 내용이
            // 위아래로 튄다.
            className="flex min-h-[240px] w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line bg-sidebar p-3 transition-colors duration-150 hover:border-ink-muted"
          >
            {state.productImageUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={state.productImageUrl}
                  alt="업로드한 제품 이미지"
                  className="max-h-[132px] max-w-full object-contain"
                />
                <span className="text-[14px] leading-[22px] text-ink-muted">
                  클릭하면 다른 이미지로 바꿔요
                </span>
              </>
            ) : (
              <>
                <span
                  aria-hidden
                  className="flex size-16 items-center justify-center rounded-full bg-surface text-[22px] text-ink shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
                >
                  ⬆
                </span>
                <span className="text-[16px] leading-[26px] text-ink">클릭하여 이미지 업로드</span>
                {/* 규격은 두 줄로 나눈다. 한 줄에 몰면 어디까지가 크기고 어디부터가
                    용량인지 눈이 매번 갈라야 한다. 형식은 한 단계 작게 둔다 —
                    셋 중 가장 덜 헷갈리는 항목이다. */}
                <span className="flex flex-col items-center gap-0.5">
                  <span className="text-[14px] leading-[22px] text-ink-muted">
                    400 × 400(px), 1MB
                  </span>
                  <span className="text-[12px] leading-[19px] text-ink-faint">PNG</span>
                </span>
              </>
            )}
          </button>

        </section>
      )}

      {/* 배너 강조 요소 추가 */}
      <section className={FORM_FIELD}>
        <h3 className="text-[18px] leading-7 font-medium text-ink">배너 강조 요소 추가</h3>
        <p className="flex items-start gap-2 text-[14px] leading-[22px] text-ink-muted">
          <span aria-hidden className="pt-2 text-[6px] leading-none">
            ●
          </span>
          배너 크기 제약으로 로고와 혜택 배지 중 하나만 사용할 수 있어요
        </p>
        <div className="flex items-center gap-[30px]">
          {ACCENT_OPTIONS.map((opt) => (
            <div key={opt.value} className="flex items-center gap-1">
              <label className="flex min-h-10 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="accentType"
                  value={opt.value}
                  checked={state.accentType === opt.value}
                  onChange={() => patch({ accentType: opt.value })}
                  className="sr-only"
                />
                <Radio checked={state.accentType === opt.value} />
                <span className="text-[16px] leading-[26px] text-ink">{opt.label}</span>
              </label>
              {opt.info && <InfoTooltip text={opt.info} />}
            </div>
          ))}
        </div>

        {/* 혜택 배지 — 이미지 좌측 하단에 얹히는 그래픽이다. 모양은 고정이고
            사용자가 정하는 건 안에 들어갈 문구와 색 둘뿐이다. */}
        {state.accentType === 'badge' && (
          <div className="flex flex-col gap-4 rounded-lg border border-line p-5">
            <div className="flex items-start gap-5">
              {/* 만들어지는 배지를 그대로 보여준다 — 색 이름만 나열하면
                  실제로 어떤 그래픽이 붙는지 상상해야 한다. */}
              <BenefitBadge
                text={state.badgeText || '5%'}
                style={state.badgeStyle}
                className="mt-1 size-20 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <label htmlFor={badgeTextId} className="text-[14px] leading-[22px] text-ink">
                  배지 문구
                </label>
                {/* 자체 className을 따로 갖고 있어서 inputClass()의 포커스 색 변경(검정→
                    파랑, 2026-08-18)이 이 칸만 비껴갔었다 — inputClass()로 통일. */}
                <input
                  id={badgeTextId}
                  type="text"
                  maxLength={BADGE_TEXT_LIMIT}
                  placeholder="예) 5% 할인"
                  value={state.badgeText}
                  onChange={(e) => patch({ badgeText: e.target.value })}
                  className={inputClass(false, 'mt-[15px] h-12')}
                />
                <CharCounter value={state.badgeText} limit={BADGE_TEXT_LIMIT} />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[14px] leading-[22px] text-ink">배지 색상</span>
              <div className="flex items-center gap-2">
                {(Object.keys(BADGE_STYLES) as BadgeStyle[]).map((key) => {
                  const isSelected = state.badgeStyle === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => patch({ badgeStyle: key })}
                      className={`flex min-h-9 items-center gap-2 rounded-[24px] border px-3 transition-[border-color,scale] duration-150 active:scale-[0.96] ${
                        isSelected ? 'border-ink' : 'border-line hover:border-ink-muted'
                      }`}
                    >
                      <span
                        aria-hidden
                        className="size-4 shrink-0 rounded-full"
                        style={{ backgroundColor: BADGE_STYLES[key].fill }}
                      />
                      <span className="text-[13px] leading-[20px] text-fill-strong">
                        {BADGE_STYLES[key].label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 로고 업로드 — 배너 이미지 좌하단에 1/4 크기로 얹힌다 */}
        {state.accentType === 'logo' && (
          <div className="flex flex-col gap-3">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png"
              onChange={handleLogoChange}
              className="sr-only"
            />
            <div className="flex items-center justify-between gap-4 rounded-lg border border-line px-5 py-4">
              <div className="flex min-w-0 items-center gap-4">
                {state.logoUrl && (
                  <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={state.logoUrl}
                      alt="업로드한 로고"
                      className="max-h-full max-w-full object-contain"
                    />
                  </span>
                )}
                <SpecList
                  items={['파일 형식 : PNG', '크기 : 1371 × 1218px', '용량 : 1MB 이하']}
                />
              </div>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex h-9 shrink-0 items-center gap-1 rounded-[24px] bg-fill-strong px-3.5 text-[14px] leading-[22px] font-medium text-white transition-[background-color,scale] duration-150 hover:bg-[#4e5760] active:scale-[0.96]"
              >
                <span aria-hidden>+</span> {state.logoUrl ? '로고 변경' : '로고 업로드'}
              </button>
            </div>
            <p className="text-[14px] leading-[22px] text-ink-muted">
              로고는 배너 이미지 좌측 하단에 1/4 크기로 붙습니다
            </p>
          </div>
        )}
      </section>

      {/* 업로드 실패 알림 — 제품 이미지와 로고가 같은 모달을 쓴다 */}
      <AlertDialog
        open={alertKind !== null}
        title={alertKind ? UPLOAD_ERROR_MESSAGES[alertKind].title : ''}
        description={alertKind ? UPLOAD_ERROR_MESSAGES[alertKind].description : undefined}
        onClose={() => {
          setUploadError(null);
          setLogoError(null);
        }}
      />
    </div>
  );
}
