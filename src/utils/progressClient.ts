/**
 * 브라우저 localStorage에 문항별 학습 상태(풀었음 / 다시 풀기)를 저장합니다.
 * 서버·회원가입 없이 클라이언트에서만 동작합니다.
 */
export const PROGRESS_STORAGE_KEY = 'howlearn:progress:v1';
export const PROGRESS_EVENT = 'howlearn:progress-change';

export type StudyStatus = 'solved' | 'review';

type ProgressMap = Record<string, StudyStatus>;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

export function readProgressMap(): ProgressMap {
  if (!hasWindow()) return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const map: ProgressMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (ID_PATTERN.test(key) && (value === 'solved' || value === 'review')) {
        map[key] = value;
      }
    }
    return map;
  } catch {
    return {};
  }
}

export function getProblemStatus(id: string): StudyStatus | null {
  return readProgressMap()[id] ?? null;
}

export function setProblemStatus(id: string, status: StudyStatus | null): void {
  if (!hasWindow() || !ID_PATTERN.test(id)) return;
  const map = readProgressMap();
  if (status === null) {
    delete map[id];
  } else {
    map[id] = status;
  }
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { id, status } }));
  } catch (error) {
    console.error('[progress] failed to save status', error);
  }
}
