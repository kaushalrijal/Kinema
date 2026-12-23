"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, X } from "lucide-react";
import Recomm from "@/components/carousel/searchRecoms";
import { getSearch } from "@/utils/request";
import Theme from "@/components/ui/theme/Theme";
import Logo from "@/components/ui/Logo";

const navLinks = [
  { path: "/", name: "Home" },
  { path: "/movies", name: "Movies" },
  { path: "/shows", name: "Shows" },
  { path: "/about", name: "About" },
];

const Navbar = () => {
  const [isOpen, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [recommendations, setRecommendations] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  // The menu follows the route: navigating from it closes it.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const fetchSearchResults = async () => {
      if (!search.trim()) {
        setRecommendations([]);
        return;
      }

      try {
        setIsSearching(true);
        const result = await getSearch(search);
        if (result) {
          const filteredResult = result.filter(
            (x) => x.media_type === "movie" || x.media_type === "tv"
          );
          setRecommendations(filteredResult);
        } else {
          setRecommendations([]);
        }
      } catch (error) {
        console.error("Search error:", error);
        setRecommendations([]);
      } finally {
        setIsSearching(false);
      }
    };

    const debounceTimer = setTimeout(fetchSearchResults, 300);
    return () => clearTimeout(debounceTimer);
  }, [search]);

  // Dismiss the suggestions with Escape, without clearing what was typed.
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setRecommendations([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = search.trim();
    if (query) {
      router.push(`/search?query=${encodeURIComponent(query)}`);
      setSearch("");
      setRecommendations([]);
    }
  };

  return (
    <nav className="sticky top-0 z-50 w-full bg-paper/95 backdrop-blur-md">
      <div className="container">
        <div className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between md:gap-6 md:py-3.5">
          {/* Logo and mobile menu button */}
          <div className="flex items-center justify-between">
            <Link
              href="/"
              aria-label="Kinema — home"
              className="rounded-[2px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              <Logo className="h-7 w-[151px] sm:h-8 sm:w-[171px]" />
              <span className="sr-only">Kinema</span>
            </Link>
            <button
              type="button"
              className="rounded-[2px] border-2 border-ink p-1.5 text-ink transition-colors hover:bg-ink hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper md:hidden"
              onClick={() => setOpen(!isOpen)}
              aria-expanded={isOpen}
              aria-controls="site-menu"
              aria-label={isOpen ? "Close menu" : "Open menu"}
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          {/* Navigation links: active = an inverted cell, the mark's letter frame */}
          <div
            id="site-menu"
            className={`${isOpen ? "block" : "hidden"} md:block`}
          >
            <ul className="flex flex-col gap-1 md:flex-row md:items-center md:gap-1.5">
              {navLinks.map((navItem) => {
                const isActive = pathname === navItem.path;
                return (
                  <li key={navItem.path}>
                    <Link
                      href={navItem.path}
                      aria-current={isActive ? "page" : undefined}
                      className={`block rounded-[2px] border-2 px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.08em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                        isActive
                          ? "border-ink bg-ink text-paper"
                          : "border-transparent text-ink hover:border-ink"
                      }`}
                    >
                      {navItem.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Search and theme */}
          <div
            className={`${isOpen ? "block" : "hidden"} md:block`}
            onKeyDown={handleKeyDown}
          >
            <form
              onSubmit={handleSubmit}
              role="search"
              aria-label="Site search"
              className="flex items-center gap-2"
            >
              <div className="relative w-full md:w-64">
                <input
                  // type="text" (not "search") so Escape can close the
                  // suggestions without the browser also wiping the query.
                  type="text"
                  role="searchbox"
                  enterKeyHint="search"
                  autoComplete="off"
                  aria-label="Search movies and shows"
                  className="field py-1.5 pl-3 pr-9"
                  placeholder="Search movies or shows…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  ref={inputRef}
                  required
                />
                {search !== "" && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearch("");
                      inputRef.current?.focus();
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-[2px] p-1 text-ink-2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                {search.trim() !== "" && (isSearching || recommendations.length > 0) && (
                  <div
                    className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-[2px] border-2 border-ink bg-cell"
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {isSearching && recommendations.length === 0 ? (
                      <p className="px-4 py-3 text-sm text-ink-2">
                        Searching…
                      </p>
                    ) : (
                      <Recomm
                        results={recommendations.slice(0, 5)}
                        setSearch={setSearch}
                      />
                    )}
                  </div>
                )}
              </div>
              <button
                type="submit"
                aria-label="Search"
                className="rounded-[2px] border-2 border-accent bg-accent p-2 text-on-accent transition-colors hover:bg-accent-strong hover:border-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
              >
                <Search className="h-5 w-5" aria-hidden="true" />
              </button>
              <Theme />
            </form>
          </div>
        </div>
      </div>
      {/* The nav's bottom edge is the page's top sprocket rail. */}
      <div className="rail-thin" aria-hidden="true" />
    </nav>
  );
};

export default Navbar;
