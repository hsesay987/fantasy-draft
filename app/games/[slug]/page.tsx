import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../../components/pixel/pixel.css";
import "../gamePage.css";
import { DAILY_TITLES } from "../../lib/daily";
import { gamesOf, kindMeta, type LibraryGame } from "../../play/library";
import { themeOf } from "../theme";
import { LANDINGS, howToPlay, landing, landingFor, landingGames, type Landing } from "../landing";

export const dynamicParams = false;
export const generateStaticParams = () => LANDINGS.map((l) => ({ slug: l.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = landing((await params).slug);
  if (!l) return {};
  const url = `/games/${l.slug}`;
  return {
    title: { absolute: `${l.seoTitle} | TopPic` },
    description: l.description,
    keywords: [landingGames(l)[0]?.title, ...(l.aka ?? [])].filter(Boolean) as string[],
    alternates: { canonical: url },
    openGraph: { type: "website", url, title: l.seoTitle, description: l.description, siteName: "TopPic" },
    twitter: { card: "summary", title: l.seoTitle, description: l.description },
  };
}

/** Questions people search for, answered from what the game actually is. */
function faqOf(l: Landing, main: LibraryGame): { q: string; a: string }[] {
  const t = main.title;
  const faq = [
    { q: `Is ${t} free?`, a: `Yes. You can play ${t} free in your browser, on a phone or a computer, with nothing to download.` },
    { q: `How many people can play ${t}?`, a: `${main.players}.${main.kind === "party" ? " Everyone plays on their own phone: one person opens a room and shares the code." : ""}` },
  ];
  const daily = landingGames(l).find((g) => g.daily)?.daily;
  if (daily) faq.push({ q: `Is there a daily ${t}?`, a: `Yes. There is a new ${DAILY_TITLES[daily]} puzzle every day, the same for everyone, and you can compare your score when you finish.` });
  if (main.kind === "draft") faq.push({ q: `What can I draft in ${t}?`, a: "Superheroes, villains, anime, Pokémon, mythology, animals, celebrities, movie icons, NBA legends, NFL players, countries and more. Every topic shows the drafts that suit it." });
  return faq;
}

export default async function GameLanding({ params }: Props) {
  const l = landing((await params).slug);
  const games = l ? landingGames(l) : [];
  if (!l || !games.length) notFound();
  const [main, ...modes] = games;
  const kind = kindMeta(main.kind);
  const how = howToPlay(l);
  const faq = faqOf(l, main);
  const daily = games.find((g) => g.daily)?.daily;
  const related = gamesOf(main.kind).filter((g) => !l.ids.includes(g.id)).flatMap((g) => { const r = landingFor(g.id); return r ? [{ g, slug: r.slug }] : []; })
    .filter((x, i, all) => all.findIndex((y) => y.slug === x.slug) === i).slice(0, 6);
  const theme = themeOf(l.slug);
  const vars = { "--gp-top": theme.top, "--gp-bottom": theme.bottom, "--gp-accent": theme.accent, "--gp-ink": theme.ink } as React.CSSProperties;
  const Icon = main.icon;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://toppic.io";

  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "VideoGame", name: main.title, url: `${site}/games/${l.slug}`, description: l.description,
      alternateName: l.aka, genre: kind.title === "Draft" ? "Draft game" : kind.title === "Quiz" ? "Trivia game" : "Party game",
      gamePlatform: "Web browser", applicationCategory: "Game", operatingSystem: "Any", playMode: main.kind === "party" ? "MultiPlayer" : "SinglePlayer",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, publisher: { "@type": "Organization", name: "TopPic", url: site },
    },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Games", item: `${site}/games` },
        { "@type": "ListItem", position: 2, name: main.title, item: `${site}/games/${l.slug}` },
      ],
    },
  ];

  return (
    <div className="pixel gp" style={vars}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="gp-sky" aria-hidden>
        {theme.sky === "clouds" && <><i className="gp-cloud a" /><i className="gp-cloud b" /></>}
        {theme.sky === "stars" && <i className="gp-star" />}
      </div>
      <main className="gp-wrap">
        <Link href="/games" className="gp-back">&lt; All games</Link>

        <header className="gp-hero">
          <span className="gp-badge" aria-hidden><Icon /></span>
          <p className="gp-kind">{kind.title} game · {main.players}</p>
          <h1 className="gp-title">{main.title}</h1>
          <p className="gp-tag">{main.tagline}</p>
          <div className="gp-actions">
            <Link href={main.href} className="gp-play">▼ Play ▼<span className="gp-play-name">{main.title}</span></Link>
            <div className="gp-row">
              {daily && <Link href={`/daily/${daily}`} className="gp-alt">Today&apos;s puzzle</Link>}
              {modes.map((m) => <Link key={m.id} href={m.href} className="gp-alt">Play as a {kindMeta(m.kind).title.toLowerCase()} game</Link>)}
            </div>
          </div>
        </header>

        <section className="gp-box" aria-labelledby="about">
          <h2 id="about">What is it?</h2>
          {l.about.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
          {l.aka?.length ? <p className="gp-aka">Also known as: {l.aka.join(", ")}.</p> : null}
        </section>

        {how.length > 0 && (
          <section className="gp-box" aria-labelledby="how">
            <h2 id="how">How to play</h2>
            <ol className="gp-steps">{how.map((st) => <li key={st}><span>{st}</span></li>)}</ol>
          </section>
        )}

        <section className="gp-box" aria-labelledby="faq">
          <h2 id="faq">Questions</h2>
          <dl className="gp-faq">
            {faq.map((f) => <div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>)}
          </dl>
        </section>

        {related.length > 0 && (
          <section className="gp-box" aria-labelledby="more">
            <h2 id="more">More {kind.title.toLowerCase()} games</h2>
            <div className="gp-more">
              {related.map(({ g, slug }) => { const RIcon = g.icon; return <Link key={slug} href={`/games/${slug}`} className="gp-card"><RIcon aria-hidden /><div><b>{g.title}</b><span>{g.tagline}</span></div></Link>; })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
