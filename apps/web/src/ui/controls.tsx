import { useEffect, useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";

type Look = "primary" | "plain" | "danger";
const LOOKS: Record<Look, string> = {
  primary: "bg-ink text-white",
  plain: "border-2 border-ink bg-white text-ink",
  danger: "border-2 border-alarm bg-white text-alarm",
};
export const buttonClass = (look: Look = "plain") =>
  `inline-flex min-h-12 items-center justify-center rounded-lg px-4 py-2 text-center text-lg font-semibold ${LOOKS[look]}`;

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
    <div className="safe-area">
      <header className="mx-auto flex max-w-xl items-center gap-3 px-2 py-1">
        <a href={home} className="flex min-h-12 items-center pr-2 text-lg font-semibold underline">
          Home
        </a>
      </header>
      <main className="mx-auto max-w-xl space-y-6 px-2 pb-10">
        <Heading>{title}</Heading>
        {children}
      </main>
    </div>
  );
}

/** Focus moves here when the page changes, so screen readers announce the new page. */
export function Heading({ children, className = "" }: { children: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${children} · Pickleball AI`;
  }, [children]);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={className || "text-3xl font-bold"}>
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
            className="relative flex min-h-12 min-w-0 items-center justify-center rounded-lg border-2 border-line bg-white px-1 py-2 text-center text-lg break-words has-checked:border-ink has-checked:bg-ink has-checked:font-semibold has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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
  children,
}: {
  title: string;
  onClose: () => void;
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
      className="m-auto max-h-[calc(100dvh-1rem)] w-[min(34rem,calc(100vw-1rem))] overflow-y-auto rounded-xl bg-paper p-4 text-ink"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 id={titleId} className="pt-2 text-2xl font-bold">
          {title}
        </h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      {children}
    </dialog>
  );
}
