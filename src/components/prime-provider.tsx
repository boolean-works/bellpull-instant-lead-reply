"use client"

import { PrimeReactProvider } from "primereact/api"
import type { ReactNode } from "react"

/**
 * PrimeReact 10 (MIT) in unstyled mode: no bundled theme, every class comes
 * from this pass-through config, so the look is Bellpull's own.
 */
type Ctx = { context?: Record<string, unknown>; props?: Record<string, unknown>; parent?: { props?: Record<string, unknown>; state?: Record<string, unknown> }; state?: Record<string, unknown> }
const cx = (...a: unknown[]) => a.filter((x): x is string => typeof x === "string" && x.length > 0).join(" ")

const pt = {
  button: {
    root: ({ props }: Ctx) => ({
      className: cx(
        "inline-flex min-h-11 cursor-pointer select-none items-center justify-center gap-2 rounded-full px-5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        props?.severity === "secondary" ? "border border-ink/20 bg-paper text-ink hover:border-copper hover:text-copper"
          : props?.text ? "bg-transparent text-copper hover:bg-copper-soft"
          : "bg-copper text-white hover:bg-copper-dark",
        props?.size === "small" && "min-h-11 px-3.5 text-sm",
      ),
    }),
    label: "leading-none",
    icon: "text-[0.95em]",
  },
  inputtext: { root: "min-h-11 w-full rounded-xl border border-ink/25 bg-white px-3.5 text-[16px] text-ink placeholder:text-ink-2/70 focus:border-copper focus:outline-none" },
  inputtextarea: { root: "w-full rounded-xl border border-ink/25 bg-white px-3.5 py-2.5 text-[16px] text-ink placeholder:text-ink-2/70 focus:border-copper focus:outline-none" },
  dropdown: {
    root: ({ props }: Ctx) => ({ className: cx("relative inline-flex min-h-11 w-full cursor-pointer select-none items-center rounded-xl border border-ink/25 bg-white", "hover:border-copper", props?.disabled && "opacity-60") }),
    input: "flex-1 truncate px-3.5 py-2.5 text-[15px] text-ink focus:outline-none",
    trigger: { className: "flex min-h-11 w-10 shrink-0 self-stretch items-center justify-center text-ink-2", "aria-label": "Show options" },
    wrapper: "max-h-72 overflow-auto rounded-xl border border-dune bg-paper shadow-lg",
    list: "m-0 list-none py-1.5",
    item: ({ context }: Ctx) => ({ className: cx("min-h-11 cursor-pointer px-3.5 py-2.5 text-[15px]", context?.selected ? "bg-copper-soft font-semibold text-copper-dark" : context?.focused ? "bg-dune text-ink" : "text-ink hover:bg-dune") }),
    transition: { timeout: 120, classNames: { enter: "opacity-0", enterActive: "opacity-100 transition-opacity duration-100", exit: "opacity-100", exitActive: "!opacity-0 transition-opacity duration-100" } },
  },
  selectbutton: {
    root: "inline-flex flex-wrap gap-1 rounded-full border border-ink/15 bg-paper p-1",
    button: ({ context }: Ctx) => ({ className: cx("inline-flex min-h-11 cursor-pointer select-none items-center rounded-full px-4 text-sm font-semibold transition-colors", context?.selected ? "bg-ink text-sand" : "text-ink hover:bg-dune") }),
    label: "leading-none",
  },
  checkbox: {
    root: "relative inline-flex h-6 w-6 shrink-0 cursor-pointer align-middle",
    input: "absolute inset-0 z-10 m-0 h-full w-full cursor-pointer appearance-none opacity-0",
    box: ({ context }: Ctx) => ({ className: cx("flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors", context?.checked ? "border-copper bg-copper" : "border-ink/40 bg-white") }),
    icon: "h-3.5 w-3.5 text-white",
  },
  tag: {
    root: ({ props }: Ctx) => {
      const tone: Record<string, string> = {
        success: "bg-sage-soft text-sage", info: "bg-sky-soft text-sky", warning: "bg-ochre-soft text-ochre",
        danger: "bg-copper-soft text-copper-dark", contrast: "bg-plum-soft text-plum", secondary: "bg-dune text-ink-2",
      }
      return { className: cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold", tone[String(props?.severity ?? "secondary")] ?? tone.secondary) }
    },
    value: "leading-none",
  },
  datatable: {
    root: "relative",
    wrapper: "overflow-x-auto",
    table: "w-full border-collapse text-left text-[15px]",
    thead: "",
    tbody: "",
    bodyRow: ({ context }: Ctx) => ({ className: cx("border-b border-dune transition-colors", context?.selected ? "bg-copper-soft" : "hover:bg-sand", context?.selectable && "cursor-pointer") }),
    column: {
      headerCell: "whitespace-nowrap border-b-2 border-ink/15 px-2 py-2.5 sm:px-3 font-mono text-xs uppercase tracking-wider text-ink-2",
      headerContent: "flex items-center gap-1",
      bodyCell: "px-2 py-3 align-top sm:px-3",
      sortIcon: "ml-1 text-ink-2",
    },
  },
  tabview: {
    navContainer: "relative",
    navContent: "overflow-x-auto [&::-webkit-scrollbar]:hidden",
    nav: "m-0 flex list-none gap-1 border-b-2 border-dune p-0",
  },
  tabpanel: {
    header: "mr-0",
    headerAction: ({ parent, context }: Ctx) => {
      const active = (parent?.state?.activeIndex as number | undefined) === (context?.index as number | undefined)
      return { className: cx("-mb-0.5 flex min-h-11 cursor-pointer select-none items-center whitespace-nowrap border-b-2 px-4 font-semibold no-underline transition-colors", active ? "border-copper text-copper" : "border-transparent text-ink-2 hover:text-ink") }
    },
    headerTitle: "leading-none",
    content: "pt-5",
  },
}

export function PrimeProvider({ children }: { children: ReactNode }) {
  return <PrimeReactProvider value={{ unstyled: true, ripple: false, pt: pt as never }}>{children}</PrimeReactProvider>
}
