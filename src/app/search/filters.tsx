"use client";

import { Fragment, useEffect, useState } from "react";
import { Listbox, Transition } from "@headlessui/react";
import { Check, ChevronsUpDown, SlidersHorizontal } from "lucide-react";

export interface FilterState {
  sort: string;
  genre: number | null;
  country: string | null;
  language: string | null;
}

interface Choice {
  label: string;
}

interface SortOption extends Choice {
  value: string;
}

const sortOptions: SortOption[] = [
  { value: "Popularity", label: "Most popular" },
  { value: "Release Date", label: "Newest first" },
  { value: "Ratings", label: "Highest rated" },
  { value: "A-Z", label: "A–Z by title" },
  { value: "Z-A", label: "Z–A by title" },
];

interface Genre extends Choice {
  id: number;
}

// TMDB movie and TV genres
const GENRES: Genre[] = [
  { id: 28, label: "Action" },
  { id: 12, label: "Adventure" },
  { id: 16, label: "Animation" },
  { id: 35, label: "Comedy" },
  { id: 80, label: "Crime" },
  { id: 99, label: "Documentary" },
  { id: 18, label: "Drama" },
  { id: 10751, label: "Family" },
  { id: 14, label: "Fantasy" },
  { id: 36, label: "History" },
  { id: 27, label: "Horror" },
  { id: 10402, label: "Music" },
  { id: 9648, label: "Mystery" },
  { id: 10749, label: "Romance" },
  { id: 878, label: "Science fiction" },
  { id: 10770, label: "TV movie" },
  { id: 53, label: "Thriller" },
  { id: 10752, label: "War" },
  { id: 37, label: "Western" },
  { id: 10759, label: "Action & adventure" },
  { id: 10762, label: "Kids" },
  { id: 10763, label: "News" },
  { id: 10764, label: "Reality" },
  { id: 10765, label: "Sci-fi & fantasy" },
  { id: 10766, label: "Soap" },
  { id: 10767, label: "Talk" },
  { id: 10768, label: "War & politics" },
];

interface Country extends Choice {
  code: string;
}

const COUNTRIES: Country[] = [
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "FR", label: "France" },
  { code: "IN", label: "India" },
  { code: "JP", label: "Japan" },
  { code: "KR", label: "South Korea" },
  { code: "CN", label: "China" },
  { code: "DE", label: "Germany" },
  { code: "IT", label: "Italy" },
  { code: "ES", label: "Spain" },
  { code: "RU", label: "Russia" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "BR", label: "Brazil" },
  { code: "TR", label: "Turkey" },
  { code: "MX", label: "Mexico" },
  { code: "AR", label: "Argentina" },
  { code: "SE", label: "Sweden" },
  { code: "NL", label: "Netherlands" },
  { code: "ZA", label: "South Africa" },
];

interface Language extends Choice {
  code: string;
}

const LANGUAGES: Language[] = [
  { code: "en", label: "English" },
  { code: "fr", label: "French" },
  { code: "es", label: "Spanish" },
  { code: "hi", label: "Hindi" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "ru", label: "Russian" },
];

/** One listbox, used by all four filters — same markup, same behaviour. */
function FilterListbox<T extends Choice>({
  label,
  value,
  options,
  onChange,
  placeholder,
}: {
  label: string;
  value: T | null;
  options: (T | null)[];
  onChange: (value: T | null) => void;
  placeholder: string;
}) {
  return (
    <Listbox value={value} onChange={onChange}>
      {({ open }) => (
        <div className="w-full">
          <Listbox.Label className="block text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
            {label}
          </Listbox.Label>
          <div className="relative mt-1">
            <Listbox.Button className="relative w-full cursor-pointer rounded-[2px] border-2 border-ink bg-cell py-2 pl-3 pr-10 text-left text-sm text-ink transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-paper">
              <span className="block truncate">
                {value ? value.label : placeholder}
              </span>
              <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2">
                <ChevronsUpDown
                  className="h-5 w-5 text-ink-2"
                  aria-hidden="true"
                />
              </span>
            </Listbox.Button>
            <Transition
              show={open}
              as={Fragment}
              leave="transition ease-in duration-100"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <Listbox.Options className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-[2px] border-2 border-ink bg-cell py-1 text-sm focus:outline-none">
                {options.map((option, index) => (
                  <Listbox.Option
                    key={option ? option.label : index}
                    value={option}
                    className={({ active }) =>
                      `relative cursor-pointer select-none py-2 pl-3 pr-9 ${
                        active
                          ? "bg-ink text-paper"
                          : "text-ink"
                      }`
                    }
                  >
                    {({ selected }) => (
                      <>
                        <span
                          className={`block truncate ${
                            selected ? "font-semibold" : "font-normal"
                          }`}
                        >
                          {option ? option.label : placeholder}
                        </span>
                        {selected && (
                          <Check
                            className="absolute inset-y-0 right-2 my-auto h-4 w-4"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    )}
                  </Listbox.Option>
                ))}
              </Listbox.Options>
            </Transition>
          </div>
        </div>
      )}
    </Listbox>
  );
}

export default function SearchFilters({
  onApply,
}: {
  onApply: (filter: FilterState) => void;
}) {
  const [selectedSort, setSelectedSort] = useState<SortOption>(sortOptions[0]);
  const [selectedGenre, setSelectedGenre] = useState<Genre | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<Language | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  // Tell the page whenever any filter changes.
  useEffect(() => {
    onApply({
      sort: selectedSort.value,
      genre: selectedGenre ? selectedGenre.id : null,
      country: selectedCountry ? selectedCountry.code : null,
      language: selectedLanguage ? selectedLanguage.code : null,
    });
  }, [selectedSort, selectedGenre, selectedCountry, selectedLanguage, onApply]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        className="btn-secondary"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        Filters
      </button>

      <Transition
        show={isOpen}
        as={Fragment}
        enter="transition ease-out duration-100"
        enterFrom="transform opacity-0 scale-95"
        enterTo="transform opacity-100 scale-100"
        leave="transition ease-in duration-75"
        leaveFrom="transform opacity-100 scale-100"
        leaveTo="transform opacity-0 scale-95"
      >
        <div className="absolute right-0 z-30 mt-2 w-64 origin-top-right space-y-4 rounded-[2px] border-2 border-ink bg-cell p-4">
          <FilterListbox
            label="Sort by"
            value={selectedSort}
            options={sortOptions}
            onChange={(option) => option && setSelectedSort(option)}
            placeholder="Sort"
          />
          <FilterListbox
            label="Genre"
            value={selectedGenre}
            options={[null, ...GENRES]}
            onChange={(option) => setSelectedGenre(option)}
            placeholder="All genres"
          />
          <FilterListbox
            label="Country"
            value={selectedCountry}
            options={[null, ...COUNTRIES]}
            onChange={(option) => setSelectedCountry(option)}
            placeholder="All countries"
          />
          <FilterListbox
            label="Language"
            value={selectedLanguage}
            options={[null, ...LANGUAGES]}
            onChange={(option) => setSelectedLanguage(option)}
            placeholder="All languages"
          />
        </div>
      </Transition>
    </div>
  );
}
