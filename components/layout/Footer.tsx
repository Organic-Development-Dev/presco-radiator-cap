import Image from "next/image";
import Link from "next/link";
import { CookieSettingsLink } from "@/components/consent/CookieConsent";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import { isExternalHref, resolveHref } from "@/lib/links";
import { getLocalePages } from "@/lib/localePages";
import { localeInfo } from "@/lib/locales";
import { getSiteSettings } from "@/lib/settings";
import { SITE_NAME } from "@/lib/site";
import { addressLines, telHref } from "@/lib/text";
import { SocialIcon } from "./icons";

const SOCIAL_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  x: "X (Twitter)",
  youtube: "YouTube",
};

const headingClass = "mb-4 text-base font-semibold uppercase text-white md:text-sm";
const linkClass = "block py-2 hover:underline max-md:border-b max-md:border-white/10 max-md:py-3 max-md:text-sm";

function Subscribe({ heading, text }: { heading?: string | null; text?: string | null }) {
  return (
    <section
      aria-labelledby="subscribe-heading"
      className="bg-primary bg-cover bg-center bg-no-repeat px-4 py-10"
      style={{ backgroundImage: "url(/img/suscribe-bg.png)" }}
    >
      <div className="mx-auto max-w-xl text-center text-white">
        <h2 id="subscribe-heading" className="text-2xl font-bold uppercase">
          {heading || "Subscribe"}
        </h2>
        {text && <p className="pb-4 font-light">{text}</p>}
        <NewsletterForm className="mx-auto max-w-sm text-white" />
      </div>
    </section>
  );
}

export async function Footer() {
  const [settings, localePages] = await Promise.all([getSiteSettings(), getLocalePages()]);
  const languages = localePages.filter((p) => p.checked);
  const siteName = settings?.siteName || SITE_NAME;
  const address = [settings?.legalName, ...addressLines(settings?.address)].filter(Boolean);
  const socialLinks = settings?.socialLinks?.filter((link) => link.url && SOCIAL_LABELS[link.platform]) ?? [];
  const menus = (settings?.footerMenus ?? [])
    .map((menu) => ({
      ...menu,
      links: (menu.links ?? []).flatMap((link) => {
        const href = resolveHref(link);
        return href && link.label ? [{ key: link._key, label: link.label, href }] : [];
      }),
    }))
    .filter((menu) => menu.links.length);
  const copyright = settings?.copyright?.replace("{year}", String(new Date().getFullYear()));

  return (
    <>
      <Subscribe heading={settings?.newsletterHeading} text={settings?.newsletterText} />
      <footer className="text-white">
        <div className="bg-footer">
          <div className="container-site grid gap-8 py-10 md:grid-cols-3">
            <div>
              <Image
                src="/img/logo-bg-white.png"
                alt={siteName}
                width={240}
                height={71}
                className="h-auto w-48 lg:w-64"
              />
              {settings?.footerText && <p className="mt-4 text-xs font-light">{settings.footerText}</p>}
              {socialLinks.length > 0 && (
                <ul className="mt-4 flex gap-6">
                  {socialLinks.map((link) => (
                    <li key={link._key}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-9 items-center hover:opacity-80"
                      >
                        <SocialIcon platform={link.platform} className="h-6 w-6" />
                        <span className="sr-only">{SOCIAL_LABELS[link.platform]} (opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid gap-8 text-xs font-light sm:grid-cols-3 md:col-span-2">
              <div>
                <h2 className={headingClass}>Our Address</h2>
                <address className="not-italic">
                  {address.length > 0 && (
                    <p>
                      {address.map((line, i) => (
                        <span key={i} className="block">
                          {line}
                        </span>
                      ))}
                    </p>
                  )}
                  {settings?.phone && (
                    <p className="mt-4">
                      Ph:{" "}
                      <a href={telHref(settings.phone)} className="underline hover:no-underline">
                        {settings.phone}
                      </a>
                    </p>
                  )}
                  {settings?.fax && (
                    <p>
                      Fax: <span className="underline">{settings.fax}</span>
                    </p>
                  )}
                  {settings?.email && (
                    <p>
                      <a href={`mailto:${settings.email}`} className="underline hover:no-underline">
                        {settings.email}
                      </a>
                    </p>
                  )}
                </address>
              </div>

              {menus.map((menu) => (
                <nav key={menu._key} aria-labelledby={`footer-menu-${menu._key}`}>
                  <h2 id={`footer-menu-${menu._key}`} className={headingClass}>
                    {menu.title}
                  </h2>
                  <ul>
                    {menu.links.map((link) => (
                      <li key={link.key}>
                        {isExternalHref(link.href) ? (
                          <a href={link.href} className={linkClass} target="_blank" rel="noopener noreferrer">
                            {link.label}
                          </a>
                        ) : (
                          <Link href={link.href} className={linkClass}>
                            {link.label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>
        </div>
        {languages.length > 0 && (
          <nav aria-label="Languages" className="bg-footer">
            <ul className="container-site flex flex-wrap justify-center gap-x-5 gap-y-2 border-t border-white/10 py-4 text-xs font-light">
              <li>
                <Link href="/" lang="en" hrefLang="en" className="hover:underline">
                  English
                </Link>
              </li>
              {languages.map((p) => (
                <li key={p._id}>
                  <Link href={`/${p.language}/`} lang={p.language} hrefLang={p.language} className="hover:underline">
                    {localeInfo(p.language)?.name ?? p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {(copyright || process.env.NEXT_PUBLIC_GA_ID) && (
          <p className="bg-footer-dark p-4 text-center text-xs font-light">
            {copyright}
            {process.env.NEXT_PUBLIC_GA_ID && (
              <>
                {copyright && " · "}
                <CookieSettingsLink />
              </>
            )}
          </p>
        )}
      </footer>
    </>
  );
}
