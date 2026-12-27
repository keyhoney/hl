/// <reference types="astro/client" />

// `tsc --noEmit`는 Astro 컴포넌트를 직접 해석하지 않습니다.
// 실제 컴포넌트 props 검증은 `astro build`/`astro check`가 담당합니다.
declare module '*.astro' {
  const component: import('astro/runtime/server').AstroComponentFactory;
  export default component;
}
