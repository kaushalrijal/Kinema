import { Movie, MovieDetails, Show, ShowDetails, ApiResponse, SimilarResponse, SearchResult } from "@/types";

const API_KEY = process.env.NEXT_PUBLIC_API_KEY;
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL;

export const getTrendingMovies = async () => {
  const res = await fetch(
    `${BASE_URL}/trending/movie/week?language=en-US&api_key=${API_KEY}`,
    { cache: "no-store" }
  );
  const data = await res.json();
  return data.results;
};

export const getTrendingSeries = async () => {
  const res = await fetch(
    `${BASE_URL}/trending/tv/day?language=en-US&api_key=${API_KEY}`,
    { cache: "no-store" }
  );
  const data = await res.json();
  return data.results;
};

export const getTrending = async () => {
  const res = await fetch(
    `${BASE_URL}/trending/all/day?language=en-US&api_key=${API_KEY}`,
    { cache: "no-store" }
  );
  const data = await res.json();
  return data.results;
};

export const getMovies = async (query) => {
  const res = await fetch(
    `${BASE_URL}/search/movie?api_key=${API_KEY}&query=${query}`
  );
  const data = await res.json();
  return data.results;
};

export const getSearch = async (query) => {
  const res = await fetch(
    `${BASE_URL}/search/multi?api_key=${API_KEY}&query=${query}`
  );
  const data = await res.json();
  return data.results;
};

export const getMovieDetails = async (id: number): Promise<MovieDetails | null> => {
  try {
    const res = await fetch(`${BASE_URL}/movie/${id}?api_key=${API_KEY}`);
    if (!res.ok) {
      console.error(`HTTP error fetching movie ${id}! status: ${res.status}`);
      return null;
    }
    const data = await res.json();
    if (!data || typeof data.id !== 'number') {
      console.error(`Invalid data structure for movie ID ${id}:`, data);
      return null;
    }
    return data;
  } catch (error) {
    console.error(`Error in getMovieDetails for ID ${id}:`, error);
    return null;
  }
};

export const getSeriesDetails = async (id: number): Promise<ShowDetails | null> => {
  const res = await fetch(`${BASE_URL}/tv/${id}?api_key=${API_KEY}`);
  const data = await res.json();
  return data;
};

export const getSimilarMovies = async (id: number): Promise<SimilarResponse> => {
  const res = await fetch(`${BASE_URL}/movie/${id}/similar?api_key=${API_KEY}`);
  const data = await res.json();
  return data;
};

export const getSimilarSeries = async (id: number): Promise<SimilarResponse> => {
  const res = await fetch(`${BASE_URL}/tv/${id}/similar?api_key=${API_KEY}`);
  const data = await res.json();
  return data;
};

export const getTopRatedMovies = async (): Promise<Movie[]> => {
  try {
  const res = await fetch(`${BASE_URL}/movie/top_rated?api_key=${API_KEY}`);
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
  const data = await res.json();
     if (!Array.isArray(data.results)) {
      console.error('Unexpected API response for top rated movies:', data);
      throw new Error('API response for top rated movies does not contain a results array');
    }
    return data.results;
  } catch (error) {
    console.error('Error fetching top rated movies:', error);
    throw error;
  }
};

export const getTopRatedSeries = async (): Promise<Show[]> => {
  try {
  const res = await fetch(`${BASE_URL}/tv/top_rated?api_key=${API_KEY}`);
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
  const data = await res.json();
     if (!Array.isArray(data.results)) {
      console.error('Unexpected API response for top rated series:', data);
      throw new Error('API response for top rated series does not contain a results array');
    }
    return data.results;
  } catch (error) {
    console.error('Error fetching top rated series:', error);
    throw error;
  }
};

export const discoverMovies = async () => {
  const res = await fetch(`${BASE_URL}/discover/movie?api_key=${API_KEY}`);
  const data = await res.json();
  return data.results;
};

export interface PaginatedResult<T> {
  results: T[];
  page: number;
  totalPages: number;
}

const LATEST_REVALIDATE_SECONDS = 1800;
const MAX_TMDB_PAGE = 500;

async function fetchLatestMedia<T>(
  mediaType: "movie" | "tv",
  page: number
): Promise<PaginatedResult<T>> {
  const safePage = Math.min(Math.max(Math.floor(page) || 1, 1), MAX_TMDB_PAGE);
  const dateField =
    mediaType === "movie" ? "primary_release_date" : "first_air_date";
  const today = new Date().toISOString().slice(0, 10);
  const params = new URLSearchParams({
    api_key: API_KEY || "",
    language: "en-US",
    page: String(safePage),
    sort_by: `${dateField}.desc`,
    [`${dateField}.lte`]: today,
    "vote_count.gte": "15",
    include_adult: "false",
  });

  const res = await fetch(`${BASE_URL}/discover/${mediaType}?${params}`, {
    next: { revalidate: LATEST_REVALIDATE_SECONDS },
  });
  if (!res.ok) {
    throw new Error(`HTTP error! status: ${res.status}`);
  }
  const data = await res.json();
  const results: T[] = Array.isArray(data?.results) ? data.results : [];
  const totalPages = Math.min(
    Math.max(Number(data?.total_pages) || 1, 1),
    MAX_TMDB_PAGE
  );
  return {
    results,
    page: Number(data?.page) || safePage,
    totalPages,
  };
}

/** Newest movie releases first (paginated, no future releases). */
export const getLatestMovies = (page = 1) =>
  fetchLatestMedia<Movie>("movie", page);

/** Newest show premieres first (paginated, no future premieres). */
export const getLatestShows = (page = 1) =>
  fetchLatestMedia<Show>("tv", page);

export const getPopularMovies = async (): Promise<Movie[]> => {
  const res = await fetch(
    `${BASE_URL}/movie/popular?language=en-US&page=1&api_key=${API_KEY}`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
};

export const getPopularSeries = async (): Promise<Show[]> => {
  const res = await fetch(
    `${BASE_URL}/tv/popular?language=en-US&page=1&api_key=${API_KEY}`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
};

export const searchMulti = async (query: string): Promise<ApiResponse<SearchResult>> => {
  const res = await fetch(`${BASE_URL}/search/multi?api_key=${API_KEY}&query=${query}`);
  const data = await res.json();
  return data;
};
