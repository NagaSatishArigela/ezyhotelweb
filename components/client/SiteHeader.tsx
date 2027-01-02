"use client";

import type * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Building2, ChevronDown, Mail, Menu, MessageCircle, Phone, User, X } from "lucide-react";
import { useAuthState } from "@/modules/auth/hooks/useAuthState";
import { useHydrated } from "@/modules/auth/hooks/useHydrated";
import { useMenuDisclosure } from "@/components/client/useMenuDisclosure";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";
import {
  CITIES,
  CONTACT,
  PARTNER_LINKS,
  ROUTES,
  cityHref,
  currentSection,
  loginHref,
} from "@/lib/site";

/* Shared class names (design-source pph.css: .nv, .pop, .mi, .cty). */
const navItem =
  "inline-flex min-h-target-min items-center gap-1.5 whitespace-nowrap px-3.5 font-semibold text-ink " +
  "no-underline hover:underline hover:underline-offset-[5px] aria-[current=page]:shadow-[inset_0_-3px_0_var(--color-action)]";
const popover =
  "absolute top-[calc(100%+8px)] z-40 rounded-lg border border-line bg-paper p-2 shadow-3";
const menuItem =
  "flex min-h-target-min w-full items-center gap-3 rounded-md px-3 py-2 text-left font-semibold text-ink no-underline " +
  "hover:bg-tint [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-action";
const menuItemBig = "min-h-12 text-[1.0625rem]";
const cityGrid = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))]";
const itemNote = "block text-sm font-normal text-muted [overflow-wrap:anywhere]";

function Chevron() {
  return (
    <ChevronDown
      aria-hidden="true"
      strokeWidth={2.5}
      className="size-4 transition-transform group-aria-expanded:rotate-180"
    />
  );
}

/** Mark + wordmark: "Ezy" and ".com" brand, "Hotels" ink. */
function Brand() {
  return (
    <Link
      href={ROUTES.home}
      aria-label="EzyHotels.com home"
      className="font-display -mx-2 inline-flex min-h-target-min items-center gap-2.5 rounded-lg px-2 text-[1.375rem] leading-none font-bold tracking-[-0.03em] text-ink no-underline max-[640px]:gap-[7px] max-[640px]:text-xl max-[340px]:gap-[5px] max-[340px]:text-[1.0625rem]"
    >
      <Image
        src="/ezyhotels-mark.png"
        alt=""
        width={28}
        height={41}
        priority
        className="h-auto w-7 flex-none max-[640px]:w-6 max-[340px]:w-5"
      />
      <span className="whitespace-nowrap">
        <b className="font-bold text-brand forced-colors:text-[CanvasText]">Ezy</b>Hotels
        <small className="text-[0.62em] font-bold text-brand forced-colors:text-[CanvasText]">.com</small>
      </span>
    </Link>
  );
}

function HelpItems() {
  return (
    <>
      <li>
        <a className={menuItem} href={CONTACT.phoneHref}>
          <Phone aria-hidden="true" />
          <span>
            Call us<small className={itemNote}>{CONTACT.phoneDisplay}</small>
          </span>
        </a>
      </li>
      <li>
        <a className={menuItem} href={CONTACT.whatsappHref}>
          <MessageCircle aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
      </li>
      <li>
        <a className={menuItem} href={CONTACT.emailHref}>
          <Mail aria-hidden="true" />
          <span>
            Email<small className={itemNote}>{CONTACT.email}</small>
          </span>
        </a>
      </li>
    </>
  );
}

function CityItems({ onPick }: { onPick?: () => void }) {
  return (
    <>
      {CITIES.map((city) => (
        <li key={city}>
          <Link className={menuItem} href={cityHref(city)} onClick={onPick}>
            {city}
          </Link>
        </li>
      ))}
    </>
  );
}

/** A click-to-open menu: Cities, Help or Account. Remount it to close it. */
function Dropdown({
  id,
  label,
  buttonClass,
  panelClass,
  children,
}: {
  id: string;
  label: React.ReactNode;
  buttonClass: string;
  panelClass: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const { open, toggle, close, rootRef, buttonRef } = useMenuDisclosure();
  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={cn(buttonClass, "group cursor-pointer")}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {label}
        <Chevron />
      </button>
      <div id={id} hidden={!open} className={cn(popover, panelClass, "origin-top motion-safe:animate-ez-pop")}>
        {children(() => close())}
      </div>
    </div>
  );
}

type MenuProps = {
  section: ReturnType<typeof currentSection>;
  signedIn: boolean;
  login: string;
  onLogout: () => void;
};

