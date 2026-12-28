import {
  lookupConversion,
  MOCK_EXAM_DURATION_MS,
  scaleRawForConversion,
  type SessionConversionBundle,
} from '../lib/mockExamScore';

/** 모의고사 문항 렌더링 페이로드 (서버 → 템플릿) */
export type MockExamProblemPayload = {
  id: string;
  number: number;
  answerType: 'mcq' | 'short';
  answer: number;
  points: number;
  statementHtml: string;
  choicesHtml: string[];
  excludedFromCurriculum?: boolean;
  exclusionReason?: string;
};

export type MockExamPhase = 'exam' | 'result';

export type MockExamSummary = {
  common: number;
  elective: number;
  total: number;
  standard: number | null;
  percentile: string | null;
  grade: string | null;
  correctCount: number;
  completedAt: number;
};

export type PersistedMockExamState = {
  version: 1;
  sessionId: string;
  answers: Record<string, string>;
  currentIndex: number;
  startedAt: number;
  remainingMs: number;
  phase: MockExamPhase;
  summary?: MockExamSummary;
};

/**
 * 회차별 모의고사 진행 상태(답안·현재 문항·남은 시간·채점 결과)를
 * 브라우저 localStorage에 저장합니다. 서버·회원가입 없이 동작합니다.
 */
export const MOCK_EXAM_STORAGE_PREFIX = 'howlearn:mock-exam:v1:';

const SESSION_ID_PATTERN = /^\d{6}$/;
const PROBLEM_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;
const TOTAL_QUESTIONS = 30;

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function storageKey(sessionId: string): string {
  return `${MOCK_EXAM_STORAGE_PREFIX}${sessionId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 단답형 입력을 0~999 정수 문자열(숫자 최대 3자리)로 정규화합니다. */
export function sanitizeAnswerInput(value: string): string {
  return value.replace(/\D+/g, '').slice(0, 3);
}

export function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function parseSummary(value: unknown): MockExamSummary | undefined {
  if (!isRecord(value)) return undefined;

  const numberOrNull = (input: unknown): number | null =>
    typeof input === 'number' && Number.isFinite(input) ? input : null;
  const stringOrNull = (input: unknown): string | null =>
    typeof input === 'string' ? input : null;

  const common = numberOrNull(value.common);
  const elective = numberOrNull(value.elective);
  const total = numberOrNull(value.total);
  const correctCount = numberOrNull(value.correctCount);
  const completedAt = numberOrNull(value.completedAt);
  if (
    common === null ||
    elective === null ||
    total === null ||
    correctCount === null ||
    completedAt === null
  ) {
    return undefined;
  }

  return {
    common,
    elective,
    total,
    standard: numberOrNull(value.standard),
    percentile: stringOrNull(value.percentile),
    grade: stringOrNull(value.grade),
    correctCount,
    completedAt,
  };
}

function parseState(raw: string, expectedSessionId?: string): PersistedMockExamState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const sessionId =
    typeof parsed.sessionId === 'string' && SESSION_ID_PATTERN.test(parsed.sessionId)
      ? parsed.sessionId
      : '';
  if (!sessionId) return null;
  if (expectedSessionId && sessionId !== expectedSessionId) return null;

  const phase: MockExamPhase | null =
    parsed.phase === 'result' ? 'result' : parsed.phase === 'exam' ? 'exam' : null;
  if (!phase) return null;

  const answers: Record<string, string> = {};
  if (isRecord(parsed.answers)) {
    for (const [key, value] of Object.entries(parsed.answers)) {
      if (!PROBLEM_ID_PATTERN.test(key) || typeof value !== 'string') continue;
      const clean = sanitizeAnswerInput(value);
      if (clean) answers[key] = clean;
    }
  }

  const currentIndexRaw = Number(parsed.currentIndex);
  const currentIndex = Number.isInteger(currentIndexRaw)
    ? Math.min(TOTAL_QUESTIONS - 1, Math.max(0, currentIndexRaw))
    : 0;

  const remainingRaw = Number(parsed.remainingMs);
  const remainingMs = Number.isFinite(remainingRaw)
    ? Math.min(MOCK_EXAM_DURATION_MS, Math.max(0, remainingRaw))
    : MOCK_EXAM_DURATION_MS;

  const startedRaw = Number(parsed.startedAt);
  const startedAt = Number.isFinite(startedRaw) && startedRaw > 0 ? startedRaw : Date.now();

  const summary = parseSummary(parsed.summary);

  return {
    version: 1,
    sessionId,
    answers,
    currentIndex,
    startedAt,
    remainingMs,
    phase,
    ...(summary ? { summary } : {}),
  };
}

export function createFreshMockExamState(sessionId: string): PersistedMockExamState {
  return {
    version: 1,
    sessionId,
    answers: {},
    currentIndex: 0,
    startedAt: Date.now(),
    remainingMs: MOCK_EXAM_DURATION_MS,
    phase: 'exam',
  };
}

export function readMockExamState(sessionId: string): PersistedMockExamState | null {
  if (!hasWindow() || !SESSION_ID_PATTERN.test(sessionId)) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(sessionId));
    if (!raw) return null;
    return parseState(raw, sessionId);
  } catch {
    return null;
  }
}

export function writeMockExamState(state: PersistedMockExamState): void {
  if (!hasWindow() || !SESSION_ID_PATTERN.test(state.sessionId)) return;
  try {
    window.localStorage.setItem(storageKey(state.sessionId), JSON.stringify(state));
  } catch {
    // 저장 공간이 가득 찼거나 시크릿 모드에서 localStorage를 막은 경우 무시합니다.
  }
}

export function clearMockExamState(sessionId: string): void {
  if (!hasWindow() || !SESSION_ID_PATTERN.test(sessionId)) return;
  try {
    window.localStorage.removeItem(storageKey(sessionId));
  } catch {
    // ignore
  }
}

/** 저장된 모든 회차의 진행 상태를 읽습니다. (회차 목록 상태 표시용) */
export function listMockExamStates(): Record<string, PersistedMockExamState> {
  const result: Record<string, PersistedMockExamState> = {};
  if (!hasWindow()) return result;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(MOCK_EXAM_STORAGE_PREFIX)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const state = parseState(raw);
      if (state) result[state.sessionId] = state;
    }
  } catch {
    // ignore
  }
  return result;
}

export function createMockExamSummary(
  result: {
    questions: Array<{ correct: boolean }>;
    raw: { common: number; elective: number; total: number };
  },
  conversion: SessionConversionBundle | null,
  completedAt = Date.now()
): MockExamSummary {
  const scaled = scaleRawForConversion(result.raw);
  const conv = conversion
    ? lookupConversion(conversion.lookup, scaled.common, scaled.elective)
    : null;

  return {
    common: result.raw.common,
    elective: result.raw.elective,
    total: result.raw.total,
    standard: conv ? conv.standard : null,
    percentile: conv ? conv.percentile : null,
    grade: conv ? conv.grade : null,
    correctCount: result.questions.filter((question) => question.correct).length,
    completedAt: Number.isFinite(completedAt) ? completedAt : Date.now(),
  };
}
