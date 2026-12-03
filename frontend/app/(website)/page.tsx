import { getHome, getPortfolio, getServices, getProducts, getBlogPosts, getSettings, getSeoEntries, resolveSeo } from "@/services/websiteService";
import { resolveMediaUrl } from "@/lib/media";
import SplitText from "@/components/website/SplitText";
import RevealImage from "@/components/website/RevealImage";
import FadeIn from "@/components/website/FadeIn";
import MagneticButton from "@/components/website/MagneticButton";
import HeroSlider from "@/components/website/home/HeroSlider";
import ProcessSection from "@/components/website/home/ProcessSection";
import AboutPreview from "@/components/website/home/AboutPreview";
import ServicesList from "@/components/website/services/ServicesList";
import ProductsCarousel from "@/components/website/home/ProductsCarousel";
import BlogHighlights from "@/components/website/home/BlogHighlights";
// import CareersBanner from "@/components/website/home/CareersBanner";
// import MapSection from "@/components/website/home/MapSection";
import Link from "next/link";
import FallbackImg from "@/components/website/FallbackImg";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  const seo = resolveSeo(await getSeoEntries().catch(() => []), "/", {
    title: "The Design Space — Luxury Interior Design",
    description: "Bespoke residential and commercial interior design — quiet, considered luxury from first sketch to final styling.",
  });
  return { title: seo.title, description: seo.description, keywords: seo.keywords };
}

