/**
 * The world with real daylight on it, for behind the sign-in screens.
 * Coastlines and towns are from Natural Earth, which is in the public domain.
 */
export type World = {
  /** Outlines as a start point and then steps, in fiftieths of a degree. */
  land: number[][];
  /** Towns: longitude and latitude in tenths of a degree, then a size from 1 to 3. */
  lights: number[];
};

const RADIANS = Math.PI / 180;
const DAY = 864e5;
/** Countries near the edge show on both sides. */
const TURNS = [-360, 0, 360];

const mercator = (latitude: number) =>
  -Math.log(Math.tan(Math.PI / 4 + (latitude * RADIANS) / 2)) / RADIANS;
const latitudeAt = (y: number) =>
  (2 * Math.atan(Math.exp(-y * RADIANS)) - Math.PI / 2) / RADIANS;
const between = (low: number, value: number, high: number) =>
  Math.max(low, Math.min(high, value));

/** The place on Earth that has the sun straight above it. */
const sunAt = (time: number) => {
  const date = new Date(time);
  const year = date.getUTCFullYear();
  const day =
    (Date.UTC(year, date.getUTCMonth(), date.getUTCDate()) -
      Date.UTC(year, 0, 0)) /
    DAY;
  const latitude = -23.44 * Math.cos(((day + 10) / 365.24) * 2 * Math.PI);
  // The sun runs up to a quarter of an hour ahead of the clock or behind it.
  const b = ((day - 81) / 364) * 2 * Math.PI;
  const ahead = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60;
  return { latitude, longitude: -15 * (hours - 12 + ahead / 60) };
};

/** How high the sun is there, in degrees. Below zero is night. */
const sunHeight = (
  sun: ReturnType<typeof sunAt>,
  longitude: number,
  latitude: number,
) => {
  const here = latitude * RADIANS;
  const there = sun.latitude * RADIANS;
  const apart = (longitude - sun.longitude) * RADIANS;
  return (
    Math.asin(
      Math.sin(here) * Math.sin(there) +
        Math.cos(here) * Math.cos(there) * Math.cos(apart),
    ) / RADIANS
  );
};

let outline: Path2D | undefined;
const outlineOf = (land: World["land"]) => {
  const path = new Path2D();
  for (const ring of land) {
    let [x, y] = ring;
    path.moveTo(x / 50, mercator(y / 50));
    for (let i = 2; i < ring.length; i += 2) {
      x += ring[i];
      y += ring[i + 1];
      path.lineTo(x / 50, mercator(y / 50));
    }
    path.closePath();
  }
  return path;
};

export const drawEarth = (
  canvas: HTMLCanvasElement,
  { land, lights }: World,
  time: number,
  night: boolean,
) => {
  const { clientWidth: width, clientHeight: height } = canvas;
  const pen = canvas.getContext("2d");
  if (!width || !height || !pen) return;
  const sharp = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * sharp;
  canvas.height = height * sharp;
  const colours = getComputedStyle(canvas);

  // Beside the form on a wide screen, behind it on a small one.
  const wide = width > 1000;
  const scale = Math.max((wide ? width - 380 : width) / 345, height / 200);
  const middle = { x: wide ? (width + 440) / 2 : width / 2, y: height / 2 };
  const centre = { x: wide ? 18 : 20, y: -14 };
  const across = (x: number) => (x - centre.x) * scale + middle.x;
  const down = (y: number) => (y - centre.y) * scale + middle.y;
  const sun = sunAt(time);

  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.fillStyle = colours.getPropertyValue("--color-sea");
  pen.fillRect(0, 0, width, height);

  outline ??= outlineOf(land);
  pen.fillStyle = colours.getPropertyValue("--color-land");
  for (const turn of TURNS) {
    pen.setTransform(
      sharp * scale,
      0,
      0,
      sharp * scale,
      sharp * across(turn),
      sharp * down(0),
    );
    pen.fill(outline);
  }
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);

  // Daylight is worked out small and then stretched, so its edge is soft.
  const small = document.createElement("canvas");
  small.width = 180;
  small.height = 90;
  const shade = small.getContext("2d")!;
  const image = shade.createImageData(small.width, small.height);
  const [red, green, blue, strength] = night
    ? [128, 190, 210, 46]
    : [255, 255, 255, 150];
  for (let row = 0; row < small.height; row++) {
    const y = ((row / small.height) * height - middle.y) / scale + centre.y;
    for (let column = 0; column < small.width; column++) {
      const x = ((column / small.width) * width - middle.x) / scale + centre.x;
      const light = between(0, (sunHeight(sun, x, latitudeAt(y)) + 10) / 28, 1);
      image.data.set(
        [red, green, blue, light * strength],
        (row * small.width + column) * 4,
      );
    }
  }
  shade.putImageData(image, 0, 0);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(small, 0, 0, width, height);

  const dot = (x: number, y: number, radius: number, colour: string) => {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(x, y, radius, 0, 2 * Math.PI);
    pen.fill();
  };
  for (let i = 0; i < lights.length; i += 3) {
    const longitude = lights[i] / 10;
    const latitude = lights[i + 1] / 10;
    const size = lights[i + 2];
    const dark = between(0, (-sunHeight(sun, longitude, latitude) - 1) / 9, 1);
    const y = down(mercator(latitude));
    if (!dark || y < 0 || y > height) continue;
    for (const turn of TURNS) {
      const x = across(longitude + turn);
      if (x < 0 || x > width) continue;
      dot(
        x,
        y,
        0.55 + size * 0.5,
        night
          ? `rgba(255,236,204,${(0.42 + size * 0.17) * dark})`
          : `rgba(0,50,69,${0.55 * dark})`,
      );
      if (night && size === 3) dot(x, y, 5.5, `rgba(255,226,180,${0.13 * dark})`);
    }
  }
};
