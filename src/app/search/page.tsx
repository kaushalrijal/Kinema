import Link from "next/link";
import { getSearch } from "@/utils/request";
import Notice from "@/components/ui/feedback/Notice";
import SearchPage from "./search_page";

export default async function Search({
  searchParams,
}: {
  searchParams: { query?: string };
}) {
  const searchText = (searchParams.query ?? "").trim();

  // Never call the API with an empty term.
  if (!searchText) {
    return (
      <div className="container min-h-screen space-y-8 py-12">
        <h1 className="page-title">Search</h1>
        <Notice
          title="What do you want to watch?"
          body="Type a movie or show name in the search box above."
          action={
            <Link href="/" className="btn-primary">
              Browse popular
            </Link>
          }
        />
      </div>
    );
  }

  let results: any[] = [];
  let failed = false;

  try {
    results = (await getSearch(searchText)) || [];
  } catch (error) {
    console.error("Error running search:", error);
    failed = true;
  }

  if (failed) {
    return (
      <div className="container min-h-screen space-y-8 py-12">
        <h1 className="page-title">Search</h1>
        <Notice
          title="We couldn’t run that search"
          body="Check your connection, then try again."
          action={
            <Link
              href={`/search?query=${encodeURIComponent(searchText)}`}
              className="btn-primary"
            >
              Try again
            </Link>
          }
        />
      </div>
    );
  }

  const movies = results.filter((item) => item?.media_type === "movie");
  const series = results.filter((item) => item?.media_type === "tv");

  return (
    <div className="container min-h-screen py-12">
      <SearchPage
        movies={movies}
        series={series}
        searchQuery={searchText}
      />
    </div>
  );
}
