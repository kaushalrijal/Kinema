import React from "react";
import Image from "next/image";
import Link from "next/link";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About - Kinema",
  description: "What Kinema is, who builds it, and how to get in touch.",
};

export default function AboutPage() {
  return (
    <div className="container min-h-screen space-y-16 py-12">
      {/* About Kinema */}
      <section className="space-y-6">
        <h1 className="page-title">About Kinema</h1>
        <div className="max-w-[65ch] space-y-4 text-base leading-relaxed text-ink-2 sm:text-lg">
          <p>
            Kinema is a free catalogue of films and shows — classics to new
            releases, in a range of qualities and subtitle languages.
          </p>
          <p>
            Search a title, narrow it by genre, country or language, and start
            watching. Everything is one click from the home page.
          </p>
        </div>
      </section>

      {/* About the Creator & Contact */}
      <section className="grid grid-cols-1 gap-8 md:grid-cols-2 md:items-start">
        {/* About the Creator */}
        <div className="flex flex-col space-y-6 rounded-[2px] border-2 border-ink bg-cell p-6 md:p-8">
          <h2 className="font-display text-lg uppercase leading-tight tracking-[-0.01em] text-ink">
            About the creator
          </h2>
          <Link
            href="https://kaushalrijal.com.np"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-4 rounded-[2px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            <Image
              src="/profile.png"
              alt=""
              height={64}
              width={64}
              className="rounded-[2px] border-2 border-ink"
              unoptimized
            />
            <div>
              <h3 className="text-base font-bold text-ink group-hover:underline decoration-2 underline-offset-2">
                Kaushal Rijal
              </h3>
              <p className="text-sm text-ink-2">Creator, Kinema</p>
            </div>
          </Link>
          <p className="max-w-[65ch] text-sm leading-relaxed text-ink-2">
            I built Kinema to learn Next.js and put the lessons into practice —
            the site is what clicked once tutorials stopped sticking.
            Contributions and suggestions are welcome; please don&rsquo;t ask me
            to add movies. Reach out to collaborate, report a bug, or give
            feedback.
          </p>
        </div>

        {/* Contact Form — behavior untouched, per the owner's instruction. */}
        <div className="rounded-[2px] border-2 border-ink bg-cell p-6 md:p-8">
          <h2 className="mb-6 font-display text-lg uppercase leading-tight tracking-[-0.01em] text-ink">
            Get in touch
          </h2>
          <form className="space-y-4">
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                Name
              </span>
              <input
                className="field mt-1"
                placeholder="Your name"
                type="text"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                Subject
              </span>
              <input
                className="field mt-1"
                placeholder="What is this about?"
                type="text"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                Email
              </span>
              <input
                className="field mt-1"
                placeholder="you@example.com"
                type="email"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                Message
              </span>
              <textarea
                className="field mt-1"
                placeholder="Your message"
                rows={4}
              />
            </label>
            <button className="btn-primary w-full" type="submit">
              Send message
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
