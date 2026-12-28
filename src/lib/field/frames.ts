/**
 * Bluetooth carries small pieces, so a message is cut into frames. Byte 0 says
 * whether it is the first, the last, and which one it is. The other side is
 * ble_protocol.h in HyphenOS.
 */
const FIRST = 0x80;
const LAST = 0x40;
const COUNT = 0x3f;

/** The most a frame can hold, with its first byte. */
export const MAX_FRAME = 244;
/** A device takes no longer requests than this. */
export const MAX_REQUEST = 2048;
/** The longest answer has all variables and functions. This is far above it. */
const MAX_ANSWER = 256 * 1024;

export const framesOf = (message: string, size: number): Uint8Array[] => {
  const bytes = new TextEncoder().encode(message);
  const room = Math.max(2, Math.min(size, MAX_FRAME)) - 1;
  const count = Math.max(1, Math.ceil(bytes.length / room));
  return Array.from({ length: count }, (_, i) => {
    const part = bytes.subarray(i * room, (i + 1) * room);
    const frame = new Uint8Array(part.length + 1);
    frame[0] =
      (i & COUNT) | (i === 0 ? FIRST : 0) | (i === count - 1 ? LAST : 0);
    frame.set(part, 1);
    return frame;
  });
};

/** Puts frames together again. A message with a gap in it is dropped. */
export class FrameReader {
  private parts: Uint8Array[] = [];
  private length = 0;
  private active = false;

  private readonly most: number;

  public constructor(most = MAX_ANSWER) {
    this.most = most;
  }

  public reset() {
    this.parts = [];
    this.length = 0;
    this.active = false;
  }

  /** The message when this was its last frame. "lost" when one is missing. */
  public feed(frame: Uint8Array): { message: string } | "more" | "lost" {
    const [header] = frame;
    if (header !== undefined && header & FIRST) {
      this.reset();
      this.active = true;
    }
    const next = this.parts.length & COUNT;
    const length = this.length + frame.length - 1;
    if (
      header === undefined ||
      !this.active ||
      (header & COUNT) !== next ||
      length > this.most
    ) {
      this.reset();
      return "lost";
    }
    this.parts.push(frame.slice(1));
    this.length = length;
    if (!(header & LAST)) return "more";
    const bytes = new Uint8Array(length);
    let at = 0;
    for (const part of this.parts) {
      bytes.set(part, at);
      at += part.length;
    }
    this.reset();
    return { message: new TextDecoder().decode(bytes) };
  }
}
