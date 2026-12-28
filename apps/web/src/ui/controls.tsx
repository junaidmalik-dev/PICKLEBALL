import { useEffect, useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Icon } from "./brand";

type Look = "primary" | "plain" | "danger";
const LOOKS: Record<Look, string> = {
  primary: "bg-court text-white",
  plain: "border-2 border-ink bg-white text-ink",
  danger: "border-2 border-alarm bg-white text-alarm",
};
export const buttonClass = (look: Look = "plain") =>
  `inline-flex min-h-12 items-center justify-center rounded-sm px-4 py-2 text-center text-lg font-semibold ${LOOKS[look]}`;

export function Button({
  look = "plain",
  className = "",
  ...props
}: ComponentProps<"button"> & { look?: Look }) {
  return <button type="button" className={`${buttonClass(look)} ${className}`} {...props} />;
}

export function Page({
  title,
  home = "#/",
  children,
}: {
  title: string;
  home?: string;
  children: ReactNode;
}) {
  return (
    <>
      <header className="on-dark bg-court px-[max(1rem,env(safe-area-inset-left))] pt-[env(safe-area-inset-top)] pb-4 text-white">
        <div className="mx-auto max-w-xl">
          <a href={home} className="-ml-2 inline-flex min-h-12 items-center gap-1 pr-3 text-lg font-semibold">
            <Icon name="back" className="size-5" />
            Home
          </a>
          <Heading className="display text-3xl break-words">{title}</Heading>
        </div>
      </header>
      <main className="px-[max(1rem,env(safe-area-inset-left))] pt-5 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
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
    document.title = title === "The Dink IQ" ? title : `${title} · The Dink IQ`;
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
      <legend className="mb-1 text-lg font-semibold">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-12 min-w-0 items-center justify-center rounded-sm border-2 border-line bg-white px-1 py-2 text-center text-lg break-words has-checked:border-court has-checked:bg-court has-checked:font-semibold has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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
      className="mx-auto mt-auto mb-0 max-h-[calc(100dvh-1rem)] w-full max-w-xl overflow-y-auto bg-paper px-4 text-ink"
    >
      <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 bg-paper px-4 py-2">
        <h2 id={titleId} className="display text-2xl">
          {title}
        </h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      <div className="pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      {action && (
        <div className="sticky bottom-0 -mx-4 bg-paper px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {action}
        </div>
      )}
    </dialog>
  );
}
