import ChevronLeft from "./assets/chevron-left.svg";
import ChevronRight from "./assets/chevron-right.svg";

enum PageSelectorClick {
  FIRST = 0,
  LAST = 3,
  PREVIOUS = 2,
  NEXT = 1,
}

interface PageSelectorProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: PageSelectorClick) => void;
}

const PageSelector = ({ currentPage, totalPages, onPageChange }: PageSelectorProps) => {
  const isFirstPage = currentPage === 1;
  const isLastPage = currentPage === totalPages;

  return (
    <nav className="flex flex-row items-center gap-x-[5px]" aria-label="Pagination">
      <button
        type="button"
        className={`bg-transparent border-none ${isFirstPage ? "text-gray-500 cursor-default" : "text-black cursor-pointer"} select-none`}
        onClick={() => !isFirstPage && onPageChange(PageSelectorClick.FIRST)}
        disabled={isFirstPage}
        aria-label="Go to first page"
      >
        First
      </button>
      <button
        type="button"
        className={`bg-transparent border-none p-0 ${isFirstPage ? "cursor-default" : "cursor-pointer"}`}
        onClick={() => !isFirstPage && onPageChange(PageSelectorClick.PREVIOUS)}
        disabled={isFirstPage}
        aria-label="Go to previous page"
      >
        <ChevronLeft className={`h-8 w-8 p-1 ${isFirstPage ? "fill-gray-500" : "fill-black"}`} />
      </button>
      <div className="py-2 px-3 h-8 flex flex-row items-center" aria-live="polite">
        {currentPage} of {totalPages}
      </div>
      <button
        type="button"
        className={`bg-transparent border-none p-0 ${isLastPage ? "cursor-default" : "cursor-pointer"}`}
        onClick={() => !isLastPage && onPageChange(PageSelectorClick.NEXT)}
        disabled={isLastPage}
        aria-label="Go to next page"
      >
        <ChevronRight className={`h-8 w-8 p-1 ${isLastPage ? "fill-gray-500" : "fill-black"}`} />
      </button>
      <button
        type="button"
        className={`bg-transparent border-none ${isLastPage ? "text-gray-500 cursor-default" : "text-black cursor-pointer"} select-none`}
        onClick={() => !isLastPage && onPageChange(PageSelectorClick.LAST)}
        disabled={isLastPage}
        aria-label="Go to last page"
      >
        Last
      </button>
    </nav>
  );
};

export default PageSelector;
