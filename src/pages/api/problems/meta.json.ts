import type { APIRoute } from 'astro';
import { getProblems } from '../../../data/problems';

export const prerender = true;

const PAGE = 12;

/**
 * 문제집 보관함(`/cart`) 및 인쇄(`/print`)용 경량 메타 인덱스.
 *
 * 검색용 전문(`q`)을 제외하여 초기 전송량을 크게 줄입니다.
 * `p`는 원본 목록(`/api/problems/{page}.json`, `/api/problems/print/{page}.json`)의 페이지 번호입니다.
 */
export const GET: APIRoute = async () => {
  const all = await getProblems();

  const items = all.map((problem, index) => ({
    id: problem.id,
    p: Math.floor(index / PAGE) + 1,
    y: problem.year,
    m: problem.month,
    e: problem.examType,
    s: problem.subject,
    n: problem.problemNumber,
    d: problem.difficulty,
    pt: problem.points,
    at: problem.answerType,
    ans: problem.answer,
    ch: problem.chapter,
    co: problem.chapterOrder,
    sc: problem.subChapter,
    so: problem.subChapterOrder,
    u: problem.unitName,
    c: problem.concepts,
  }));

  return new Response(
    JSON.stringify({
      total: all.length,
      pageSize: PAGE,
      totalPages: Math.max(1, Math.ceil(all.length / PAGE)),
      items,
    }),
    {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }
  );
};
