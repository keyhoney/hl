import raw from './math-grade-cuts.json';

export const MATH_ELECTIVES = ['확률과 통계', '미적분', '기하'] as const;
export type MathElective = (typeof MATH_ELECTIVES)[number];

/** [표준점수, 백분위, 등급] */
export type MathGradeRow = [standard: string, percentile: string, grade: string];

export type MathExamKind = '1st' | '2nd' | '3rd' | 'sat';
export type MathExamCategory = 'sat' | 'high3' | 'high2' | 'high1';
export type MathExamScale = 'raw' | 'standard';

type MathExamBase = {
  key: string;
  kind: MathExamKind;
  gradeLevel: 1 | 2 | 3;
  /** 키 앞 네 자리: 학평은 시행 연도, sat(모평·수능)는 학년도 */
  year: number;
  /** 실제 시행 연도 (sat는 학년도 - 1) */
  examYear: number;
  month: number;
  category: MathExamCategory;
  label: string;
  shortLabel: string;
};

/** 고1·고2: 원점수(0~100)를 인덱스로 하는 표 */
export type RawScaleMathExam = MathExamBase & {
  scale: 'raw';
  rows: Array<MathGradeRow | null>;
};

/** 고3 학평·모평·수능: 선택과목별 표준점수 계수 + 표준점수 기준 표 */
export type StandardScaleMathExam = MathExamBase & {
  scale: 'standard';
  coefficients: Record<MathElective, [number, number, number]>;
  rows: MathGradeRow[];
  fallback?: [percentile: string, grade: string];
};

export type MathGradeExam = RawScaleMathExam | StandardScaleMathExam;

export const MATH_GRADE_EXAMS = (raw as { exams: MathGradeExam[] }).exams;

export const MATH_CATEGORY_ORDER: MathExamCategory[] = ['sat', 'high3', 'high2', 'high1'];

export const MATH_CATEGORY_LABELS: Record<MathExamCategory, string> = {
  sat: '모평 · 수능',
  high3: '고3 학력평가',
  high2: '고2 학력평가',
  high1: '고1 학력평가',
};

export function getMathGradeExam(key: string): MathGradeExam | undefined {
  return MATH_GRADE_EXAMS.find((exam) => exam.key === key);
}

export function getMathGradeExamsByCategory(category: MathExamCategory): MathGradeExam[] {
  return MATH_GRADE_EXAMS.filter((exam) => exam.category === category);
}
