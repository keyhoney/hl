import type { SolutionType, SubjectType } from '../types/mathProblem';

/** 과목 배지는 브랜드 블루와 뉴트럴을 사용하고 라벨로 구분합니다. */
export function getSubjectBadgeStyle(subject: SubjectType | string): {
  bg: string;
  text: string;
  border: string;
} {
  switch (subject) {
    case '대수':
      return { bg: 'bg-primary-50', text: 'text-primary-900', border: 'border-primary-200/80' };
    case '미적분 I':
      return { bg: 'bg-surface-muted', text: 'text-primary', border: 'border-border-strong' };
    case '확률과 통계':
      return { bg: 'bg-surface', text: 'text-secondary', border: 'border-border-strong' };
    default:
      return { bg: 'bg-surface-muted', text: 'text-secondary', border: 'border-border-default' };
  }
}

/** 난이도 별 표시 */
export function difficultyStars(level: number): string {
  return '★'.repeat(Math.max(0, Math.min(5, level))) + '☆'.repeat(Math.max(0, 5 - level));
}

/** 해법 유형 배지는 브랜드 블루와 뉴트럴만 사용하고 텍스트 라벨로 구분합니다. */
export function getSolutionBadgeStyle(type: SolutionType): {
  bg: string;
  text: string;
  border: string;
} {
  switch (type) {
    case 'standard':
      return { bg: 'bg-primary-50', text: 'text-primary-800', border: 'border-primary-200' };
    case 'shortcut':
      return { bg: 'bg-primary-900', text: 'text-white', border: 'border-primary-900' };
    case 'geometric':
      return { bg: 'bg-primary-100', text: 'text-primary-900', border: 'border-primary-200' };
    case 'pitfall':
      return { bg: 'bg-surface-muted', text: 'text-secondary', border: 'border-border-default' };
    default:
      return { bg: 'bg-surface-muted', text: 'text-secondary', border: 'border-border-default' };
  }
}

export function formatYearMonth(year: number, month: number): string {
  return `${year}. ${String(month).padStart(2, '0')}.`;
}

export function examShortLabel(examType: string, month: number): string {
  if (examType === '수능') return '수능';
  return `${month}월 모평`;
}

/**
 * `subChapter`를 성취기준 코드와 설명으로 분리합니다.
 * 예: `"[12대수-01-03] 지수법칙을 이해하고..."` → `{ code: "12대수-01-03", label: "지수법칙을 이해하고..." }`
 * 코드가 없는 구 형식이면 `{ code: "", label: raw }`를 반환합니다.
 */
export function splitSubChapter(subChapter: string): { code: string; label: string } {
  const raw = String(subChapter || '').trim();
  const match = raw.match(/^\[([^\]]+)\]\s*(.*)$/);
  if (!match) return { code: '', label: raw };
  return {
    code: match[1].trim(),
    label: match[2].trim() || raw,
  };
}

/**
 * 좁은 공간(인쇄 헤더 등)에 넣기 위한 짧은 `subChapter` 표기.
 * 성취기준 코드가 있으면 `[12대수-01-03]` 형태만 반환합니다.
 */
export function formatSubChapterShort(subChapter: string): string {
  const { code, label } = splitSubChapter(subChapter);
  return code ? `[${code}]` : label;
}
