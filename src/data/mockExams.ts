import probStatRaw from './prob-stat-conversions.json';
import { getAllProblemsIncludingExcluded } from './problems';
import type { Problem } from '../types/mathProblem';
import {
  buildSessionConversionBundle,
  type SessionConversionBundle,
} from '../lib/mockExamScore';

export interface MockExamSession {
  /** 회차 키: YYYYMM (예: 202206, 202611) */
  sessionId: string;
  year: number;
  month: number;
  /** 화면 표시용 회차명 (예: 2026학년도 6월 모평) */
  label: string;
  /** 1번~30번 순서로 정렬된 문항 (교육과정 제외 문항 포함) */
  problems: Problem[];
  /** 현행 교육과정 제외 문항 번호 목록 (정렬됨) */
  excludedNumbers: number[];
}

export function toMockExamSessionId(problem: Pick<Problem, 'year' | 'month'>): string {
  return `${problem.year}${String(problem.month).padStart(2, '0')}`;
}

function sessionLabel(problem: Pick<Problem, 'year' | 'month'>): string {
  const monthLabel = problem.month === 11 ? '수능' : `${problem.month}월 모평`;
  return `${problem.year}학년도 ${monthLabel}`;
}

/** 1번부터 30번까지 빠짐없이 구성된 회차만 모의고사로 제공합니다. */
export async function getMockExamSessions(): Promise<MockExamSession[]> {
  const problems = await getAllProblemsIncludingExcluded();
  const grouped = new Map<string, Problem[]>();

  for (const problem of problems) {
    const sessionId = toMockExamSessionId(problem);
    const list = grouped.get(sessionId);
    if (list) list.push(problem);
    else grouped.set(sessionId, [problem]);
  }

  const sessions: MockExamSession[] = [];

  for (const [sessionId, items] of grouped) {
    if (items.length !== 30) continue;
    const sorted = [...items].sort((a, b) => a.problemNumber - b.problemNumber);
    if (sorted.some((problem, index) => problem.problemNumber !== index + 1)) continue;

    sessions.push({
      sessionId,
      year: sorted[0]!.year,
      month: sorted[0]!.month,
      label: sessionLabel(sorted[0]!),
      problems: sorted,
      excludedNumbers: sorted
        .filter((problem) => problem.excludedFromCurriculum)
        .map((problem) => problem.problemNumber),
    });
  }

  return sessions.sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    const monthOrder = (month: number) => (month === 11 ? 0 : month === 9 ? 1 : month === 6 ? 2 : month);
    return monthOrder(a.month) - monthOrder(b.month);
  });
}

export async function getMockExamSession(sessionId: string): Promise<MockExamSession | undefined> {
  const sessions = await getMockExamSessions();
  return sessions.find((session) => session.sessionId === sessionId);
}

/** prob-stat-conversions.json exam key (예: 202206 → 20226sat) */
export function toConversionExamKey(year: number, month: number): string {
  return `${year}${month}sat`;
}

export function buildConversionForSession(
  year: number,
  month: number
): SessionConversionBundle | null {
  const examKey = toConversionExamKey(year, month);
  return buildSessionConversionBundle(
    probStatRaw as Parameters<typeof buildSessionConversionBundle>[0],
    examKey
  );
}