function DesktopMenu({ section, signedIn, login, onLogout }: MenuProps) {
  return (
    <nav aria-label="Main" className="ml-7 hidden flex-1 items-center justify-between nav:flex">
      <div className="flex items-center gap-1">
        <Link href={ROUTES.hotels} className={navItem} aria-current={section === "hotels" ? "page" : undefined}>
          Hotels
        </Link>
        <Dropdown id="menu-cities" label="Cities" buttonClass={navItem} panelClass="left-0 w-[336px]">
          {(close) => (
            <ul className={cityGrid}>
              <CityItems onPick={close} />
            </ul>
          )}
        </Dropdown>
        <Link
          href={ROUTES.myBookings}
          className={navItem}
          aria-current={section === "my-bookings" ? "page" : undefined}
        >
          My bookings
        </Link>
        <Dropdown id="menu-help" label="Help" buttonClass={navItem} panelClass="left-0 w-[272px]">
          {() => (
            <ul>
              <HelpItems />
            </ul>
          )}
        </Dropdown>
      </div>

      <div className="flex items-center gap-1">
        <a className={navItem} href={PARTNER_LINKS.listProperty} target="_blank" rel="noopener">
          List your property
        </a>
        <div className="ml-2">
          {signedIn ? (
            <Dropdown
              id="menu-account"
              label={
                <>
                  <User aria-hidden="true" className="size-5" />
                  Account
                </>
              }
              buttonClass={ezButton({ variant: "secondary" })}
              panelClass="right-0 w-52"
            >
              {(close) => (
                <ul>
                  <li>
                    <Link className={menuItem} href={ROUTES.profile} onClick={close}>
                      My profile
                    </Link>
                  </li>
                  <li>
                    <Link className={menuItem} href={ROUTES.myBookings} onClick={close}>
                      My bookings
                    </Link>
                  </li>
                  <li className="mt-2 border-t border-line pt-2">
                    <button
                      type="button"
                      className={cn(menuItem, "cursor-pointer")}
                      onClick={() => {
                        close();
                        onLogout();
                      }}
                    >
                      Log out
                    </button>
                  </li>
                </ul>
              )}
            </Dropdown>
          ) : (
            <Link href={login} className={ezButton({ variant: "secondary" })}>
              Log in
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}

function PhoneMenu({ section, signedIn, login, onLogout }: MenuProps) {
  const { open, toggle, close, rootRef, buttonRef } = useMenuDisclosure<HTMLElement>();
  const closeSheet = () => close();

  return (
    <nav aria-label="Main" ref={rootRef} className="flex items-center gap-2 nav:hidden">
      <Link
        href={ROUTES.myBookings}
        className={cn(navItem, "max-[340px]:px-[7px]")}
        aria-current={section === "my-bookings" ? "page" : undefined}
      >
        My bookings
      </Link>
      <button
        ref={buttonRef}
        type="button"
        className={cn(navItem, "min-w-target-min cursor-pointer justify-center px-0!")}
        aria-expanded={open}
        aria-controls="menu-main"
        onClick={toggle}
      >
        {open ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
        <span className="sr-only">Menu</span>
      </button>

      <div
        id="menu-main"
        hidden={!open}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-76px)] overflow-y-auto border-y border-line bg-paper px-5 pt-4 pb-6 shadow-sheet motion-safe:animate-ez-sheet"
      >
        {!signedIn && (
          <Link href={login} onClick={closeSheet} className={cn(ezButton({ variant: "secondary", block: true }), "mb-2 min-h-12")}>
            Log in
          </Link>
        )}
        <ul className="-mx-3">
          <li>
            <Link
              className={cn(menuItem, menuItemBig)}
              href={ROUTES.hotels}
              onClick={closeSheet}
              aria-current={section === "hotels" ? "page" : undefined}
            >
              Hotels
            </Link>
          </li>
          <li>
            <Link
              className={cn(menuItem, menuItemBig)}
              href={ROUTES.myBookings}
              onClick={closeSheet}
              aria-current={section === "my-bookings" ? "page" : undefined}
            >
              My bookings
            </Link>
          </li>
          {signedIn && (
            <li>
              <Link className={cn(menuItem, menuItemBig)} href={ROUTES.profile} onClick={closeSheet}>
                My profile
              </Link>
            </li>
          )}
        </ul>

        <p id="menu-main-cities" className="mt-3 text-sm font-semibold text-muted">
          Cities
        </p>
        <ul aria-labelledby="menu-main-cities" className={cn(cityGrid, "-mx-3")}>
          <CityItems onPick={closeSheet} />
        </ul>

        <p id="menu-main-help" className="mt-3 text-sm font-semibold text-muted">
          Help
        </p>
        <ul aria-labelledby="menu-main-help" className="-mx-3">
          <HelpItems />
        </ul>

        <ul className="mt-2 border-t border-line pt-2">
          <li className="-mx-3">
            <a
              className={cn(menuItem, menuItemBig)}
              href={PARTNER_LINKS.listProperty}
              target="_blank"
              rel="noopener"
              onClick={closeSheet}
            >
              <Building2 aria-hidden="true" />
              <span>
                List your property<small className={itemNote}>Sell rooms by the hour or the day</small>
              </span>
            </a>
          </li>
          {signedIn && (
            <li className="-mx-3">
              <button
                type="button"
                className={cn(menuItem, menuItemBig, "cursor-pointer")}
                onClick={() => {
                  closeSheet();
                  onLogout();
                }}
              >
                Log out
              </button>
            </li>
          )}
        </ul>
      </div>
    </nav>
  );
}

/**
 * The site header and menu, the same on every page (design-system SiteMenu).
 * Below 1000 px only My bookings and one menu button show; the sheet holds
 * every item, so nothing exists on desktop only.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const mounted = useHydrated();
  const { user, logout } = useAuthState();
  const signedIn = mounted && !!user;
  const section = currentSection(pathname);
  const login = loginHref(pathname);

  return (
    <header className="relative z-30 border-b border-line/70 bg-paper pt-[env(safe-area-inset-top)]">
      <a
        href="#main-content"
        className={cn(ezButton({ variant: "primary" }), "absolute -top-20 left-4 z-50 focus:top-3")}
      >
        Skip to main content
      </a>
      <div className="mx-auto flex min-h-[76px] max-w-page flex-wrap items-center justify-between gap-x-4 px-page">
        <Brand />
        {/* Keyed by path: moving to another page closes any open menu. */}
        <DesktopMenu key={`d${pathname}`} section={section} signedIn={signedIn} login={login} onLogout={logout} />
        <PhoneMenu key={`p${pathname}`} section={section} signedIn={signedIn} login={login} onLogout={logout} />
      </div>
    </header>
  );
}
