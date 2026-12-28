import type { ThemeConfig } from "flowbite-svelte";

const control =
  "min-h-11 rounded-lg border-hairline dark:border-hairline bg-surface dark:bg-surface text-base sm:text-base hover:border-border-strong";

/** Shapes for flowbite-svelte. Its colours come from src/theme.css. */
export const flowbite: ThemeConfig = {
  anchor:
    "text-ink dark:text-ink underline decoration-border-strong underline-offset-4 hover:decoration-ink",
  accordion:
    "rounded-xl border border-hairline dark:border-hairline bg-raised",
  accordionItem: {
    base: "group [&:last-child>:last-child]:border-b-0",
    button:
      "px-3.5 py-3 text-ink dark:text-ink border-hairline dark:border-hairline group-last:rounded-b-xl",
    active: "bg-tint dark:bg-tint focus:ring-0",
    inactive: "hover:bg-tint dark:hover:bg-tint",
    content: "p-3.5 border-hairline dark:border-hairline",
  },
  button: { base: "min-h-11 min-w-11 rounded-lg shadow-none focus-within:ring-0" },
  card: { base: "rounded-xl shadow-none" },
  heading: "font-medium tracking-[-0.01em]",
  hr: { base: "border-hairline dark:border-hairline" },
  input: { input: control },
  label: "text-[13px]/[18px] font-normal text-muted dark:text-muted",
  modal: {
    base: "rounded-xl border border-border-strong dark:border-border-strong divide-hairline dark:divide-hairline text-ink dark:text-ink",
    header: "font-medium",
  },
  popover: { base: "rounded-lg shadow-none border-border-strong dark:border-border-strong" },
  dropdown: { base: "rounded-lg shadow-none border border-border-strong" },
  search: { input: control },
  select: { select: control },
  table: { div: "rounded-xl border border-hairline shadow-none", table: "text-ink dark:text-ink" },
  tableBodyRow:
    "border-hairline dark:border-hairline odd:bg-raised even:bg-raised dark:odd:bg-raised dark:even:bg-raised hover:bg-tint dark:hover:bg-tint",
  tableBodyCell: "px-3.5 py-3 font-normal",
  tableHead:
    "normal-case text-[13px]/5 bg-raised dark:bg-raised text-muted dark:text-muted border-b border-hairline",
  tableHeadCell: "px-3.5 py-2.5 font-medium",
};
