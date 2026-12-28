/**
 * suneungcalc.com data.js에서 수학 등급컷·표준점수 데이터를 추출합니다.
 *
 * 사용법:
 *   node scripts/extract-math-grade-cuts.mjs [data.js 경로]
 *
 * data.js 키 규칙
 *   - 202631st / 202653rd / 2025101st ... : 시행 연도(4) + 시행 월(1~2) + 학년(1st/2nd/3rd)
 *   - 20269sat / 202611sat ...           : 학년도(4) + 시행 월(1~2) + sat
 *     (sat는 6·9월 모평과 11월 수능이며, 실제 시행 연도는 학년도 - 1년)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const sourcePath = path.resolve(projectRoot, process.argv[2] ?? 'data.js');
const outPath = path.join(projectRoot, 'src', 'data', 'math-grade-cuts.json');
const probStatOutPath = path.join(projectRoot, 'src', 'data', 'prob-stat-conversions.json');

const expectedElectives = ['확률과 통계', '미적분', '기하'];

function fail(message) {
  console.error(`[extract-math-grade-cuts] ${message}`);
  process.exit(1);
}

if (!fs.existsSync(sourcePath)) {
  fail(`data.js 파일을 찾을 수 없습니다: ${sourcePath}`);
}
const sourceText = fs.readFileSync(sourcePath, 'utf8').replace(/^\uFEFF/, '');
if (!sourceText.trim()) {
  fail(
    `data.js 파일이 비어 있습니다: ${sourcePath}\n` +
      '  등급컷 데이터가 담긴 data.js를 저장한 뒤 다시 실행하세요.'
  );
}

let data;
try {
  data = new Function(`${sourceText}\n;return data;`)();
} catch (error) {
  fail(`data.js를 해석하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`);
}

const numericPattern = /^\d+(?:\.\d+)?$/;
const rowKey = /^(\d{4})(\d{1,2})(1st|2nd|3rd|sat)$/;

function toRow(value) {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [standard, percentile, grade] = value.map((item) =>
    item === null || item === undefined ? '' : String(item).trim()
  );
  if (!standard || !percentile || !grade) return null;
  return [standard, percentile, grade];
}

const exams = [];
const skipped = [];

for (const key of Object.keys(data)) {
  const match = rowKey.exec(key);
  if (!match) {
    skipped.push(`${key} (키 형식 불일치)`);
    continue;
  }
  const entry = data[key];
  const math = entry && typeof entry === 'object' ? entry['수학'] : undefined;
  if (!Array.isArray(math) || math.length === 0) {
    skipped.push(`${key} (수학 데이터 없음)`);
    continue;
  }

  const [, yearText, monthText, kind] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const gradeLevel = kind === '1st' ? 1 : kind === '2nd' ? 2 : 3;

  const first = math[0];
  const hasCoefficients = first && !Array.isArray(first) && typeof first === 'object';

  if (kind === 'sat') {
    const examYear = year - 1;
    const isCsat = month === 11;
    const base = {
      key,
      kind,
      gradeLevel,
      year,
      examYear,
      month,
      category: 'sat',
      label: isCsat ? `${year}학년도 대학수학능력시험` : `${year}학년도 ${month}월 모평`,
      shortLabel: isCsat ? '수능' : `${month}월 모평`,
    };

    if (!hasCoefficients) {
      skipped.push(`${key} (선택과목 계수 없음)`);
      continue;
    }

    const coefficients = {};
    for (const elective of expectedElectives) {
      const coef = first[elective];
      if (!Array.isArray(coef) || coef.length !== 3 || coef.some((n) => typeof n !== 'number')) {
        fail(`${key}의 ${elective} 계수가 올바르지 않습니다.`);
      }
      coefficients[elective] = coef;
    }

    const seen = new Set();
    const rows = [];
    let fallback;
    for (let i = 1; i < math.length; i += 1) {
      const row = toRow(math[i]);
      if (!row) continue;
      if (!numericPattern.test(row[0]) || Number(row[0]) <= 0) {
        fallback = [row[1], row[2]];
        continue;
      }
      if (seen.has(row[0])) continue;
      seen.add(row[0]);
      rows.push(row);
    }
    if (rows.length === 0) {
      skipped.push(`${key} (표준점수 표 없음)`);
      continue;
    }

    exams.push({
      ...base,
      scale: 'standard',
      coefficients,
      rows,
      ...(fallback ? { fallback } : {}),
    });
    continue;
  }

  if (kind === '3rd') {
    if (!hasCoefficients) {
      skipped.push(`${key} (고3 선택과목 계수 없음)`);
      continue;
    }

    const coefficients = {};
    for (const elective of expectedElectives) {
      const coef = first[elective];
      if (!Array.isArray(coef) || coef.length !== 3 || coef.some((n) => typeof n !== 'number')) {
        fail(`${key}의 ${elective} 계수가 올바르지 않습니다.`);
      }
      coefficients[elective] = coef;
    }

    const seen = new Set();
    const rows = [];
    let fallback;
    for (let i = 1; i < math.length; i += 1) {
      const row = toRow(math[i]);
      if (!row) continue;
      if (!numericPattern.test(row[0]) || Number(row[0]) <= 0) {
        fallback = [row[1], row[2]];
        continue;
      }
      if (seen.has(row[0])) continue;
      seen.add(row[0]);
      rows.push(row);
    }
    if (rows.length === 0) {
      skipped.push(`${key} (표준점수 표 없음)`);
      continue;
    }

    exams.push({
      key,
      kind,
      gradeLevel,
      year,
      examYear: year,
      month,
      category: 'high3',
      label: `${year}년 ${month}월 고3 학력평가`,
      shortLabel: '고3 학평',
      scale: 'standard',
      coefficients,
      rows,
      ...(fallback ? { fallback } : {}),
    });
    continue;
  }

  // 고1 / 고2: 배열 인덱스 0이 원점수 100점, 인덱스 100이 원점수 0점입니다.
  if (hasCoefficients) {
    skipped.push(`${key} (예상하지 못한 계수 데이터)`);
    continue;
  }

  const rawRows = Array.from({ length: 101 }, () => null);
  for (let index = 0; index < math.length && index <= 100; index += 1) {
    const row = toRow(math[index]);
    if (!row) continue;
    const rawScore = 100 - index;
    if (rawScore < 0 || rawScore > 100) continue;
    rawRows[rawScore] = row;
  }
  if (rawRows.every((row) => row === null)) {
    skipped.push(`${key} (원점수 표 없음)`);
    continue;
  }

  exams.push({
    key,
    kind,
    gradeLevel,
    year,
    examYear: year,
    month,
    category: gradeLevel === 1 ? 'high1' : 'high2',
    label: `${year}년 ${month}월 고${gradeLevel} 학력평가`,
    shortLabel: `고${gradeLevel} 학평`,
    scale: 'raw',
    rows: rawRows,
  });
}

if (exams.length === 0) {
  fail('추출된 수학 데이터가 없습니다.');
}

const categoryOrder = { sat: 0, high3: 1, high2: 2, high1: 3 };
exams.sort((a, b) => {
  if (a.category !== b.category) return categoryOrder[a.category] - categoryOrder[b.category];
  if (a.examYear !== b.examYear) return b.examYear - a.examYear;
  if (a.month !== b.month) return b.month - a.month;
  return b.key.localeCompare(a.key);
});

const result = {
  source: 'suneungcalc.com data.js (수학)',
  subjects: expectedElectives,
  exams,
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(result), 'utf8');

// 기존 모의고사 채점(확률과 통계)에서 사용하는 원점수→표준점수 변환표도
// 같은 data.js에서 함께 갱신합니다.
const PROB_STAT_ELECTIVE = '확률과 통계';
const validCommonScores = Array.from({ length: 75 }, (_, score) => score).filter(
  (score) => score !== 1 && score !== 73
);
const validElectiveScores = Array.from({ length: 27 }, (_, score) => score).filter(
  (score) => score !== 1 && score !== 25
);

function createRowLookup(rows) {
  const numericRows = rows
    .map((row) => ({ num: Number(row[0]), row }))
    .filter((entry) => Number.isFinite(entry.num) && entry.num > 0)
    .sort((a, b) => a.num - b.num);

  return (standardNumber) => {
    if (numericRows.length === 0) return null;
    let low = 0;
    let high = numericRows.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (numericRows[mid].num <= standardNumber) {
        found = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    if (found >= 0) return numericRows[found].row;
    return numericRows[0].row;
  };
}

const probStatExams = exams
  .filter((exam) => exam.kind === 'sat')
  .sort((a, b) => a.key.localeCompare(b.key))
  .map((exam) => {
    const [a, b, c] = exam.coefficients[PROB_STAT_ELECTIVE];
    const lookup = createRowLookup(exam.rows);
    const conversions = [];
    for (const common of validCommonScores) {
      for (const elective of validElectiveScores) {
        const standard = Math.floor(0.5 + a * common + b * elective + c);
        const row = lookup(standard);
        conversions.push({
          common,
          elective,
          total: common + elective,
          standard,
          percentile: row ? row[1] : 'N/A',
          grade: row ? row[2] : 'N/A',
        });
      }
    }
    const label =
      exam.month === 11
        ? `${exam.year}학년도 11월 대학수학능력시험`
        : `${exam.year}학년도 ${exam.month}월 대학수학능력시험 ${exam.month}월 모의평가`;

    return {
      key: exam.key,
      year: String(exam.year),
      month: String(exam.month),
      type: 'sat',
      label,
      coefficients: { a, b, c },
      conversionCount: conversions.length,
      conversions,
    };
  });

const probStatResult = {
  subject: PROB_STAT_ELECTIVE,
  formula: '표준점수 = floor(0.5 + a × 공통원점수 + b × 선택원점수 + c)',
  validCommonScores,
  validElectiveScores,
  exams: probStatExams,
};
fs.writeFileSync(probStatOutPath, JSON.stringify(probStatResult), 'utf8');

const counts = {};
for (const exam of exams) counts[exam.category] = (counts[exam.category] ?? 0) + 1;

console.log(`수학 등급컷 데이터 ${exams.length}개 회차 추출 완료`);
console.log(`  모평·수능: ${counts.sat ?? 0} / 고3 학평: ${counts.high3 ?? 0} / 고2 학평: ${counts.high2 ?? 0} / 고1 학평: ${counts.high1 ?? 0}`);
console.log(`  출력: ${outPath} (${fs.statSync(outPath).size.toLocaleString()} bytes)`);
console.log(`  모의고사 환산표: ${probStatOutPath} (${probStatExams.length}개 회차, ${fs.statSync(probStatOutPath).size.toLocaleString()} bytes)`);
if (skipped.length > 0) {
  console.log(`  건너뜀: ${skipped.join(', ')}`);
}
