/**
 * 인쇄 전용 A4 2단 문제집 PDF의 "한 단 = 한 문항" 규칙을 지키기 위한 보조 스크립트.
 *
 * 문항 본문이 한 단 높이(약 276mm)를 넘으면, 잘라내지 않고
 * 해당 문항만 비율을 줄여 단 안에 들어오도록 합니다. (transform: scale)
 */

const MIN_SCALE = 0.45;
const IMAGE_WAIT_MS = 6000;

function waitForFonts(): Promise<void> {
  if (!('fonts' in document)) return Promise.resolve();
  return document.fonts.ready.then(() => undefined);
}

function waitForImages(): Promise<void> {
  const pending = Array.from(document.images).filter((image) => !image.complete);
  if (pending.length === 0) return Promise.resolve();

  const loaded = Promise.all(
    pending.map(
      (image) =>
        new Promise<void>((resolve) => {
          const finish = () => resolve();
          image.addEventListener('load', finish, { once: true });
          image.addEventListener('error', finish, { once: true });
        })
    )
  ).then(() => undefined);

  const timeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, IMAGE_WAIT_MS);
  });

  return Promise.race([loaded, timeout]);
}

export interface FitReport {
  scaledCount: number;
  heavilyScaledCount: number;
  minScale: number;
}

export function fitPrintColumns(root: ParentNode = document): FitReport {
  const columns = root.querySelectorAll<HTMLElement>('.print-col');
  let scaledCount = 0;
  let heavilyScaledCount = 0;
  let minScale = 1;

  for (const column of columns) {
    const item = column.querySelector<HTMLElement>('.print-problem');
    if (!item) continue;

    // 이전 측정값을 지우고 원래 크기(너비 100%) 기준으로 다시 잽니다.
    item.style.removeProperty('transform');
    item.style.removeProperty('transform-origin');
    item.style.removeProperty('width');
    item.style.removeProperty('zoom');

    const availableHeight = column.clientHeight;
    if (availableHeight <= 0) continue;

    const neededHeight = item.scrollHeight;
    if (neededHeight <= availableHeight + 1) continue;

    const scale = Math.max(MIN_SCALE, Math.min(1, availableHeight / neededHeight));
    item.style.transformOrigin = 'top left';
    item.style.transform = `scale(${scale})`;
    item.style.width = `${100 / scale}%`;
    scaledCount += 1;
    if (scale < 0.7) heavilyScaledCount += 1;
    if (scale < minScale) minScale = scale;
  }

  return { scaledCount, heavilyScaledCount, minScale };
}

export interface PreparePrintOptions {
  auto?: boolean;
  root?: ParentNode;
  onReady?: (report: FitReport) => void;
}

/**
 * 폰트·이미지 로딩이 끝난 뒤 단 높이를 맞추고, 필요하면 인쇄 창을 엽니다.
 * 반환된 Promise는 준비가 끝나면 resolve됩니다.
 */
export async function preparePrint(options: PreparePrintOptions = {}): Promise<FitReport> {
  const { auto = false, root = document, onReady } = options;

  // 인쇄 대상은 화면 밖(다음 페이지)에 있어도 모두 로드되어야 합니다.
  // 렌더링 단계에서 붙은 `loading="lazy"`를 eager로 바꿉니다.
  for (const image of Array.from(document.images)) {
    if (image.loading === 'lazy') image.loading = 'eager';
  }

  fitPrintColumns(root);
  await Promise.all([waitForFonts(), waitForImages()]);
  const report = fitPrintColumns(root);
  onReady?.(report);

  window.addEventListener('beforeprint', () => fitPrintColumns(root));

  if (auto) {
    window.setTimeout(() => {
      window.print();
    }, 250);
  }

  return report;
}
