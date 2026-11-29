import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp는 플랫폼별 네이티브 바이너리를 쓴다. 번들링에 맡기면 macOS에서 빌드한 걸
  // Vercel의 Linux 런타임이 못 읽어서, import 시점에 route.ts 전체가 죽는다(요청
  // 내용과 무관하게 항상 500). 번들링하지 말고 Node의 require로 그대로 두게 한다.
  // onnxruntime-node(@imgly/background-removal-node이 쓴다)도 sharp와 같은 이유로
  // 번들링에서 뺀다 — process.platform/arch로 바이너리 경로를 동적으로 짓는 방식이라
  // 트레이싱이 원래 잘 못 따라간다.
  serverExternalPackages: ['sharp', 'onnxruntime-node', '@imgly/background-removal-node'],
  // 아래 둘 다 동적 경로(`${...}`)로 파일을 읽어서, Next.js의 서버리스 파일 트레이싱이
  // 못 따라간다 — 로컬(next start)은 되는데 Vercel만 500나던 이유가 이거였다.
  // - generate-image API: fs.readFile로 라이브러리 원본 이미지를 읽는다.
  // - onnxruntime-node: process.platform/arch로 바이너리(.node) 경로를 짓는다.
  // linux/x64만 남긴다 — darwin·win32·linux/arm64까지 다 넣었더니 함수가 294MB로
  // Vercel 한도를 넘겨서, 함수가 아예 배포에서 빠지고 정적 500 페이지로 대신
  // 응답하고 있었다(x-matched-path: /500으로 확인). Vercel 함수는 linux/x64로 돈다.
  // 2026-09-18: onnxruntime-node는 style-1 미등록 오브젝트 전용 함수
  // (/api/generate-image-style1-dynamic)로 옮겼다 — generate-image 자체엔
  // 이제 안 붙는다. 그래도 압축 144MB로 여전히 무거워서, Vercel 함수 용량
  // 한도를 넘겨 그 함수만 배포에서 빠질 위험은 남아 있다(별도 확인 필요).
  outputFileTracingIncludes: {
    '/api/generate-image': [
      './public/images/library/**',
      './public/images/library-2d/**',
    ],
    '/api/generate-image-style1-dynamic': [
      './node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**',
    ],
  },
  outputFileTracingExcludes: {
    '/api/generate-image-style1-dynamic': [
      './node_modules/onnxruntime-node/bin/napi-v3/darwin/**',
      './node_modules/onnxruntime-node/bin/napi-v3/win32/**',
      './node_modules/onnxruntime-node/bin/napi-v3/linux/arm64/**',
      // GPU용 바이너리는 .npmrc가 내려받지 않게 하지만, 받아졌더라도 함수에 담지 않는다.
      './node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime_providers_cuda.so',
      './node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime_providers_tensorrt.so',
    ],
  },
};

export default nextConfig;
