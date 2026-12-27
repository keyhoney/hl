/**
 * 문제집과 선택한 문항을 브라우저 localStorage에 저장합니다.
 * 기존 단일 장바구니는 첫 문제집으로 자동 이전합니다.
 */
export const WORKBOOKS_STORAGE_KEY = 'howlearn:workbooks:v1';
export const ACTIVE_WORKBOOK_STORAGE_KEY = 'howlearn:active-workbook:v1';
export const CART_EVENT = 'howlearn:cart-change';

const LEGACY_CART_STORAGE_KEY = 'howlearn:cart:v1';
const MAX_WORKBOOKS = 50;
export const MAX_ITEMS = 500;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export interface Workbook {
  id: string;
  name: string;
  ids: string[];
}

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function defaultWorkbook(): Workbook {
  return { id: 'my-workbook', name: '내 문제집', ids: [] };
}

function sanitizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !ID_PATTERN.test(item) || seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
    if (ids.length >= MAX_ITEMS) break;
  }
  return ids;
}

export function readWorkbooks(): Workbook[] {
  if (!hasWindow()) return [defaultWorkbook()];

  try {
    const raw = window.localStorage.getItem(WORKBOOKS_STORAGE_KEY);
    if (raw === null) {
      const legacy = window.localStorage.getItem(LEGACY_CART_STORAGE_KEY);
      return [
        {
          ...defaultWorkbook(),
          ids: legacy ? sanitizeIds(JSON.parse(legacy)) : [],
        },
      ];
    }

    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored)) throw new Error('Stored workbooks must be an array.');

    const workbooks = stored
      .filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null
      )
      .map((item) => ({
        id: typeof item.id === 'string' && ID_PATTERN.test(item.id) ? item.id : '',
        name: typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '',
        ids: sanitizeIds(item.ids),
      }))
      .filter((item) => item.id !== '' && item.name !== '')
      .slice(0, MAX_WORKBOOKS);

    return workbooks.length > 0 ? workbooks : [defaultWorkbook()];
  } catch (error) {
    console.error('[workbooks] failed to read local storage', error);
    return [defaultWorkbook()];
  }
}

export function getActiveWorkbookId(): string {
  const workbooks = readWorkbooks();
  if (!hasWindow()) return workbooks[0].id;

  try {
    const storedId = window.localStorage.getItem(ACTIVE_WORKBOOK_STORAGE_KEY);
    return storedId && workbooks.some((workbook) => workbook.id === storedId)
      ? storedId
      : workbooks[0].id;
  } catch (error) {
    console.error('[workbooks] failed to read active workbook', error);
    return workbooks[0].id;
  }
}

export function getActiveWorkbook(): Workbook {
  const workbooks = readWorkbooks();
  const activeId = getActiveWorkbookId();
  return workbooks.find((workbook) => workbook.id === activeId) ?? workbooks[0];
}

