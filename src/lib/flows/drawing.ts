import type {
  FlowDocument,
  FlowStep,
  FlowStepKind,
  FlowWire,
} from "$lib/api/ellipsies/types";

/**
 * What can be done to a drawing. Every function gives back a new one, so undo
 * only has to keep the old ones.
 */
export const START = "start";
/** The size of a card, and the room from one to the next. The canvas relies on it. */
export const CARD = { width: 248, height: 78, out: 30, across: 344, gap: 34 };
/** Where the wire of a way out leaves the card. */
export const outAt = (outs: number, i: number) =>
  outs > 1 ? CARD.height + CARD.out * (i + 0.5) : CARD.height / 2;

type Place = { x: number; y: number };
type Settings = Record<string, any>;

export const emptyDrawing = (): FlowDocument => ({
  format: 1,
  start: { from: { kind: "everything" }, topics: [] },
  steps: [],
  wires: [],
});

export const stepOf = ({ steps }: FlowDocument, id?: string | null) =>
  steps.find((step) => step.id === id);

/** The ways out of a step, as in the API. "" is the usual one: behind a step that sends, the answer. */
export const outsOf = ({ kind, settings }: FlowStep): string[] => {
  if (kind === "condition") return ["yes", "no"];
  if (kind === "ask") return ["", "failed"];
  if (kind !== "paths") return [""];
  const paths = Array.isArray(settings.paths) ? settings.paths : [];
  return [...paths.map(({ id }: Settings) => String(id)), "other"];
};
export const outsAt = (drawing: FlowDocument, id: string) => {
  const step = stepOf(drawing, id);
  return id === START ? [""] : step ? outsOf(step) : [];
};

export const wireId = ({ from, out = "", to }: FlowWire) =>
  [from, out, to].join(">");
export const sameWire = (a: FlowWire, b: FlowWire) => wireId(a) === wireId(b);
const wireOf = (from: string, out: string | null | undefined, to: string) => ({
  from,
  ...(out && { out }),
  to,
});
export const wiresFrom = (
  { wires }: FlowDocument,
  id: string,
  out?: string,
): FlowWire[] =>
  wires.filter(
    (wire) =>
      wire.from === id && (out === undefined || (wire.out ?? "") === out),
  );

/** Every step a message can still reach from here. */
const reachedFrom = ({ wires }: FlowDocument, id: string) => {
  const reached = new Set<string>();
  const next = [id];
  while (next.length) {
    const from = next.pop()!;
    for (const wire of wires) {
      if (wire.from !== from || reached.has(wire.to)) continue;
      reached.add(wire.to);
      next.push(wire.to);
    }
  }
  return reached;
};

const sends = (step?: FlowStep) => step?.kind === "send";
/** Where a message goes first. What is behind them waits for their answer. */
export const firstSends = (drawing: FlowDocument): FlowStep[] => {
  const all = drawing.steps.filter(sends);
  const later = new Set(all.flatMap(({ id }) => [...reachedFrom(drawing, id)]));
  return all.filter(({ id }) => !later.has(id));
};

/** Why these two can't be connected, or nothing when they can. */
export const whyNoWire = (
  drawing: FlowDocument,
  wire: FlowWire,
): "itself" | "start" | "twice" | "circle" | "end" | undefined => {
  if (wire.from === wire.to) return "itself";
  if (wire.to === START) return "start";
  if (!stepOf(drawing, wire.to)) return "end";
  if (!outsAt(drawing, wire.from).includes(wire.out ?? "")) return "end";
  if (drawing.wires.some((one) => sameWire(one, wire))) return "twice";
  if (reachedFrom(drawing, wire.to).has(wire.from)) return "circle";
  return undefined;
};
export const connect = (drawing: FlowDocument, wire: FlowWire): FlowDocument =>
  whyNoWire(drawing, wire)
    ? drawing
    : {
        ...drawing,
        wires: [...drawing.wires, wireOf(wire.from, wire.out, wire.to)],
      };
export const disconnect = (
  drawing: FlowDocument,
  wire: FlowWire,
): FlowDocument => ({
  ...drawing,
  wires: drawing.wires.filter((one) => !sameWire(one, wire)),
});

// ---------- where the cards are
export const heightOf = (drawing: FlowDocument, id: string) => {
  const outs = outsAt(drawing, id).length;
  return CARD.height + (outs > 1 ? outs * CARD.out + 8 : 0);
};

