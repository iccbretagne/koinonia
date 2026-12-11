import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, FileText, Ticket } from "lucide-react";
import { dateAndPlace, formatDateTime } from "@/components/ticketing/format";
import { AGE_GROUP_LABEL, PAYMENT_METHOD_LABEL, formatEuros } from "@/modules/ticketing/schemas";
import { CHANNEL_URL, COVER_VEIL_DEFAULT, DEFAULT_BOOKING_LABEL, COVER_VEIL_OPACITY, buttonTargetSchema, journeyHref, visibleDocument, type ButtonTarget, type JourneyLinks, type ScreenTarget, type SiteButton } from "@/lib/site-engine/site-schemas";
import { readableOn } from "@/lib/site-engine/contrast";
import type { PublicEvent } from "@/modules/ticketing/schemas";
import type { SiteBlock, SiteDocument, SiteSection, SiteTheme } from "@/lib/site-engine/site-schemas";
import CopySnippet from "./CopySnippet";
import Countdown from "./Countdown";
import SiteIcon, { NetworkIcon } from "./SiteIcon";
import RichText from "./RichText";
import { fontClasses } from "./fonts";
import { backdropLayers, colorVar, srcSetOf, themeStyle, type AssetUrl } from "./theme";

/**
 * Rendu du moteur de pages (sites d'événement, spec 084 ; portail d'accueil, spec 094), partagé par
 * la page publique et l'aperçu de l'éditeur :
 * mêmes composants, donc aucun écart entre l'aperçu et la publication. Aucun HTML stocké ni
 * `dangerouslySetInnerHTML` : chaque bloc est un composant React ; le style vient de variables CSS
 * calculées du thème et d'énumérations traduites dans `theme.ts`.
 */

export interface SiteRenderProps {
  readonly document: SiteDocument;
  /** Sites d'événement seulement. `null` : événement clôturé, ou données indisponibles. */
  readonly event?: PublicEvent | null;
  readonly title: string;
  /** Absents hors d'un site d'événement : ni inscription ni « Retrouver ma réservation ». */
  readonly churchSlug?: string;
  readonly eventSlug?: string;
  readonly ended?: boolean;
  /** Adresses des démarches disponibles (portail) ; une démarche absente est masquée. */
  readonly journeys?: JourneyLinks;
  /** Page affichée ; la première (accueil) par défaut. */
  readonly pageSlug?: string;
  /** Adresse d'une image ; `width` : variante demandée (640, 1280 ou 2400). */
  readonly assetUrl: AssetUrl;
  readonly pageHref: (slug: string) => string;
  /** Aperçu de l'éditeur : navigation sans changer d'adresse. */
  readonly onNavigate?: (slug: string) => void;
  readonly fullHeight?: boolean;
  /** Adresses des écrans de Koinonia (guide) ; un lien sans adresse n'est pas affiché. */
  readonly screenHref?: (screen: ScreenTarget) => string;
  /** `false` : sans en-tête ni pied (le guide a sa propre navigation). */
  readonly chrome?: boolean;
}

type Ctx = Pick<SiteRenderProps, "event" | "title" | "churchSlug" | "eventSlug" | "assetUrl" | "pageHref" | "journeys" | "screenHref"> & { readonly colors: SiteTheme["colors"]; readonly preview: boolean };