function persist(workbooks: Workbook[], activeId: string): void {
  if (!hasWindow()) return;

  try {
    window.localStorage.setItem(WORKBOOKS_STORAGE_KEY, JSON.stringify(workbooks));
    window.localStorage.setItem(ACTIVE_WORKBOOK_STORAGE_KEY, activeId);
  } catch (error) {
    console.error('[workbooks] failed to save local storage', error);
    throw error;
  }
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function setActiveWorkbook(id: string): boolean {
  const workbooks = readWorkbooks();
  if (!workbooks.some((workbook) => workbook.id === id)) return false;
  persist(workbooks, id);
  return true;
}

export function createWorkbook(name: string): Workbook | null {
  const normalizedName = name.trim().slice(0, 80);
  const workbooks = readWorkbooks();
  if (!normalizedName || workbooks.length >= MAX_WORKBOOKS) return null;

  const workbook: Workbook = {
    id: `book-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: normalizedName,
    ids: [],
  };
  const next = [...workbooks, workbook];
  persist(next, workbook.id);
  return workbook;
}

export function renameWorkbook(id: string, name: string): boolean {
  const normalizedName = name.trim().slice(0, 80);
  if (!normalizedName) return false;

  const workbooks = readWorkbooks();
  const index = workbooks.findIndex((workbook) => workbook.id === id);
  if (index < 0) return false;

  const next = [...workbooks];
  next[index] = { ...next[index], name: normalizedName };
  persist(next, getActiveWorkbookId());
  return true;
}

export function deleteWorkbook(id: string): boolean {
  const workbooks = readWorkbooks();
  if (workbooks.length <= 1 || !workbooks.some((workbook) => workbook.id === id)) {
    return false;
  }

  const next = workbooks.filter((workbook) => workbook.id !== id);
  const activeId = getActiveWorkbookId();
  persist(next, activeId === id ? next[0].id : activeId);
  return true;
}

export function readCart(): string[] {
  return [...getActiveWorkbook().ids];
}

export function writeCart(ids: string[]): string[] {
  const workbooks = readWorkbooks();
  const activeId = getActiveWorkbookId();
  const activeIndex = workbooks.findIndex((workbook) => workbook.id === activeId);
  if (activeIndex < 0) return [];

  const next = [...workbooks];
  next[activeIndex] = { ...next[activeIndex], ids: sanitizeIds(ids) };
  persist(next, activeId);
  return [...next[activeIndex].ids];
}

export interface AddManyReport {
  ids: string[];
  added: number;
  skippedDuplicate: number;
  skippedLimit: number;
}

export function addManyToCartWithReport(newIds: string[]): AddManyReport {
  const current = readCart();
  const seen = new Set(current);
  const next = [...current];
  let added = 0;
  let skippedDuplicate = 0;
  let skippedLimit = 0;

  for (const id of newIds) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) continue;
    if (seen.has(id)) {
      skippedDuplicate += 1;
      continue;
    }
    if (next.length >= MAX_ITEMS) {
      skippedLimit += 1;
      continue;
    }
    seen.add(id);
    next.push(id);
    added += 1;
  }

  const saved = added > 0 ? writeCart(next) : current;
  return { ids: saved, added, skippedDuplicate, skippedLimit };
}

export function addManyToCart(ids: string[]): string[] {
  return addManyToCartWithReport(ids).ids;
}

export function isInCart(id: string): boolean {
  return readCart().includes(id);
}

export function addToCart(id: string): string[] {
  return addManyToCart([id]);
}

export function removeFromCart(id: string): string[] {
  return writeCart(readCart().filter((item) => item !== id));
}

export function toggleCart(id: string): string[] {
  return isInCart(id) ? removeFromCart(id) : addToCart(id);
}

export function clearCart(): string[] {
  return writeCart([]);
}

/** 헤더 배지와 모든 `[data-cart-add]` 버튼을 현재 문제집과 맞춥니다. */
export function syncCartUI(root: ParentNode = document): void {
  if (!hasWindow()) return;

  const ids = readCart();
  const idSet = new Set(ids);

  root.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((element) => {
    const label = String(ids.length);
    if (element.textContent !== label) element.textContent = label;
    element.toggleAttribute('data-empty', ids.length === 0);
    element.setAttribute('aria-label', `현재 문제집 ${ids.length}문항`);
  });

  root.querySelectorAll<HTMLElement>('[data-cart-add]').forEach((button) => {
    const id = button.dataset.problemId;
    if (!id) return;

    const inCart = idSet.has(id);
    const label = inCart
      ? button.dataset.removeLabel ?? '현재 문제집에서 빼기'
      : button.dataset.addLabel ?? '현재 문제집에 담기';

    button.setAttribute('aria-pressed', String(inCart));
    button.toggleAttribute('data-in-cart', inCart);
    if (button.dataset.cartLabel !== label) {
      button.textContent = label;
      button.dataset.cartLabel = label;
    }
  });
}

let initialized = false;

export function initCartUI(): void {
  if (!hasWindow() || initialized) return;
  initialized = true;

  syncCartUI();

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const button = target.closest<HTMLElement>('[data-cart-add]');
    if (!button) return;
    const id = button.dataset.problemId;
    if (!id) return;

    event.preventDefault();
    event.stopPropagation();
    try {
      toggleCart(id);
    } catch (error) {
      console.error('[workbooks] failed to update current workbook', error);
      window.alert('문제집에 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.');
    }
  });

  window.addEventListener('storage', (event) => {
    if (
      event.key === WORKBOOKS_STORAGE_KEY ||
      event.key === ACTIVE_WORKBOOK_STORAGE_KEY ||
      event.key === null
    ) {
      syncCartUI();
    }
  });

  window.addEventListener(CART_EVENT, () => syncCartUI());

  let scheduled = false;
  const scheduleSync = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      syncCartUI();
    });
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        scheduleSync();
        return;
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
