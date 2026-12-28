import type {
  MathElective,
  MathGradeExam,
  MathGradeRow,
  RawScaleMathExam,
  StandardScaleMathExam,
} from '../data/mathGradeCuts';

export const MATH_RAW_MAX = 100;
export const MATH_COMMON_MAX = 74;
export const MATH_ELECTIVE_MAX = 26;
export const MATH_GRADE_LEVELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/** 공통 원점수로 실제 달성 가능한 점수 (1점, 73점은 문항 배점상 불가능) */
export const VALID_COMMON_SCORES: number[] = Array.from({ length: MATH_COMMON_MAX + 1 }, (_, score) => score).filter(
  (score) => score !== 1 && score !== 73
);

/** 선택 원점수로 실제 달성 가능한 점수 (1점, 25점은 문항 배점상 불가능) */
export const VALID_ELECTIVE_SCORES: number[] = Array.from({ length: MATH_ELECTIVE_MAX + 1 }, (_, score) => score).filter(
  (score) => score !== 1 && score !== 25
);

export type RawScoreInput = {
  type: 'raw';
  rawScore: number;
};

export type StandardScoreInput = {
  type: 'standard';
  track: MathElective;
  common: number;
  elective: number;
};

export type MathScoreInput = RawScoreInput | StandardScoreInput;

export type MathScoreResult = {
  /** 표준점수 (문자열 그대로 유지) */
  standard: string;
  percentile: string;
  grade: string;
  /** 실제 조회에 사용된 원점수 정보 */
  raw: {
    total: number;
    rawScore?: number;
    common?: number;
    elective?: number;
  };
  /** 원점수 표에서 인접 점수로 보정된 경우 실제 조회된 원점수 */
  matchedRawScore?: number;
};

export type MathGradeCut = {
  grade: string;
  minStandard: string;
  percentile: string;
  /** 고1·고2 원점수 표에서만 산출 가능한 최소 원점수 */
  minRaw?: string;
};

export function calcStandardScore(
  coef: [number, number, number],
  common: number,
  elective: number
): number {
  return Math.floor(0.5 + coef[0] * common + coef[1] * elective + coef[2]);
}

function isValidRawScore(rawScore: number): boolean {
  return Number.isInteger(rawScore) && rawScore >= 0 && rawScore <= MATH_RAW_MAX;
}

type StandardLookup = (standardNumber: number) => MathGradeRow | null;

