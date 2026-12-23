import "./globals.css";
import Navbar from "@/components/layout/navbar";
import Footer from "@/components/layout/footer";
import { Poppins, Archivo_Black } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
});

// Display face: the heavy grotesque caps of the film-strip mark.
const archivoBlack = Archivo_Black({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
});

// Applies the saved theme before first paint so dark-mode visitors never see
// a light flash, and so the toggle reads a value that is already on <html>.
const themeScript = `try{var t=localStorage.getItem("hs_theme");if(!t){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.classList.toggle("dark",t==="dark")}catch(e){}`;

// Direction contract — emitted verbatim as the first child of <body> so it
// survives the production build and stays greppable (seed 49ec9f33).
const CONTRACT = `<!--THESIS: Kinema is a film strip, not a streaming dashboard: the mark's cells, perf rails and heavy caps become the page's structure, refusing rounded-card gradient-scrim layouts that bury artwork.
OWN-WORLD: ink-on-paper (light) / white-cells-on-black (dark), hard 2px frames, perf rails as real dividers, Archivo Black caps over Poppins text, one action blue only where you can act; artwork supplies every other color.
STORY: the visitor reads an honest celluloid catalogue and reaches playback in one click.
FIRST VIEWPORT: a full-bleed film frame — perf rail, bright unwashed still, hard-framed caption cell carrying the title in display caps, meta chips and a blue WATCH NOW.
FORM: full film-strip world; the user's pin beats roll assignment 4 (video-store shelf), challengers folded in as raises (cascade, rank-by-weight, quiet meta, one message per label). Seed 49ec9f33.
FINISH: unreviewed and undocumented is unfinished; this build ends with design documentation and verification.-->`;

export const metadata = {
  metadataBase: new URL("https://kinematv.vercel.app"),
  title: "Kinema — Cinema as it should be",
  description:
    "Kinema is a free place to find and watch movies and shows: a TMDB catalog with honest links to where each title plays.",
  alternatives: {
    canonical: "/",
  },
  openGraph: {
    title: "Kinema — Cinema as it should be",
    description:
      "Kinema is a free place to find and watch movies and shows: a TMDB catalog with honest links to where each title plays.",
    url: "https://kinematv.vercel.app",
    siteName: "Kinema",
    locale: "en_US",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          id="schema-org"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Kinema",
              url: "https://kinematv.vercel.app",
              description:
                "Kinema is a free place to find and watch movies and shows: a TMDB catalog with honest links to where each title plays.",
              potentialAction: {
                "@type": "SearchAction",
                target: "https://kinematv.vercel.app/search?query={search_term_string}",
                "query-input": "required name=search_term_string",
              },
            }),
          }}
        />
      </head>
      <body
        className={`${poppins.variable} ${archivoBlack.variable} font-poppins min-h-screen flex flex-col`}
      >
        <span
          aria-hidden="true"
          className="hidden"
          dangerouslySetInnerHTML={{ __html: CONTRACT }}
        />
        <Navbar />
        <main className="flex-1 flex flex-col justify-start">{children}</main>
        <Footer />
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  );
}
