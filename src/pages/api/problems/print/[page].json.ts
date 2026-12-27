import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import PrintProblem from '../../../../components/PrintProblem.astro';
import { getProblems } from '../../../../data/problems';
import type { APIRoute, GetStaticPaths } from 'astro';

export const prerender = true;

/** `/api/problems/index.json`의 `p`(페이지)와 반드시 같은 크기여야 합니다. */
const PAGE = 12;

export const getStaticPaths: GetStaticPaths = async () => {
  const all = await getProblems();
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE));
  return Array.from({ length: totalPages }, (_, i) => ({
    params: { page: String(i + 1) },
  }));
};

/**
 * 문제집에서 선택한 문항을 A4 2단 문제집 PDF로 조립할 때 사용하는
 * 문항별 인쇄용 HTML 조각입니다. 목록 카드 API와 같은 12문항 단위로
 * 나누어, 장바구니에 담긴 문항이 속한 페이지만 내려받게 합니다.
 */
export const GET: APIRoute = async ({ params }) => {
  const page = Math.max(1, parseInt(params.page ?? '1') || 1);
  const all = await getProblems();
  const chunk = all.slice((page - 1) * PAGE, page * PAGE);

  const site = import.meta.env.SITE ?? 'https://howlearn.kr';
  const container = await AstroContainer.create();

  const items = await Promise.all(
    chunk.map(async (problem) => ({
      id: problem.id,
      html: await container.renderToString(PrintProblem, {
        props: {
          problem,
          href: new URL(`/problem/${problem.id}`, site).href,
        },
      }),
    }))
  );

  return new Response(
    JSON.stringify({
      page,
      total: all.length,
      totalPages: Math.ceil(all.length / PAGE),
      items,
    }),
    {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }
  );
};
