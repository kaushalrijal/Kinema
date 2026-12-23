import React from "react";
import Link from "next/link";
import Logo from "@/components/ui/Logo";

const Footer = () => {
  return (
    <footer className="mt-16 w-full bg-paper">
      {/* The page's bottom film edge. */}
      <div className="rail" aria-hidden="true" />
      <div className="container space-y-8 pb-10 pt-8">
        {/* Disclaimer: same claims, said once, at a readable measure. */}
        <div className="max-w-3xl space-y-2">
          <p className="eyebrow">Disclaimer</p>
          <p className="max-w-[65ch] text-sm leading-relaxed text-ink-2">
            Kinema operates strictly as a link directory: we host no films or
            media files on our servers, and we are not responsible for the
            accuracy, compliance, copyright, legality, or decency of content on
            the sites we link to. For legal concerns, please contact the owner or
            host of the original media file.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-4 border-t-2 border-ink pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Logo className="h-4 w-[86px] text-ink-2" />
            <span className="text-xs text-ink-2">
              &copy; {new Date().getFullYear()} Kaushal Rijal
            </span>
          </div>
          <a
            href="https://github.com/kaushalrijal/kinema"
            target="_blank"
            rel="noopener noreferrer"
            className="w-fit rounded-[2px] text-xs font-bold uppercase tracking-[0.1em] text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            Open source
          </a>
        </div>

        {/* TMDB requires this attribution wherever their data appears. */}
        <p className="max-w-[65ch] text-xs text-ink-2">
          Catalogue data and artwork from{" "}
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-[2px] font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            TMDB
          </a>
          . This product uses the TMDB API but is not endorsed or certified by
          TMDB.
        </p>
      </div>
    </footer>
  );
};

export default Footer;