/**
 * Every step in the column of its longest way from the start. The first way
 * out stays in the same row, and the others each get a row below.
 */
export const arrange = (drawing: FlowDocument): Record<string, Place> => {
  const ids = [START, ...drawing.steps.map(({ id }) => id)];
  const column = new Map<string, number>();
  const columnOf = (id: string, above: string[] = []): number => {
    const known = column.get(id);
    if (known !== undefined) return known;
    if (id === START) return 0;
    // A drawing from elsewhere can have a circle.
    const before = drawing.wires.filter(
      ({ from, to }) => to === id && ids.includes(from) && !above.includes(from),
    );
    const found =
      1 +
      Math.max(0, ...before.map(({ from }) => columnOf(from, [...above, id])));
    column.set(id, found);
    return found;
  };
  const rows: string[][] = [];
  const placed = new Set<string>();
  const put = (id: string, row: number) => {
    placed.add(id);
    (rows[row] ??= []).push(id);
    let first = true;
    for (const out of outsAt(drawing, id))
      for (const { to } of wiresFrom(drawing, id, out)) {
        if (placed.has(to) || !ids.includes(to)) continue;
        put(to, first ? row : rows.length);
        first = false;
      }
  };
  put(START, 0);
  const comesFrom = (id: string) =>
    drawing.wires.some(({ from, to }) => to === id && ids.includes(from));
  const loose = [
    ...ids.filter((id) => !comesFrom(id)),
    ...ids,
  ];
  for (const id of loose) if (!placed.has(id)) put(id, rows.length);

  const places: Record<string, Place> = {};
  let y = 0;
  for (const row of rows) {
    for (const id of row) places[id] = { x: columnOf(id) * CARD.across, y };
    y += Math.max(...row.map((id) => heightOf(drawing, id))) + CARD.gap;
  }
  return places;
};
/** Where every card is. One that was never placed gets a place. */
export const placesOf = (drawing: FlowDocument): Record<string, Place> => {
  const { layout = {}, steps } = drawing;
  const ids = [START, ...steps.map(({ id }) => id)];
  if (ids.every((id) => layout[id])) return layout;
  return { ...arrange(drawing), ...layout };
};
const overlaps = (drawing: FlowDocument, id: string, place: Place) => {
  const places = placesOf(drawing);
  const height = heightOf(drawing, id);
  return Object.keys(places).find((other) => {
    if (other === id) return false;
    const { x, y } = places[other];
    return (
      Math.abs(x - place.x) < CARD.width + 16 &&
      place.y < y + heightOf(drawing, other) + 12 &&
      y < place.y + height + 12
    );
  });
};
/** Down from here until nothing is in the way. */
const freePlace = (drawing: FlowDocument, id: string, from: Place): Place => {
  let place = from;
  for (let i = 0; i <= drawing.steps.length + 1; i++) {
    const other = overlaps(drawing, id, place);
    if (!other) break;
    const y = placesOf(drawing)[other].y + heightOf(drawing, other);
    place = { x: place.x, y: y + CARD.gap };
  }
  return place;
};
export const move = (
  drawing: FlowDocument,
  places: Record<string, Place>,
): FlowDocument => {
  const now = placesOf(drawing);
  const next = Object.entries(places).map(
    ([id, { x, y }]) => [id, { x: Math.round(x), y: Math.round(y) }] as const,
  );
  const same = next.every(([id, { x, y }]) => now[id]?.x === x && now[id].y === y);
  return same
    ? drawing
    : { ...drawing, layout: { ...now, ...Object.fromEntries(next) } };
};
export const tidy = (drawing: FlowDocument): FlowDocument => ({
  ...drawing,
  layout: arrange(drawing),
});

// ---------- steps
/** The memory and the counts of a step go by its id, so a new one is never an old one. */
const newId = ({ steps }: FlowDocument, kind: FlowStepKind) => {
  for (;;) {
    const id = `${kind}-${Math.random().toString(36).slice(2, 6).padEnd(4, "0")}`;
    if (!steps.some((step) => step.id === id)) return id;
  }
};
/** Between two steps, at the end of a way out, or anywhere on the canvas. */
export type Spot = {
  on?: FlowWire;
  after?: string;
  out?: string;
  at?: Place;
};

