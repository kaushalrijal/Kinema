import Link from "next/link";
import React from "react";

interface PaginationProps {
  basePath: string;
  currentPage: number;
  totalPages: number;
  className?: string;
}

type PageSlot = number | "ellipsis";

/** First, last, current ±1 and a window near either end — at most 7 page cells. */
export function paginationSlots(
  currentPage: number,
  totalPages: number
): PageSlot[] {
  if (totalPages <= 1) return [1];
  const pages = new Set<number>([
    1,
    totalPages,
    currentPage,
    currentPage - 1,
    currentPage + 1,
  ]);
  if (currentPage <= 3) {
    [2, 3, 4].forEach((page) => pages.add(page));
  }
  if (currentPage >= totalPages - 2) {
    [totalPages - 1, totalPages - 2, totalPages - 3].forEach((page) =>
      pages.add(page)
    );
  }
  const sorted = Array.from(pages)
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  const slots: PageSlot[] = [];
  let previous = 0;
  for (const page of sorted) {
    if (previous && page - previous === 2) {
      slots.push(previous + 1);
    } else if (previous && page - previous > 2) {
      slots.push("ellipsis");
    }
    slots.push(page);
    previous = page;
  }
  return slots;
}

function pageHref(basePath: string, page: number) {
  return page <= 1 ? basePath : `${basePath}?page=${page}`;
}

const cellBase =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-[2px] border-2 px-2.5 text-xs font-bold uppercase tracking-[0.1em] transition-colors duration-150 sm:h-10 sm:min-w-10";

/**
 * Film-strip index: hard 2px cells with the current frame filled in Action
 * Blue. Page 1 is the clean base path; every other page is a shareable URL.
 */
const Pagination: React.FC<PaginationProps> = ({
  basePath,
  currentPage,
  totalPages,
  className = "",
}) => {
  if (totalPages <= 1) return null;
  const safeCurrent = Math.min(Math.max(currentPage, 1), totalPages);
  const slots = paginationSlots(safeCurrent, totalPages);
  const hasPrevious = safeCurrent > 1;
  const hasNext = safeCurrent < totalPages;

  const navEdge =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-[2px] border-2 px-3 text-xs font-bold uppercase tracking-[0.1em] transition-colors duration-150 sm:h-10";
  const enabledEdge =
    "border-ink text-ink hover:border-accent hover:bg-accent hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper";
  const disabledEdge = "cursor-not-allowed border-ink/25 text-ink-2 opacity-60";

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-wrap items-center justify-center gap-2 pt-2 ${className}`}
    >
      {hasPrevious ? (
        <Link
          href={pageHref(basePath, safeCurrent - 1)}
          className={`${navEdge} ${enabledEdge}`}
          aria-label={`Previous page, page ${safeCurrent - 1}`}
        >
          <span aria-hidden="true">←</span>
          <span className="hidden sm:inline">Prev</span>
        </Link>
      ) : (
        <span className={`${navEdge} ${disabledEdge}`} aria-disabled="true">
          <span aria-hidden="true">←</span>
          <span className="hidden sm:inline">Prev</span>
        </span>
      )}

      <ol className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        {slots.map((slot, index) =>
          slot === "ellipsis" ? (
            <li
              key={`ellipsis-${index}`}
              aria-hidden="true"
              className="inline-flex h-9 w-6 items-center justify-center text-sm font-bold text-ink-2 sm:h-10"
            >
              …
            </li>
          ) : (
            <li key={slot}>
              {slot === safeCurrent ? (
                <span
                  aria-current="page"
                  className={`${cellBase} border-accent bg-accent text-on-accent`}
                >
                  {slot}
                </span>
              ) : (
                <Link
                  href={pageHref(basePath, slot)}
                  aria-label={`Page ${slot}`}
                  className={`${cellBase} border-ink bg-cell text-ink hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper`}
                >
                  {slot}
                </Link>
              )}
            </li>
          )
        )}
      </ol>

      {hasNext ? (
        <Link
          href={pageHref(basePath, safeCurrent + 1)}
          className={`${navEdge} ${enabledEdge}`}
          aria-label={`Next page, page ${safeCurrent + 1}`}
        >
          <span className="hidden sm:inline">Next</span>
          <span aria-hidden="true">→</span>
        </Link>
      ) : (
        <span className={`${navEdge} ${disabledEdge}`} aria-disabled="true">
          <span className="hidden sm:inline">Next</span>
          <span aria-hidden="true">→</span>
        </span>
      )}
    </nav>
  );
};

export default Pagination;
