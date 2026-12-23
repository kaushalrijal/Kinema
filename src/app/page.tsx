import Hero from "@/components/carousel/hero";
import CardGrid from "@/components/grid/cardsGrids";
import HorizontalCardCarousel from "@/components/carousel/HorizontalCardCarousel";
import { getTrendingMovies, getTrendingSeries } from "@/utils/request";

export default async function Home() {
  let trendingMovies: any[] = [];
  let trendingSeries: any[] = [];

  try {
    [trendingMovies, trendingSeries] = await Promise.all([
      getTrendingMovies(),
      getTrendingSeries(),
    ]);
  } catch (error) {
    console.error("Error fetching trending content:", error);
  }

  // Interleave instead of shuffling: a stable order for every visitor, so the
  // row doesn't reshuffle between renders.
  const movies = (trendingMovies || []).map((item) => ({
    ...item,
    media_type: "movie",
  }));
  const series = (trendingSeries || []).map((item) => ({
    ...item,
    media_type: "series",
  }));

  const popularNowItems: any[] = [];
  for (let i = 0; i < Math.max(movies.length, series.length); i++) {
    if (movies[i]) popularNowItems.push(movies[i]);
    if (series[i]) popularNowItems.push(series[i]);
  }

  return (
    <div className="space-y-14 pb-4">
      {/* Full-bleed: the strip runs edge to edge, rails included. */}
      <Hero />

      {popularNowItems.length > 0 && (
        <section className="container">
          <HorizontalCardCarousel title="Popular now" items={popularNowItems} />
        </section>
      )}

      <section className="container">
        <CardGrid />
      </section>
    </div>
  );
}
