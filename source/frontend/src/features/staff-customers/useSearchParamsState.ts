import { useSearchParams } from 'react-router';

const QUERY_PARAM = 'q';
const PAGE_PARAM = 'page';
const FIRST_PAGE = 1;

/** Search text and page live in the URL, so the list survives reload and can be shared as a link. */
export function useSearchParamsState() {
  const [params, setParams] = useSearchParams();
  const q = params.get(QUERY_PARAM) ?? '';
  const parsedPage = Number(params.get(PAGE_PARAM) ?? FIRST_PAGE);
  const page = Number.isInteger(parsedPage) && parsedPage >= FIRST_PAGE ? parsedPage : FIRST_PAGE;

  function write(nextQ: string, nextPage: number) {
    const next = new URLSearchParams();
    if (nextQ) next.set(QUERY_PARAM, nextQ);
    if (nextPage > FIRST_PAGE) next.set(PAGE_PARAM, String(nextPage));
    setParams(next);
  }

  return {
    q,
    page,
    setQuery: (nextQ: string) => write(nextQ.trim(), FIRST_PAGE),
    setPage: (nextPage: number) => write(q, nextPage),
  };
}