export const addStep = (
  drawing: FlowDocument,
  { kind, settings = {}, title }: Omit<FlowStep, "id" | "settings"> & { settings?: Settings },
  spot: Spot,
): { drawing: FlowDocument; id: string } => {
  const id = newId(drawing, kind);
  const step: FlowStep = { id, kind, ...(title && { title }), settings };
  const places = placesOf(drawing);
  const added: FlowDocument = {
    ...drawing,
    steps: [...drawing.steps, step],
    layout: { ...places, [id]: { x: 0, y: 0 } },
  };
  const [out] = outsOf(step);
  const at = (place: Place) => {
    const { x, y } = freePlace(added, id, place);
    return { ...added.layout, [id]: { x: Math.round(x), y: Math.round(y) } };
  };
  const from = spot.on?.from ?? spot.after;
  if (from === undefined)
    return { id, drawing: { ...added, layout: at(spot.at ?? { x: 0, y: 0 }) } };

  const begin = places[from] ?? { x: 0, y: 0 };
  const into = wireOf(from, spot.on ? spot.on.out : spot.out, id);
  // The rest doesn't wait for a step that sends, so it goes beside the wire.
  if (!spot.on || sends(step)) {
    const place = spot.at ?? { x: begin.x + CARD.across, y: begin.y };
    return {
      id,
      drawing: { ...added, layout: at(place), wires: [...added.wires, into] },
    };
  }
  const { on } = spot;
  const next = places[on.to] ?? begin;
  const place = { x: begin.x + CARD.across, y: next.y };
  // The rest moves over when there is no room between the two.
  const short = place.x + CARD.across - next.x;
  const behind = short > 0 ? [on.to, ...reachedFrom(drawing, on.to)] : [];
  const layout = { ...added.layout, [id]: place };
  for (const one of behind)
    layout[one] = { x: places[one].x + short, y: places[one].y };
  const wires = added.wires.flatMap((wire) =>
    sameWire(wire, on) ? [into, wireOf(id, out, on.to)] : [wire],
  );
  return { id, drawing: { ...added, layout, wires } };
};

/** The steps around it are connected when it is clear how. */
export const removeSteps = (
  drawing: FlowDocument,
  ids: string[],
): FlowDocument =>
  ids.reduce((now, id) => {
    if (!stepOf(now, id)) return now;
    const into = now.wires.filter(({ to }) => to === id);
    const next = [...new Set(wiresFrom(now, id).map(({ to }) => to))];
    const layout = { ...now.layout };
    delete layout[id];
    const without: FlowDocument = {
      ...now,
      steps: now.steps.filter((step) => step.id !== id),
      wires: now.wires.filter(({ from, to }) => from !== id && to !== id),
      layout,
    };
    // Behind a step that sends comes an answer, not the message.
    if (next.length !== 1 || sends(stepOf(now, id))) return without;
    return into.reduce(
      (joined, { from, out }) => connect(joined, wireOf(from, out, next[0])),
      without,
    );
  }, drawing);

/** A second one below it, with the same settings and no wires. */
export const duplicate = (drawing: FlowDocument, id: string) => {
  const step = stepOf(drawing, id)!;
  const { x, y } = placesOf(drawing)[id];
  return addStep(drawing, structuredClone(step), {
    at: { x, y: y + heightOf(drawing, id) + CARD.gap },
  });
};

export const changeStep = (
  drawing: FlowDocument,
  id: string,
  change: { title?: string; settings?: Settings },
): FlowDocument => {
  const steps = drawing.steps.map((step) => {
    if (step.id !== id) return step;
    const settings = { ...step.settings, ...change.settings };
    for (const key of Object.keys(settings))
      if (settings[key] === undefined) delete settings[key];
    const title = change.title ?? step.title;
    return { id, kind: step.kind, ...(title && { title }), settings };
  });
  const next = { ...drawing, steps };
  // A path that is gone takes its wire along.
  const outs = outsAt(next, id);
  const wires = next.wires.filter(
    ({ from, out = "" }) => from !== id || outs.includes(out),
  );
  return { ...next, wires };
};

/** Whether two do the same. Where the cards are doesn't matter for that. */
export const worksLike = (a?: FlowDocument, b?: FlowDocument) => {
  const what = (one?: FlowDocument) =>
    one && JSON.stringify([one.start, one.steps, one.wires]);
  return what(a) === what(b);
};
