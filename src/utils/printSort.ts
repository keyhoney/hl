import type { Problem } from '../types/mathProblem';
import { ALL_SUBJECTS } from './routes';

/**
 * 전체 문항 PDF의 정렬 기준.
 *
 * `개념 분류순 → 최신 출제순`을 구현합니다.
 * - 과목: 대수 → 미적분 I → 확률과 통계
 * - 단원: `_metadata.json`의 chapter 번호
 * - 소단원: subChapter 알파벳
 * - 개념: 이름
 * - 같은 개념 안에서는 최신 학년도 → 최신 시행 → 번호 오름차순
 */
const SUBJECT_ORDER = new Map<string, number>(
  ALL_SUBJECTS.map((subject, index) => [subject, index])
);

export function sortProblemsForPrint(problems: Problem[]): Problem[] {
  const conceptKey = (problem: Problem) => problem.concepts.join(' · ');

  return [...problems].sort((a, b) => {
    return (
      (SUBJECT_ORDER.get(a.subject) ?? 99) - (SUBJECT_ORDER.get(b.subject) ?? 99) ||
      a.chapterOrder - b.chapterOrder ||
      a.unitName.localeCompare(b.unitName, 'ko') ||
      a.subChapterOrder - b.subChapterOrder ||
      a.subChapter.localeCompare(b.subChapter, 'ko') ||
      conceptKey(a).localeCompare(conceptKey(b), 'ko') ||
      b.year - a.year ||
      b.month - a.month ||
      a.problemNumber - b.problemNumber
    );
  });
}
