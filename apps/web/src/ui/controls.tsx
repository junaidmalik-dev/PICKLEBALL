import { useEffect, useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Icon } from "./brand";

type Look = "primary" | "plain" | "danger";
const LOOKS: Record<Look, string> = {
  primary: "bg-go text-black",
  plain: "bg-raised text-white",
  danger: "bg-raised text-alarm",
};
export const buttonClass = (look: Look = "plain") =>
  `inline-flex min-h-12 items-center justify-center rounded-full px-5 py-2 text-center text-lg font-semibold ${LOOKS[look]}`;

export function Button({
  look = "plain",
  className = "",
  ...props
}: ComponentProps<"button"> & { look?: Look }) {
  return <button type="button" className={`${buttonClass(look)} ${className}`} {...props} />;
}

const TABS = [
  { href: "#/", label: "Home", icon: "home" },
  { href: "#/history", label: "Matches", icon: "list" },
  { href: "#/settings", label: "Settings", icon: "settings" },
] as const;

/** The bar at the bottom of the main pages. In landscape it stands at the side, to save height. */
export function Tabs({ current }: { current: string }) {
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-10 flex justify-around border-t border-raised bg-black pb-[env(safe-area-inset-bottom)] landscape:fixed landscape:inset-y-0 landscape:left-0 landscape:flex-col landscape:justify-center landscape:gap-4 landscape:border-t-0 landscape:border-r landscape:pl-[env(safe-area-inset-left)]"
    >
      {TABS.map(({ href, label, icon }) => (
        <a
          key={href}
          href={href}
          aria-current={href === current ? "page" : undefined}
          className="flex min-h-14 w-24 flex-col items-center justify-center gap-0.5 text-sm font-medium text-muted aria-[current=page]:text-go"
        >
          <Icon name={icon} />
          {label}
        </a>
      ))}
    </nav>
  );
}

export const TAB_PAGE =
  "flex min-h-dvh flex-col landscape:pl-[calc(6rem+env(safe-area-inset-left))] landscape:pr-[env(safe-area-inset-right)]";

/** With `tab`, one of the main pages. Without, a page that leads back to another. */
export function Page({
  title,
  back = { href: "#/", label: "Home" },
  tab,
  children,
}: {
  title: string;
  back?: { href: string; label: string };
  tab?: string;
  children: ReactNode;
}) {
  if (tab) {
    return (
      <div className={TAB_PAGE}>
        <main className="mx-auto w-full max-w-xl flex-1 space-y-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
          <Heading className="text-3xl font-bold tracking-tight">{title}</Heading>
          {children}
        </main>
        <Tabs current={tab} />
      </div>
    );
  }
  return (
    <>
      <header className="sticky top-0 z-10 bg-black px-[max(1rem,env(safe-area-inset-left))] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto grid max-w-xl grid-cols-[1fr_auto_1fr] items-center">
          <a href={back.href} className="-ml-2 inline-flex min-h-13 items-center gap-0.5 justify-self-start pr-3 text-go">
            <Icon name="back" />
            {back.label}
          </a>
          <Heading className="text-lg font-semibold">{title}</Heading>
        </div>
      </header>
      <main className="px-[max(1rem,env(safe-area-inset-left))] pt-3 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-xl space-y-6">{children}</div>
      </main>
    </>
  );
}

/** Focus moves here when the page changes, so screen readers announce the new page. */
export function Heading({
  children,
  title = String(children),
  className = "",
}: {
  children: ReactNode;
  /** The name of the page, when the heading is not plain text. */
  title?: string;
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = title === "DinkIQ" ? title : `${title} · DinkIQ`;
  }, [title]);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={className}>
      {children}
    </h1>
  );
}

export function Choice<T extends string | number>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-(--choice) p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-12 min-w-0 items-center justify-center rounded-lg border-2 border-transparent px-1 py-1.5 text-center text-muted break-words has-checked:border-edge has-checked:bg-raised has-checked:font-semibold has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-white"
          >
            <input
              type="radio"
              name={name}
              className="absolute inset-0 cursor-pointer opacity-0"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span className="min-w-0">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Dialog({
  title,
  onClose,
  action,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Stays in view at the bottom, however long the text above it is. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // A layout effect closes the dialog while it is still on the page, which lets the browser
  // return focus to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="mx-auto mt-auto mb-0 max-h-[calc(100dvh-1rem)] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-card px-4 text-white [--choice:var(--color-black)]"
    >
      <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 bg-card px-4 pt-3 pb-2">
        <h2 id={titleId} className="text-2xl font-bold tracking-tight">
          {title}
        </h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      <div className="pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      {action && (
        <div className="sticky bottom-0 -mx-4 bg-card px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {action}
        </div>
      )}
    </dialog>
  );
}
