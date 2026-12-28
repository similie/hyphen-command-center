/** A colour from src/theme.css as the charts need it: they can't read CSS variables. */
export const colour = (name: string) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue(`--color-${name}`)
    .trim();

/** Neighbours differ in lightness as well as in hue. */
export const chartColours = () =>
  ["on", "border-strong", "brand-text", "fill", "muted", "ink"].map(colour);

export const CHART_FONT = "Geist, sans-serif";