/** Image du site avec ses variantes (`srcset`) ; les anciennes images sans variantes retombent sur l'original côté serveur. */
function SiteImage({ id, alt, assetUrl, sizes = "(min-width: 48rem) 48rem, 100vw", eager = false, className }: { readonly id: string; readonly alt: string; readonly assetUrl: AssetUrl; readonly sizes?: string; readonly eager?: boolean; readonly className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- image du site servie par l'API, variantes en srcset
  return <img src={assetUrl(id, 1280)} srcSet={srcSetOf(assetUrl, id)} sizes={sizes} alt={alt} loading={eager ? undefined : "lazy"} decoding="async" className={className} />;
}

function Backdrop({ background, assetUrl }: { readonly background: SiteSection["background"]; readonly assetUrl: AssetUrl }) {
  return (
    <>
      {backdropLayers(background, assetUrl).map((layer) =>
        layer.imageId ? (
          <SiteImage key={layer.key} id={layer.imageId} alt="" assetUrl={assetUrl} sizes="100vw" className="pointer-events-none absolute inset-0 size-full object-cover object-center" />
        ) : (
          <div key={layer.key} aria-hidden="true" className={`pointer-events-none absolute inset-0 ${layer.className ?? ""}`} style={layer.style} />
        )
      )}
    </>
  );
}

/** Classes Tailwind littérales (détectées à la compilation), une par partie gardée visible. */
const HEADER_OBJECT_POSITION = { top: "object-top", center: "object-center", bottom: "object-bottom" } as const;

/**
 * Image d'en-tête, pleine largeur et proportions conservées. Bandeau (défaut) : hauteur plafonnée à
 * 20 rem, recadrée sur grand écran en gardant la partie choisie (centre par défaut). Image entière :
 * jamais recadrée, sa hauteur suit la largeur de l'écran.
 */
export function headerImageClass(theme: Pick<SiteTheme, "headerFit" | "headerPosition">): string {
  if (theme.headerFit === "full") return "block h-auto w-full";
  return `max-h-80 w-full object-cover ${HEADER_OBJECT_POSITION[theme.headerPosition ?? "center"]}`;
}

const bookingHref = (ctx: Ctx) => `/inscription/${ctx.churchSlug}/${ctx.eventSlug}`;
const buttonClass = "inline-block rounded-full px-6 py-3 font-semibold no-underline";
const FILLED: CSSProperties = { backgroundColor: colorVar("primary"), color: "var(--site-on-primary)", fontFamily: "var(--site-font-heading)" };
// Contour et discret : texte et trait en couleur principale, dont la lisibilité sur le fond est contrôlée (contrast.ts).
const OUTLINE: CSSProperties = { border: `2px solid ${colorVar("primary")}`, color: colorVar("primary"), fontFamily: "var(--site-font-heading)" };
const SUBTLE: CSSProperties = { color: colorVar("primary"), fontFamily: "var(--site-font-heading)" };
const BUTTON_LOOK = {
  filled: { className: buttonClass, style: FILLED },
  outline: { className: buttonClass, style: OUTLINE },
  subtle: { className: "inline-block px-2 py-2 font-semibold underline underline-offset-4", style: SUBTLE },
} as const;

/**
 * Attributs du lien d'une destination (bouton, carte, ligne, tuile) ; la cible est revérifiée ici,
 * comme à l'écriture. `null` : cible invalide, ou inscription fermée.
 */
function linkProps(ctx: Ctx, target: ButtonTarget): { href: string; target?: string; rel?: string } | null {
  const parsed = buttonTargetSchema.safeParse(target);
  if (!parsed.success) return null;
  const t = parsed.data;
  if ("journey" in t) {
    const href = journeyHref(ctx.journeys, t);
    if (!href) return null;
    // Aperçu : nouvel onglet, pour ne pas quitter l'éditeur et son brouillon.
    return ctx.preview || href.startsWith("https://") ? { href, target: "_blank", rel: "noopener noreferrer" } : { href };
  }
  if ("booking" in t) return ctx.event && !ctx.event.open ? null : { href: bookingHref(ctx) };
  if ("screen" in t) {
    const href = ctx.screenHref?.(t.screen);
    if (!href) return null;
    return ctx.preview ? { href, target: "_blank", rel: "noopener noreferrer" } : { href };
  }
  if ("url" in t) return { href: t.url, target: "_blank", rel: "noopener noreferrer" };
  return { href: "page" in t ? ctx.pageHref(t.page) : "mailto" in t ? `mailto:${t.mailto}` : "tel" in t ? `tel:${t.tel.replace(/[ .-]/g, "")}` : `#${t.anchor}` };
}

/** Motif à afficher quand la destination est l'inscription et qu'elle est fermée. */
function closedNote(ctx: Ctx, target: ButtonTarget | undefined): string | null {
  return target && "booking" in target && ctx.event && !ctx.event.open ? (ctx.event.closedReason ?? "Inscriptions fermées") : null;
}

/** Bouton vers n'importe quelle destination permise. */
function LinkButton({ ctx, label, target, style = "filled" }: { readonly ctx: Ctx; readonly label: string; readonly target: ButtonTarget; readonly style?: SiteButton["style"] }) {
  const link = linkProps(ctx, target);
  const closed = closedNote(ctx, target);
  if (!link) return closed ? <p className="font-semibold">{closed}</p> : null;
  const look =
    style === "accent"
      ? { className: buttonClass, style: { backgroundColor: colorVar("accent"), color: readableOn(ctx.colors.accent), fontFamily: "var(--site-font-heading)" } }
      : BUTTON_LOOK[style ?? "filled"];
  return <a {...link} className={look.className} style={look.style}>{label}</a>;
}

/** Lien étiré sur toute la carte, la ligne ou la tuile (`relative`) : un seul lien, nommé par son titre. */
function Stretched({ link, children }: { readonly link: ReturnType<typeof linkProps>; readonly children: ReactNode }) {
  return link ? <a {...link} className="no-underline after:absolute after:inset-0">{children}</a> : <>{children}</>;
}
// Contour au clavier sur tout l'élément cliquable, dans sa couleur de texte.
const FOCUS_RING = "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-current";

function BookingButton({ ctx, label }: { readonly ctx: Ctx; readonly label?: string }) {
  return <LinkButton ctx={ctx} label={label || "Je m'inscris"} target={{ booking: true }} />;
}

/**
 * Accès aux inscriptions dans l'en-tête d'un site d'événement : même adresse que les boutons
 * « inscription » des blocs (`/inscription/…`), jamais un autre parcours. Hors du menu, donc visible
 * sur téléphone comme sur ordinateur, même quand la page Billetterie n'est pas au menu.
 * Inscriptions ouvertes : bouton plein en couleur d'accent, libellé du thème (« S'inscrire » par
 * défaut). Fermées : la même page ne sert plus qu'à retrouver une réservation, d'où un bouton
 * contour « Ma réservation » (style « Contour » des blocs), distinct d'une inscription.
 */
function HeaderBooking({ ctx, label }: { readonly ctx: Ctx; readonly label?: string }) {
  const open = !ctx.event || ctx.event.open;
  const base = "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold no-underline";
  if (!open) {
    return (
      <a href={bookingHref(ctx)} data-site-booking="closed" className={base} style={{ ...OUTLINE, borderWidth: "2px" }}>
        <Ticket className="size-4" aria-hidden="true" />
        Ma réservation
      </a>
    );
  }
  return (
    <a
      href={bookingHref(ctx)}
      data-site-booking="open"
      className={`${base} shadow-sm`}
      style={{ backgroundColor: colorVar("accent"), color: readableOn(ctx.colors.accent), fontFamily: "var(--site-font-heading)" }}
    >
      <Ticket className="size-4" aria-hidden="true" />
      {label || DEFAULT_BOOKING_LABEL}
    </a>
  );
}

function Heading({ children, as: Tag = "h2" }: { readonly children: ReactNode; readonly as?: "h1" | "h2" | "h3" }) {
  return <Tag className="text-2xl font-bold" style={{ fontFamily: "var(--site-font-heading)" }}>{children}</Tag>;
}

function Items({ items }: { readonly items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-6">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

// Classes littérales (Tailwind ne génère pas de classe composée) ; 2 colonnes par défaut.
const CARD_COLUMNS: Record<number, string> = { 2: "@min-[40rem]:grid-cols-2", 3: "@min-[40rem]:grid-cols-3", 4: "@min-[40rem]:grid-cols-2 @min-[56rem]:grid-cols-4" };

/** Titre du bandeau, avec la portion mise en évidence (couleur d'accent et soulignement). */
function HeroTitle({ title, highlight }: { readonly title: string; readonly highlight?: string }) {
  const at = highlight ? title.indexOf(highlight) : -1;
  if (!highlight || at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <span className="underline decoration-4 underline-offset-8" style={{ color: colorVar("accent") }}>{highlight}</span>
      {title.slice(at + highlight.length)}
    </>
  );
}

type CardsBlock = Extract<SiteBlock, { kind: "cards" }>;

function Card({ card, block, ctx }: { readonly card: CardsBlock["cards"][number]; readonly block: CardsBlock; readonly ctx: Ctx }) {
  const variant = block.variant ?? "outline";
  const link = card.link ? linkProps(ctx, card.link) : null;
  const veil = block.veil ?? COVER_VEIL_DEFAULT;
  const look = {
    outline: { className: "space-y-2 rounded-lg border border-current p-4", style: undefined, ring: "has-[a:focus-visible]:outline-offset-2" },
    elevated: { className: "space-y-2 rounded-xl p-4 shadow-lg", style: { backgroundColor: colorVar("background"), color: colorVar("text") }, ring: "has-[a:focus-visible]:outline-offset-2" },
    cover: { className: "relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-xl p-5 shadow-lg", style: { backgroundColor: colorVar(veil), color: readableOn(ctx.colors[veil]) }, ring: "has-[a:focus-visible]:-outline-offset-4" },
  }[variant];
  const positioned = link && variant !== "cover" ? "relative " : "";
  const image = card.image;
  const closed = closedNote(ctx, card.link);
  const content = (
    <>
      <div className="flex items-center gap-2">
        {card.icon && <SiteIcon name={card.icon} className="size-6 shrink-0" />}
        <Heading as="h3">
          <Stretched link={link}>{card.title}</Stretched>
        </Heading>
        {link && <ArrowRight className="ml-auto size-5 shrink-0" aria-hidden="true" />}
      </div>
      {card.text && <p>{card.text}</p>}
      {closed && <p className="text-sm font-semibold">{closed}</p>}
      {/* Contour et relief gardent leur liste, même vide ; l'image pleine n'en a pas besoin. */}
      {(variant !== "cover" || card.items.length > 0) && <Items items={card.items} />}
    </>
  );
  return (
    <div className={`${positioned}${look.className}${link ? ` ${FOCUS_RING} ${look.ring}` : ""}`} style={look.style}>
      {variant === "cover" ? (
        <>
          {image && (
            <>
              <SiteImage id={image.assetId} alt={image.alt} assetUrl={ctx.assetUrl} sizes="(min-width: 48rem) 36rem, 100vw" className="absolute inset-0 -z-10 size-full object-cover object-center" />
              <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ backgroundColor: colorVar(veil), opacity: COVER_VEIL_OPACITY }} />
            </>
          )}
          {/* `space-y` reste hors des calques de l'image : sa marge raccourcirait le voile. */}
          <div className="space-y-2">{content}</div>
        </>
      ) : (
        <>
          {image && <SiteImage id={image.assetId} alt={image.alt} assetUrl={ctx.assetUrl} sizes="(min-width: 48rem) 24rem, 100vw" className="w-full rounded" />}
          {content}
        </>
      )}
    </div>
  );
}

function Block({ block, ctx }: { readonly block: SiteBlock; readonly ctx: Ctx }) {
  switch (block.kind) {
    case "checklist":
      return (
        <div className="space-y-2">
          {block.title && <Heading>{block.title}</Heading>}
          {/* Cases libres : rien n'est enregistré. */}
          <ul className="space-y-1">
            {block.items.map((item, i) => (
              <li key={i}>
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="size-5 shrink-0" style={{ accentColor: colorVar("primary"), colorScheme: "light" }} />
                  <span>{item}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      );
    case "verse":
      return (
        <figure className="border-l-4 pl-4" style={{ borderColor: colorVar("accent") }}>
          <blockquote className="whitespace-pre-line text-lg italic">{block.text}</blockquote>
          <figcaption className="mt-1 text-sm font-semibold">{block.reference}</figcaption>
        </figure>
      );
    case "snippet":
      return <CopySnippet title={block.title} text={block.text} />;
    case "document":
      return (
        <a href={ctx.assetUrl(block.assetId)} download className="flex items-center gap-3 rounded-lg border border-current p-4 no-underline">
          <FileText className="size-6 shrink-0" aria-hidden="true" />
          <span>
            <span className="block font-semibold">{block.title}</span>
            {block.description && <span className="block text-sm">{block.description}</span>}
            <span className="block text-sm">Télécharger le PDF</span>
          </span>
        </a>
      );
    case "hero": {
      const left = block.align === "left";
      const content = (
        <>
          <h1 className="text-4xl font-bold @min-[40rem]:text-5xl" style={{ fontFamily: "var(--site-font-heading)" }}><HeroTitle title={block.title} highlight={block.highlight} /></h1>
          {block.tagline && <p className="text-lg">{block.tagline}</p>}
          {block.showDateLocation && ctx.event && <p className="font-semibold">{dateAndPlace(ctx.event.startsAt, ctx.event.location)}</p>}
          {block.showCountdown && ctx.event && <Countdown target={ctx.event.startsAt} align={block.align} />}
          <div className={block.secondButton ? `flex flex-wrap items-center gap-3 pt-2${left ? "" : " justify-center"}` : "pt-2"}>
            {block.button ? <LinkButton ctx={ctx} label={block.button.label} target={block.button.target} style={block.button.style} /> : ctx.eventSlug && <BookingButton ctx={ctx} label={block.buttonLabel} />}
            {block.secondButton && <LinkButton ctx={ctx} label={block.secondButton.label} target={block.secondButton.target} style={block.secondButton.style} />}
          </div>
        </>
      );
      return (
        // `space-y` reste hors des calques de fond : sa marge raccourcirait le voile.
        <div className={`relative isolate ${block.background ? "" : "space-y-4 "}overflow-hidden rounded-lg ${left ? "px-6 py-16 text-left" : "px-4 py-10 text-center"}`}>
          {block.background && <Backdrop background={block.background} assetUrl={ctx.assetUrl} />}
          {/* Avec un fond, le contenu est positionné : sinon les calques du fond se peindraient par-dessus le texte. */}
          {block.background ? <div className="relative space-y-4">{content}</div> : content}
        </div>
      );
    }
    case "richText":
      return <RichText nodes={block.content} pageHref={ctx.pageHref} />;
    case "image":
      return <figure><SiteImage id={block.image.assetId} alt={block.image.alt} assetUrl={ctx.assetUrl} className="w-full rounded-lg" />{block.image.caption && <figcaption className="mt-1 text-sm">{block.image.caption}</figcaption>}</figure>;
    case "gallery":
      return (
        <div className="space-y-3">
          {block.title && <Heading>{block.title}</Heading>}
          {block.layout === "round" ? (
            <ul className="flex flex-wrap justify-center gap-4">
              {block.images.map((image, i) => (
                <li key={i}>
                  <SiteImage id={image.assetId} alt={image.alt} assetUrl={ctx.assetUrl} sizes="10rem" className="size-24 rounded-full object-cover object-center @min-[40rem]:size-36" />
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid grid-cols-2 gap-2 @min-[40rem]:grid-cols-3">
              {block.images.map((image, i) => (
                <SiteImage key={i} id={image.assetId} alt={image.alt} assetUrl={ctx.assetUrl} sizes="(min-width: 48rem) 16rem, 50vw" className="aspect-square w-full rounded-lg object-cover object-center" />
              ))}
            </div>
          )}
        </div>
      );
    case "palette":
      return (
        <div className="space-y-3">
          {block.title && <Heading>{block.title}</Heading>}
          <ul className="flex flex-wrap gap-4">
            {block.swatches.map((swatch, i) => (
              <li key={i} className="text-center text-sm">
                <span className="mx-auto mb-1 block size-14 rounded-full border border-current" style={{ backgroundColor: swatch.color }} />
                {swatch.label}
              </li>
            ))}
          </ul>
        </div>
      );
    case "cards": {
      const grid = (
        <div className={`grid gap-4 ${CARD_COLUMNS[block.columns ?? 2]}`}>
          {block.cards.map((card, i) => (
            <Card key={i} card={card} block={block} ctx={ctx} />
          ))}
        </div>
      );
      return block.title ? (
        <div className="space-y-3">
          <Heading>{block.title}</Heading>
          {grid}
        </div>
      ) : (
        grid
      );
    }
    case "doDont":
      return (
        <div className="grid gap-4 @min-[40rem]:grid-cols-2">
          <div className="space-y-2"><div className="flex items-center gap-2"><SiteIcon name="check" /><Heading as="h3">{block.doTitle}</Heading></div><Items items={block.doItems} /></div>
          <div className="space-y-2"><div className="flex items-center gap-2"><SiteIcon name="x" /><Heading as="h3">{block.dontTitle}</Heading></div><Items items={block.dontItems} /></div>
        </div>
      );
    case "icons":
      return (
        <div className="space-y-3">
          {block.title && <Heading>{block.title}</Heading>}
          <ul className="grid gap-3 @min-[40rem]:grid-cols-2">
            {block.items.map((item, i) => (
              <li key={i} className="flex items-center gap-3">
                <SiteIcon name={item.icon} className="size-6 shrink-0" />
                {item.description ? <span>{item.label}<span className="block text-sm opacity-80">{item.description}</span></span> : item.label}
              </li>
            ))}
          </ul>
        </div>
      );
    case "faq":
      return (
        <div className="space-y-2">
          {block.title && <Heading>{block.title}</Heading>}
          {block.items.map((item, i) => (
            <details key={i} className="rounded-lg border border-current p-3">
              <summary className="cursor-pointer font-semibold">{item.question}</summary>
              <p className="mt-2 whitespace-pre-line">{item.answer}</p>
            </details>
          ))}
        </div>
      );
    case "button":
      return (
        <div className="text-center">
          <LinkButton ctx={ctx} label={block.label} target={block.target} style={block.style} />
        </div>
      );
    case "banner": {
      const horizontal = block.layout === "horizontal";
      const text = (
        <>
          <Heading>{block.title}</Heading>
          {block.tagline && <p>{block.tagline}</p>}
          {block.secondary && <p className="text-sm opacity-90">{block.secondary}</p>}
        </>
      );
      const button = block.button && <LinkButton ctx={ctx} label={block.button.label} target={block.button.target} style={block.button.style} />;
      return (
        <div className={`relative isolate overflow-hidden rounded-lg px-6 ${horizontal ? "py-6" : "py-10 text-center"}`} style={block.textColor && { color: colorVar(block.textColor) }}>
          <Backdrop background={block.background} assetUrl={ctx.assetUrl} />
          {horizontal ? (
            <div className="relative flex flex-col items-center gap-4 text-center @min-[40rem]:flex-row @min-[40rem]:text-left">
              {block.icon && <SiteIcon name={block.icon} className="size-10 shrink-0" />}
              <div className="min-w-0 space-y-1 @min-[40rem]:flex-1">{text}</div>
              {button && <div className="shrink-0">{button}</div>}
            </div>
          ) : (
            <div className="relative space-y-2">
              {block.icon && <SiteIcon name={block.icon} className="mx-auto size-10" />}
              {text}
              {button && <div className="pt-2">{button}</div>}
            </div>
          )}
        </div>
      );
    }
    case "heading":
      return (
        <div className="space-y-1 break-words text-center">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-current opacity-40" />
            <div className="min-w-0"><Heading>{block.title}</Heading></div>
            <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-current opacity-40" />
          </div>
          {block.subtitle && <p>{block.subtitle}</p>}
        </div>
      );
    case "schedule":
      return (
        <div className="space-y-3">
          {block.title && <Heading>{block.title}</Heading>}
          <ul className="divide-y divide-current/20 rounded-lg border border-current">
            {block.rows.map((row, i) => {
              const link = row.link ? linkProps(ctx, row.link) : null;
              return (
                <li key={i} className={`relative flex items-center gap-3 p-3${link ? ` ${FOCUS_RING} has-[a:focus-visible]:-outline-offset-2` : ""}`}>
                  {row.icon && <SiteIcon name={row.icon} className="size-6 shrink-0" />}
                  <div className="min-w-0 flex-1 break-words">
                    <p className="text-xs font-semibold uppercase tracking-wide">{row.day}</p>
                    <h3 className="font-bold" style={{ fontFamily: "var(--site-font-heading)" }}><Stretched link={link}>{row.title}</Stretched></h3>
                    {row.description && <p className="text-sm">{row.description}</p>}
                    {closedNote(ctx, row.link) && <p className="text-sm font-semibold">{closedNote(ctx, row.link)}</p>}
                  </div>
                  <p className="max-w-[40%] shrink-0 break-words rounded-full px-3 py-1 text-center text-sm font-semibold" style={FILLED}>{row.time}</p>
                  {link && <ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
        </div>
      );
    case "links":
      return (
        <div className="space-y-3">
          {block.title && <Heading>{block.title}</Heading>}
          <ul className="grid grid-cols-2 gap-3 @min-[40rem]:grid-cols-3">
            {block.items.map((item, i) => {
              const link = linkProps(ctx, item.target);
              return (
                <li key={i} className={`relative flex min-w-0 flex-col items-center gap-1 break-words rounded-lg border border-current p-3 text-center${link ? ` ${FOCUS_RING} has-[a:focus-visible]:outline-offset-2` : ""}`}>
                  {item.network ? <NetworkIcon name={item.network} className="size-7" /> : item.icon && <SiteIcon name={item.icon} className="size-7" />}
                  <p className="max-w-full font-semibold"><Stretched link={link}>{item.label}</Stretched></p>
                  {item.description && <p className="max-w-full text-sm">{item.description}</p>}
                  {closedNote(ctx, item.target) && <p className="max-w-full text-sm font-semibold">{closedNote(ctx, item.target)}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      );
    case "channel": {
      // L'adresse est revérifiée ici, comme à l'écriture.
      if (!block.url || !CHANNEL_URL.test(block.url)) return null;
      return (
        <div className="space-y-3 rounded-xl border-2 border-current p-6 text-center">
          <NetworkIcon name="whatsapp" className="mx-auto size-10" />
          <Heading>{block.title}</Heading>
          {block.text && <p>{block.text}</p>}
          <div className="pt-1">
            <LinkButton ctx={ctx} label={block.label} target={{ url: block.url }} />
          </div>
        </div>
      );
    }
    case "separator":
      return block.style === "line" ? (
        <hr className="border-current opacity-40" />
      ) : (
        <p aria-hidden="true" className="text-center text-xl opacity-70">{block.style === "goldDiamond" ? "◆" : "〰〰〰"}</p>
      );
  }
}

function Placed({ block, ctx }: { readonly block: SiteBlock; readonly ctx: Ctx }) {
  return block.anchor ? (
    <div id={block.anchor} className="scroll-mt-4">
      <Block block={block} ctx={ctx} />
    </div>
  ) : (
    <Block block={block} ctx={ctx} />
  );
}

/**
 * Deux colonnes : les blocs qui se suivent avec une `column` forment une rangée (gauche, droite),
 * empilée sur petit écran ; un bloc sans `column` prend toute la largeur et sépare les rangées.
 */
function columnRuns(blocks: SiteBlock[]): (SiteBlock | SiteBlock[])[] {
  const out: (SiteBlock | SiteBlock[])[] = [];
  for (const block of blocks) {
    const last = out[out.length - 1];
    if (!block.column) out.push(block);
    else if (Array.isArray(last)) last.push(block);
    else out.push([block]);
  }
  return out;
}

function Section({ section, ctx, animate }: { readonly section: SiteSection; readonly ctx: Ctx; readonly animate?: boolean }) {
  const runs = section.columns === 2 ? columnRuns(section.blocks) : section.blocks;
  return (
    <section id={section.anchor} className={`relative isolate px-4 py-8${section.anchor ? " scroll-mt-4" : ""}${animate ? " k-site-appear" : ""}`} style={{ color: colorVar(section.textColor) }}>
      <Backdrop background={section.background} assetUrl={ctx.assetUrl} />
      <div className={`relative mx-auto ${section.width === "wide" ? "max-w-6xl" : "max-w-3xl"} space-y-6`}>
        {runs.map((run, i) =>
          Array.isArray(run) ? (
            <div key={i} className="grid items-start gap-6 @min-[48rem]:grid-cols-2">
              {(["left", "right"] as const).map((side) => (
                // `@container` : les grilles internes suivent la largeur de la colonne, pas celle du site.
                <div key={side} className="@container min-w-0 space-y-6">
                  {run.filter((b) => b.column === side).map((block, j) => <Placed key={j} block={block} ctx={ctx} />)}
                </div>
              ))}
            </div>
          ) : (
            <Placed key={i} block={run} ctx={ctx} />
          )
        )}
      </div>
    </section>
  );
}

function Plain({ children }: { readonly children: ReactNode }) {
  return <section className="mx-auto max-w-3xl space-y-6 px-4 py-8">{children}</section>;
}

function TicketsPage({ ctx }: { readonly ctx: Ctx }) {
  const event = ctx.event;
  if (!event) return null;
  return (
    <Plain>
      <Heading>Billetterie</Heading>
      <ul className="divide-y divide-current/20 rounded-lg border border-current">
        {event.tariffs.map((t) => (
          <li key={t.ageGroup} className="flex justify-between gap-4 p-3"><span>{AGE_GROUP_LABEL[t.ageGroup]}</span><strong>{t.price > 0 ? formatEuros(t.price) : "Gratuit"}</strong></li>
        ))}
        {event.options.map((o) => (
          <li key={o.id} className="flex justify-between gap-4 p-3"><span>{o.label}</span><strong>{o.price > 0 ? formatEuros(o.price) : "Inclus"}</strong></li>
        ))}
      </ul>
      <p>{event.seatsRemaining > 0 ? `${event.seatsRemaining} place${event.seatsRemaining > 1 ? "s" : ""} restante${event.seatsRemaining > 1 ? "s" : ""}` : "Complet"}</p>
      <BookingButton ctx={ctx} />
    </Plain>
  );
}

/** Pages automatiques : uniquement `PublicEvent` (données publiques), jamais d'inscrit, d'email ni de téléphone. */
function MenusPage({ ctx }: { readonly ctx: Ctx }) {
  const options = ctx.event?.options ?? [];
  return (
    <Plain>
      <Heading>Menus</Heading>
      {options.length === 0 && <p>Le menu sera communiqué prochainement.</p>}
      {options.map((o) => (
        <div key={o.id} className="space-y-2">
          <Heading as="h3">{o.label}{o.price > 0 ? ` · ${formatEuros(o.price)}` : ""}</Heading>
          {o.description && <p className="whitespace-pre-line">{o.description}</p>}
          {o.variants.length > 0 && (
            <ul className="space-y-2">
              {o.variants.map((v) => (
                <li key={v.id} className="rounded-lg border border-current p-3">
                  <p className="font-semibold">{v.label}{v.remaining === 0 && " · épuisé"}</p>
                  {v.description && <p>{v.description}</p>}
                  {v.allergens && <p className="text-sm">Allergènes : {v.allergens}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </Plain>
  );
}

function PracticalPage({ ctx }: { readonly ctx: Ctx }) {
  const event = ctx.event;
  if (!event) return null;
  const refundable = event.options.filter((o) => o.refundable);
  return (
    <Plain>
      <Heading>Infos pratiques</Heading>
      <dl className="space-y-3">
        <div><dt className="font-semibold">Quand</dt><dd>{formatDateTime(event.startsAt)} → {formatDateTime(event.endsAt)}</dd></div>
        {event.location && <div><dt className="font-semibold">Où</dt><dd>{event.location}</dd></div>}
        {event.registrationDeadline && <div><dt className="font-semibold">Inscriptions jusqu&apos;au</dt><dd>{formatDateTime(event.registrationDeadline)}</dd></div>}
        <div><dt className="font-semibold">Mineurs</dt><dd>{event.allowUnaccompaniedMinors ? "Les mineurs non accompagnés sont acceptés." : "Les mineurs doivent être accompagnés d'un adulte inscrit."}</dd></div>
        {event.methods.length > 0 && <div><dt className="font-semibold">Paiement</dt><dd>{event.methods.map((m) => PAYMENT_METHOD_LABEL[m]).join(", ")}</dd></div>}
        {event.optionPaymentDeadline && <div><dt className="font-semibold">Options à régler avant le</dt><dd>{formatDateTime(event.optionPaymentDeadline)}</dd></div>}
        <div>
          <dt className="font-semibold">Annulation</dt>
          <dd>{refundable.length > 0 ? `Remboursable : ${refundable.map((o) => o.label + (o.refundDeadline ? ` (jusqu'au ${formatDateTime(o.refundDeadline)})` : "")).join(", ")}.` : "Voir les conditions au moment de l'inscription."}</dd>
        </div>
      </dl>
      {event.description && <p className="whitespace-pre-line">{event.description}</p>}
    </Plain>
  );
}

export default function SiteRenderer(props: SiteRenderProps) {
  const { ended, pageSlug, onNavigate } = props;
  const doc = visibleDocument(props.document, props.journeys);
  const ctx: Ctx = { ...props, colors: doc.theme.colors, preview: !!onNavigate };
  const page = doc.pages.find((p) => p.slug === (pageSlug ?? doc.pages[0].slug)) ?? doc.pages[0];
  const { theme } = doc;
  const menu = doc.pages.filter((p) => p.inMenu);
  // Sans habillage ou en aperçu, la page s'insère dans l'application, qui porte déjà son `main`.
  const Main = props.chrome === false || onNavigate ? "div" : "main";

  return (
    <div
      className={`@container relative isolate flex flex-col ${fontClasses(theme.fonts.heading, theme.fonts.body)} ${props.fullHeight ? "min-h-screen" : ""}`}
      style={themeStyle(theme)}
    >
      <Backdrop background={theme.background} assetUrl={props.assetUrl} />
      {props.chrome !== false && <header className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <a href={props.pageHref(doc.pages[0].slug)} onClick={onNavigate && ((e) => { e.preventDefault(); onNavigate(doc.pages[0].slug); })} className="flex min-w-0 flex-1 basis-40 items-center gap-2 font-bold no-underline" style={{ fontFamily: "var(--site-font-heading)" }}>
          {theme.logoAssetId && <SiteImage id={theme.logoAssetId} alt="" assetUrl={props.assetUrl} sizes="9rem" eager className="h-9 w-auto" />}
          {props.title}
        </a>
        {/* Sur petit écran, le bouton d'inscription reste sur la ligne du titre et le menu passe dessous. */}
        {!ended && props.eventSlug && (
          <div className="@min-[40rem]:order-last">
            <HeaderBooking ctx={ctx} label={theme.bookingLabel} />
          </div>
        )}
        {!ended && (menu.length > 1 || (props.eventSlug && menu.length > 0)) && (
          <nav aria-label="Pages du site" className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 @min-[40rem]:ml-auto @min-[40rem]:w-auto">
            {menu.map((p) => (
              <a key={p.slug} href={props.pageHref(p.slug)} aria-current={p.slug === page.slug ? "page" : undefined} onClick={onNavigate && ((e) => { e.preventDefault(); onNavigate(p.slug); })} className="no-underline">
                {p.title}
              </a>
            ))}
          </nav>
        )}
      </header>}
      <Main className="relative flex-1">
        {ended ? (
          <Plain>
            <div className="py-10 text-center">
              <Heading as="h1">Événement terminé</Heading>
              <p className="mt-2">« {props.title} » est terminé. Merci à toutes et à tous pour votre participation.</p>
            </div>
          </Plain>
        ) : (
          <>
            {theme.headerAssetId && page === doc.pages[0] && (
              <SiteImage id={theme.headerAssetId} alt="" assetUrl={props.assetUrl} sizes="100vw" eager className={headerImageClass(theme)} />
            )}
            {page.kind === "content" && page.sections.map((section, i) => <Section key={i} section={section} ctx={ctx} animate={theme.animations} />)}
            {page.kind === "tickets" && <TicketsPage ctx={ctx} />}
            {page.kind === "menus" && <MenusPage ctx={ctx} />}
            {page.kind === "practical" && <PracticalPage ctx={ctx} />}
          </>
        )}
      </Main>
      {props.chrome !== false && <footer className="relative px-4 py-4 text-center text-xs opacity-70">Propulsé par Koinonia</footer>}
    </div>
  );
}
