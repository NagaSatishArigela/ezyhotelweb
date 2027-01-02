import Link from "next/link";
import { InstallAppButton } from "@/components/client/InstallAppButton";
import { CONTACT, PARTNER_LINKS, ROUTES } from "@/lib/site";

const footLink =
  "inline-flex min-h-target-min items-center font-medium text-ink underline decoration-transparent underline-offset-4 " +
  "hover:decoration-current focus-visible:decoration-current";

function Column({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p id={id} className="font-bold text-ink">
        {title}
      </p>
      <ul aria-labelledby={id}>{children}</ul>
    </div>
  );
}

/** Site footer, the same on every page (design-source Main.dc.html .foot). */
export function Footer() {
  return (
    <footer className="mt-24 bg-tint pb-[env(safe-area-inset-bottom)] max-[640px]:mt-16">
      <div className="mx-auto flex max-w-page flex-wrap justify-between gap-x-16 gap-y-7 px-8 py-11 max-[1199px]:gap-8 max-[640px]:px-5 max-[640px]:py-8">
        <div className="max-w-[300px] max-[1199px]:max-w-none max-[1199px]:flex-[1_1_100%]">
          <p className="font-bold text-ink">EzyHotels.com</p>
          <p className="text-muted">Pay Less, Stay More. Hotel rooms by the hour and by the day.</p>
          <InstallAppButton />
        </div>

        <nav
          aria-label="Footer"
          className="grid grid-cols-[repeat(4,auto)] gap-x-14 gap-y-6 max-[1199px]:flex-1 max-[1199px]:grid-cols-4 max-[1199px]:gap-6 max-[640px]:grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))]"
        >
          <Column id="foot-stay" title="Stay">
            <li><Link className={footLink} href={ROUTES.hotels}>Hotels</Link></li>
            <li><Link className={footLink} href={ROUTES.myBookings}>My bookings</Link></li>
            <li><Link className={footLink} href={ROUTES.cancellation}>Cancellation and refunds</Link></li>
          </Column>
          <Column id="foot-help" title="Help">
            <li><a className={footLink} href={CONTACT.phoneHref}>{CONTACT.phoneDisplay}</a></li>
            <li><a className={footLink} href={CONTACT.whatsappHref}>WhatsApp</a></li>
            <li><a className={footLink} href={CONTACT.emailHref}>Email support</a></li>
          </Column>
          <Column id="foot-owners" title="Hotel owners">
            <li>
              <a className={footLink} href={PARTNER_LINKS.listProperty} target="_blank" rel="noopener">
                List your property
              </a>
            </li>
            <li>
              <a className={footLink} href={PARTNER_LINKS.portalLogin} target="_blank" rel="noopener">
                Partner portal
              </a>
            </li>
            <li><Link className={footLink} href={ROUTES.partnerTerms}>Partner terms</Link></li>
          </Column>
          <Column id="foot-legal" title="Legal">
            <li><Link className={footLink} href={ROUTES.terms}>Terms of service</Link></li>
            <li><Link className={footLink} href={ROUTES.privacy}>Privacy policy</Link></li>
            <li><Link className={footLink} href={ROUTES.accessibility}>Accessibility</Link></li>
          </Column>
        </nav>
      </div>
    </footer>
  );
}
