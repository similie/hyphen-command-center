import assert from "node:assert/strict";
import { test } from "node:test";
import { heightOf, isNewPlace, measured, searchOf } from "../src/lib/position.ts";

const SENT = "2027-01-02T00:00:00.000Z";
const sent = Date.parse(SENT);
const at = (seconds) => sent / 1000 + seconds;
const beat = (gps, seconds = 30) => ({ createdAt: new Date(sent + seconds * 1000).toISOString(), sys: { gps } });
const found = (seconds) => ({ at: at(seconds), lat: -1.5, lng: 120.5, sat: 20 });
const search = (stage, heartbeat, seconds = 30) => searchOf({ stage, sentAt: SENT }, heartbeat, sent + seconds * 1000);

test("a device that took the question is looking, until it says how it went", () => {
  assert.equal(search("confirmed", undefined), "looking");
  assert.equal(search("confirmed", beat(undefined)), "looking", "a usual heartbeat");
  assert.equal(search("confirmed", beat(found(-3600))), "looking", "that was the time before");
  assert.equal(search("confirmed", beat(found(25))), "found");
  assert.equal(search("confirmed", beat({ at: at(180), found: false }), 181), "nothing");
  assert.equal(search("confirmed", beat({ found: false }, 180), 181), "nothing", "a device without a clock");
  assert.equal(search("confirmed", undefined, 300), "silent");
});

test("before that the question itself counts", () => {
  for (const stage of ["waiting", "sent", "repeating", "refused", "silent", "unsent", "canceled"]) {
    assert.equal(search(stage, beat(found(-3600))), undefined, stage);
  }
  assert.equal(searchOf({ stage: "waiting", sentAt: null }, beat(found(5)), sent), undefined);
  assert.equal(search("silent", beat(found(25))), "found", "its answer got lost, and still it looked");
});

test("a place only counts as measured while nobody moved it", () => {
  const meta = { position: { at: at(0), lat: -1.5, lng: 120.5, sat: 20, alt: 149 } };
  assert.deepEqual(measured({ lat: -1.5, lng: 120.5, meta }), { at: SENT, satellites: 20, elevation: 149, rough: undefined });
  assert.equal(measured({ lat: -1.6, lng: 120.5, meta }), undefined);
  assert.equal(measured({ lat: null, lng: null, meta }), undefined);
  for (const other of [{}, undefined, null, { position: {} }]) assert.equal(measured({ lat: 1, lng: 2, meta: other }), undefined);
});

test("a height that somebody typed in comes with what GPS said at the same place", () => {
  const meta = { position: { at: at(0), lat: -1.5, lng: 120.5, sat: 20, alt: 149 } };
  const here = { lat: -1.5, lng: 120.5, meta };
  assert.deepEqual(heightOf({ ...here, elevation: 149 }), { metres: 149, byGps: true });
  assert.deepEqual(heightOf({ ...here, elevation: 152.35 }), { metres: 152.35, byGps: false, measured: 149 });
  assert.deepEqual(heightOf({ ...here, lat: -1.6, elevation: 152.35 }), { metres: 152.35, byGps: false, measured: undefined });
  assert.deepEqual(heightOf({ lat: 1, lng: 2, meta: {}, elevation: 0 }), { metres: 0, byGps: false, measured: undefined });
  for (const elevation of [null, undefined]) assert.equal(heightOf({ ...here, elevation }), undefined);
});

test("what few satellites said waits beside the height, until somebody accepts it", () => {
  const meta = { position: { at: at(0), lat: -1.5, lng: 120.5, sat: 13, rough: 151 } };
  const here = { lat: -1.5, lng: 120.5, meta };
  assert.deepEqual(measured(here), { at: SENT, satellites: 13, elevation: undefined, rough: 151 });
  assert.equal(heightOf({ ...here, elevation: null }), undefined);
  assert.deepEqual(heightOf({ ...here, elevation: 151 }), { metres: 151, byGps: true });
  assert.deepEqual(heightOf({ ...here, elevation: 152.35 }), { metres: 152.35, byGps: false, measured: undefined });
  assert.equal(measured({ ...here, lat: 2 }), undefined, "not after somebody moved it");
});

test("only a newer place is news", () => {
  const device = { meta: { position: { at: at(0) } } };
  assert.equal(isNewPlace(device, found(1)), true);
  assert.equal(isNewPlace(device, found(0)), false);
  assert.equal(isNewPlace({ meta: {} }, found(0)), true);
  assert.equal(isNewPlace(device, { at: at(9), found: false }), false);
  assert.equal(isNewPlace(device, undefined), false);
});