export default async function HomePage() {
  const [home, featured, allServices, products, blogPosts, settings] = await Promise.all([
    getHome().catch(() => null),
    getPortfolio().catch(() => []),
    getServices().catch(() => []),
    getProducts().catch(() => []),
    getBlogPosts(undefined, 3).catch(() => []),
    getSettings().catch(() => null),
  ]);

  const visibility = home?.section_visibility;
  const isVisible = (key: keyof NonNullable<typeof visibility>) => visibility?.[key] !== false;
  const featuredServices = allServices.filter((s) => s.is_featured_home).length
    ? allServices.filter((s) => s.is_featured_home)
    : allServices.slice(0, 3);

  const hero = home?.hero;
  const heroSlides = (home?.hero_slides ?? [])
    .filter((s) => s.image_url)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((s) => ({ ...s, image_url: resolveMediaUrl(s.image_url) }));

  // Use slider when CMS slides are configured, otherwise fall back to single hero
  const useSlider = heroSlides.length > 0;
  // Build bento cards: prefer CMS-configured cards that have a valid image,
  // fall back to the first 3 published portfolio items when no CMS cards have images.
  const cmsBentoCards = (home?.grid_matrix?.cards ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => ({
      id: c.id,
      portfolioId: c.portfolio_id || null, // linked portfolio item id
      title: c.image_title,
      image: resolveMediaUrl(c.image_url) || "",
      span: c.grid_span_class,
    }));

  const cmsBentoHasImages = cmsBentoCards.some((c) => !!c.image);

  const gridCards = cmsBentoHasImages
    ? cmsBentoCards
    : featured.slice(0, 3).map((p, i) => ({
        id: p.id,
        portfolioId: p.id, // portfolio item directly
        title: p.title,
        image: resolveMediaUrl(p.images?.[0]?.file_url) || "",
        span: ["lg:col-span-1 lg:row-span-2", "lg:col-span-1", "lg:col-span-1"][i] || "",
      }));

  return (
    <>
      {/* ── Section A: Hero ─────────────────────────────────────────────── */}
      {isVisible("hero") && (
        useSlider ? (
          <HeroSlider slides={heroSlides} autoPlayInterval={5000} />
        ) : (
        <section className="relative h-[100svh] w-full overflow-hidden flex items-end">
          <div className="absolute inset-0">
            {hero?.video_url ? (
              <video
                className="w-full h-full object-cover aspect-[9/16] md:aspect-auto"
                autoPlay
                muted
                loop
                playsInline
                poster={resolveMediaUrl(hero?.poster_image)}
              >
                <source src={resolveMediaUrl(hero.video_url)} type="video/mp4" />
              </video>
            ) : hero?.poster_image ? (
              <img src={resolveMediaUrl(hero.poster_image)} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-[var(--ds-bg-alt)]" />
            )}
            <div className="absolute inset-0 bg-black/30" />
          </div>

          <div className="relative z-10 max-w-[1600px] w-full mx-auto px-6 md:px-10 pb-16 md:pb-20">
            <FadeIn>
              <p className="text-[12px] tracking-[0.3em] uppercase text-[var(--ds-gold)] mb-4">
                {hero?.mini_title || "THE DESIGN SPACE"}
              </p>
            </FadeIn>
            <SplitText
              text={hero?.main_title || "We Design Your Luxury Space"}
              as="h1"
              className="text-white font-light tracking-tight text-3xl sm:text-5xl lg:text-7xl xl:text-8xl max-w-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            />
            <FadeIn delay={0.7} className="max-w-xl mt-4 md:mt-6 flex flex-col sm:flex-row sm:items-center gap-4 md:gap-6">
              <p className="text-sm md:text-base text-white/80 leading-relaxed">
                {hero?.subtitle || "Bespoke interiors for those who see home as an art form."}
              </p>
              <MagneticButton
                as="a"
                href={hero?.cta_link || "/portfolio"}
                data-cursor="View"
                className="shrink-0 inline-flex items-center gap-2 px-5 md:px-6 py-3 md:py-3.5 bg-white text-[#1C1C1C] rounded-full text-[11px] tracking-[0.14em] uppercase font-medium"
              >
                {hero?.cta_label || "Explore Spaces"}
              </MagneticButton>
            </FadeIn>
          </div>
        </section>
        )
      )}

      {/* ── Section B: About Preview ─────────────────────────────────────── */}
      {isVisible("about_preview") && home?.about_preview && (
        <AboutPreview
          title={home.about_preview.title}
          body={home.about_preview.body}
          ctaLabel={home.about_preview.cta_label}
          image={home.about_preview.image}
        />
      )}

      {/* ── Section C: Services ──────────────────────────────────────── */}
      {isVisible("services_grid") && allServices.length > 0 && (
        <section className="bg-[var(--ds-bg-alt)] border-y border-[var(--ds-border)]">
          <div className="max-w-[1600px] mx-auto px-6 md:px-10 py-14 md:py-20">
            <FadeIn className="mb-8 md:mb-12 flex items-end justify-between">
              <div>
                <p className="text-[12px] tracking-[0.3em] uppercase text-[var(--ds-gold)] mb-3">What We Do</p>
                <h2 className="text-3xl md:text-5xl font-light tracking-tight text-[var(--ds-ink)]" style={{ fontFamily: "var(--font-display)" }}>
                  Design packages, built around you.
                </h2>
              </div>
              <Link href="/services" className="hidden sm:inline-flex text-[11px] tracking-[0.14em] uppercase border-b border-[var(--ds-ink)] pb-1 hover:text-[var(--ds-gold)] hover:border-[var(--ds-gold)] transition-colors text-[var(--ds-ink)] shrink-0 ml-8">
                View All Services
              </Link>
            </FadeIn>
            <ServicesList packages={allServices} />
            <FadeIn className="mt-8 md:mt-10 text-center">
              <Link
                href="/services"
                className="inline-flex items-center gap-2 px-7 py-3 border border-[var(--ds-ink)] text-[11px] tracking-[0.14em] uppercase font-semibold text-[var(--ds-ink)] hover:bg-[var(--ds-ink)] hover:text-[var(--ds-bg)] transition-all duration-300 rounded-full"
              >
                View All Services
              </Link>
            </FadeIn>
          </div>
        </section>
      )}

      {/* ── Section D: Bento Grid Matrix (Portfolio) ────────────────────── */}
      {isVisible("bento_portfolio") && (
      <section className="bg-[var(--ds-bg-alt)] py-10 md:py-14">
        <div className="max-w-[1600px] mx-auto px-6 md:px-10">
          <FadeIn className="text-center mb-8 md:mb-12">
            <span className="inline-block text-[11px] tracking-[0.3em] uppercase text-[var(--ds-gold)] mb-4 px-4 py-1.5 bg-[var(--ds-gold)]/10 rounded-full">
              {(home?.grid_matrix?.mini_title || "Selected Architecture").replace(/^\d+\s*\/\s*/, "")}
            </span>
            <h2
              className="text-3xl md:text-5xl font-light tracking-tight text-[var(--ds-ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              A curated look at spaces we&rsquo;ve shaped.
            </h2>
          </FadeIn>

          {gridCards.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-5">
              {gridCards.filter((card) => !!card.image).map((card, i) => (
                <Link key={card.id} href={card.portfolioId ? `/portfolio/${card.portfolioId}` : "/portfolio"} className={`relative group aspect-[3/4] rounded-xl overflow-hidden shadow-sm ${card.span}`}>
                  <FallbackImg
                    src={card.image}
                    alt={card.title}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    loading={i === 0 ? "eager" : "lazy"}
                  />
                  <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/60 to-transparent">
                    <p className="text-white text-sm font-medium tracking-wide">{card.title}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : featured.length > 0 ? (
            /* ── Horizontal scroll carousel fallback ── */
            <div className="overflow-x-auto pb-4 -mx-6 md:-mx-10 px-6 md:px-10 scrollbar-hide">
              <div className="flex gap-5 w-max">
                {featured.map((p) => (
                  <Link
                    key={p.id}
                    href={`/portfolio/${p.id}`}
                    className="w-[280px] md:w-[340px] shrink-0 group"
                  >
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[var(--ds-bg)] mb-3 shadow-sm">
                      <img
                        src={resolveMediaUrl(p.images?.[0]?.file_url) || "/logo.png"}
                        alt={p.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </div>
                    <p className="text-sm font-medium text-[var(--ds-ink)] truncate">{p.title}</p>
                    <p className="text-xs text-[var(--ds-ink-soft)] uppercase tracking-wide mt-0.5">{p.project_type}</p>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          <FadeIn className="mt-12 text-center">
            <Link
              href="/portfolio"
              className="inline-flex items-center gap-2 text-[12px] tracking-[0.14em] uppercase border-b border-[var(--ds-ink)] pb-1 hover:text-[var(--ds-gold)] hover:border-[var(--ds-gold)] transition-colors"
            >
              View Full Portfolio
            </Link>
          </FadeIn>
        </div>
      </section>
      )}

      {/* ── Section E: Process ───────────────────────────────────────────── */}
      <ProcessSection
        miniTitle={(home?.process?.mini_title || "How We Work").replace(/^\d+\s*\/\s*/, "")}
        steps={home?.process?.steps || []}
      />

      {/* ── Section F: Products Carousel ────────────────────────────────── */}
      {isVisible("products_carousel") && <ProductsCarousel products={products} />}

      {/* ── Section G: Blog Highlights ───────────────────────────────────── */}
      {isVisible("blog_highlights") && <BlogHighlights posts={blogPosts} />}

      {/* ── Section H: Careers Banner ──────────────────────────────────────
      {isVisible("careers_banner") && home?.careers_banner && (
        <CareersBanner
          title={home.careers_banner.title}
          subtitle={home.careers_banner.subtitle}
          ctaLabel={home.careers_banner.cta_label}
        />
      )} */}

      {/* ── Section I: Map ─────────────────────────────────────────────────
      {isVisible("map") && (
        <MapSection mapEmbedUrl={settings?.contact.map_embed_url} address={settings?.contact.office_address} />
      )} */}
    </>
  );
}
