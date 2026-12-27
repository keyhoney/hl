/** Canonical order of subjects as used across the UI. */
export const ALL_SUBJECTS = ['대수', '미적분 I', '확률과 통계'] as const;

export type SubjectName = (typeof ALL_SUBJECTS)[number];

export const SUBJECT_SLUGS: Record<SubjectName, string> = {
  대수: 'algebra',
  '미적분 I': 'calculus-1',
  '확률과 통계': 'probability-stats',
};

export function subjectToSlug(subject: string): string {
  return SUBJECT_SLUGS[subject as SubjectName] ?? encodeURIComponent(subject);
}

export function slugToSubject(slug: string): SubjectName | undefined {
  return ALL_SUBJECTS.find((subject) => SUBJECT_SLUGS[subject] === slug);
}
