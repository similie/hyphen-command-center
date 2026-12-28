/** Takes long enough for the notice about a slow connection. */
export const load = () =>
  new Promise((resolve) => setTimeout(() => resolve({}), 14_000));