function createStandardLookup(exam: StandardScaleMathExam): StandardLookup {
  const numericRows = exam.rows
    .map((row) => ({ num: Number(row[0]), row }))
    .filter((entry) => Number.isFinite(entry.num) && entry.num > 0)
    .sort((a, b) => a.num - b.num);

  return (standardNumber: number): MathGradeRow | null => {
    if (numericRows.length === 0) return null;

    // 정확한 표준점수 행이 없으면(해당 표준점수를 받은 수험생이 없는 경우)
    // 표준점수 이하에서 가장 가까운 행을 사용합니다.
    let low = 0;
    let high = numericRows.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (numericRows[mid]!.num <= standardNumber) {
        found = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    if (found >= 0) return numericRows[found]!.row;
    // 산출된 표준점수가 공개 표의 최저 표준점수보다 낮은 경우 최저 행을 사용합니다.
    return numericRows[0]!.row;
  };
}

function normalizeStandardRow(exam: StandardScaleMathExam, standard: string): MathGradeRow | null {
  const standardNumber = Number(standard);
  const row = createStandardLookup(exam)(standardNumber);
  if (row) return row;
  if (exam.fallback) return [standard, exam.fallback[0], exam.fallback[1]];
  return null;
}

function lookupRawScale(exam: RawScaleMathExam, rawScore: number): MathScoreResult | null {
  if (!isValidRawScore(rawScore)) return null;

  const exact = exam.rows[rawScore];
  if (exact) {
    return {
      standard: exact[0],
      percentile: exact[1],
      grade: exact[2],
      raw: { rawScore, total: rawScore },
    };
  }

  // 원점수 표에 없는 점수(문항 배점상 불가능한 점수, 일부 회차의 누락 구간)는
  // 가까운 실제 점수 행으로 보정합니다. (낮은 원점수 우선)
  for (let candidate = rawScore - 1; candidate >= 0; candidate -= 1) {
    const row = exam.rows[candidate];
    if (row) {
      return {
        standard: row[0],
        percentile: row[1],
        grade: row[2],
        raw: { rawScore, total: rawScore },
        matchedRawScore: candidate,
      };
    }
  }
  for (let candidate = rawScore + 1; candidate <= MATH_RAW_MAX; candidate += 1) {
    const row = exam.rows[candidate];
    if (row) {
      return {
        standard: row[0],
        percentile: row[1],
        grade: row[2],
        raw: { rawScore, total: rawScore },
        matchedRawScore: candidate,
      };
    }
  }
  return null;
}

function lookupStandardScale(exam: StandardScaleMathExam, input: StandardScoreInput): MathScoreResult | null {
  const { track, common, elective } = input;
  if (!Number.isInteger(common) || common < 0 || common > MATH_COMMON_MAX) return null;
  if (!Number.isInteger(elective) || elective < 0 || elective > MATH_ELECTIVE_MAX) return null;
  const coef = exam.coefficients[track];
  if (!coef) return null;

  const standardNumber = calcStandardScore(coef, common, elective);
  const standard = String(standardNumber);
  const row = normalizeStandardRow(exam, standard);
  if (!row) return null;

  return {
    standard,
    percentile: row[1],
    grade: row[2],
    raw: { common, elective, total: common + elective },
  };
}

export function lookupMathScore(exam: MathGradeExam, input: MathScoreInput): MathScoreResult | null {
  if (exam.scale === 'raw') {
    if (input.type !== 'raw') return null;
    return lookupRawScale(exam, input.rawScore);
  }
  if (input.type !== 'standard') return null;
  return lookupStandardScale(exam, input);
}

function buildRawScaleGradeCuts(exam: RawScaleMathExam): MathGradeCut[] {
  const byGrade = new Map<string, { row: MathGradeRow; raw: number }>();

  // 원점수가 낮은 순(표준점수가 낮은 순)으로 훑어 각 등급의 최소 표준점수/원점수를 찾습니다.
  for (let raw = 0; raw <= MATH_RAW_MAX; raw += 1) {
    const row = exam.rows[raw];
    if (!row) continue;
    const grade = row[2];
    if (!/^[1-9]$/.test(grade)) continue;
    if (!byGrade.has(grade)) byGrade.set(grade, { row, raw });
  }

  return MATH_GRADE_LEVELS.flatMap((grade) => {
    const found = byGrade.get(grade);
    if (!found) return [];
    return [
      {
        grade,
        minStandard: found.row[0],
        percentile: found.row[1],
        minRaw: String(found.raw),
      },
    ];
  });
}

function buildStandardScaleGradeCuts(
  exam: StandardScaleMathExam,
  track: MathElective
): MathGradeCut[] {
  const coef = exam.coefficients[track];
  if (!coef) return [];

  const lookupStandard = createStandardLookup(exam);
  const best = new Map<string, { standard: number; percentile: string }>();

  for (const common of VALID_COMMON_SCORES) {
    for (const elective of VALID_ELECTIVE_SCORES) {
      const standard = calcStandardScore(coef, common, elective);
      const row = lookupStandard(standard);
      if (!row) continue;
      const grade = row[2];
      if (!/^[1-9]$/.test(grade)) continue;
      const current = best.get(grade);
      if (!current || standard < current.standard) {
        best.set(grade, { standard, percentile: row[1] });
      }
    }
  }

  return MATH_GRADE_LEVELS.flatMap((grade) => {
    const found = best.get(grade);
    if (!found) return [];
    return [
      {
        grade,
        minStandard: String(found.standard),
        percentile: found.percentile,
      },
    ];
  });
}

export function buildMathGradeCuts(exam: MathGradeExam, track?: MathElective): MathGradeCut[] {
  if (exam.scale === 'raw') return buildRawScaleGradeCuts(exam);
  if (!track) return [];
  return buildStandardScaleGradeCuts(exam, track);
}

export type RawScaleTableRow = {
  rawScore: number;
  standard: string;
  percentile: string;
  grade: string;
};

/** 고1·고2 원점수 표를 원점수 내림차순으로 반환합니다. */
export function getRawScaleTableRows(exam: RawScaleMathExam): RawScaleTableRow[] {
  const rows: RawScaleTableRow[] = [];
  for (let raw = MATH_RAW_MAX; raw >= 0; raw -= 1) {
    const row = exam.rows[raw];
    if (!row) continue;
    rows.push({
      rawScore: raw,
      standard: row[0],
      percentile: row[1],
      grade: row[2],
    });
  }
  return rows;
}

export type StandardScaleTableRow = {
  standard: string;
  percentile: string;
  grade: string;
};

/** 고3·모평·수능 표준점수 표를 표준점수 내림차순으로 반환합니다. */
export function getStandardScaleTableRows(exam: StandardScaleMathExam): StandardScaleTableRow[] {
  return [...exam.rows]
    .filter((row) => /^\d+$/.test(row[0]))
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map((row) => ({ standard: row[0], percentile: row[1], grade: row[2] }));
}
