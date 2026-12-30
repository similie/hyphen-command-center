# Hyphen Field

The phone app for work next to a device: find it, pair by Bluetooth, check it, set its level, change
its settings and leave with a note. It works without a signal. What you did is kept on the phone and
goes to Command Center when it can.

It is a small app of its own. It shares the look, the words and the rules in `../src/lib` with
Command Center, and asks for the address of your install when it starts, so one app serves every
install.

> **Tried with one iPhone and one board so far** (HyphenOS 0.1.5): finding it, pairing, reading its
> values and leaving a visit. Go through the list below before you rely on it.

## Run it

Install the packages of Command Center first (`pnpm install` one folder up), then here:

    pnpm install
    pnpm dev                      # in a browser, on port 5184

In a browser it asks the Command Center at `http://127.0.0.1:5180`. Set `COMMAND_CENTER` for
another one. A browser has no Bluetooth like a phone's, so use one of these:

- **Practice**, on the first page: a whole visit with a practice device. Nothing is sent.
- **The test version**: `VITE_PRETEND=1 pnpm dev`. Your real devices, played by the browser. Visits
  are really sent, so use it with a test install only.

## On a phone

    pnpm build && npx cap sync
    npx cap open ios              # Xcode 27 or later
    npx cap open android          # Android Studio 2026.1.4 or later, with Android SDK 37

iPhones need iOS 16.4 or later, Android phones Android 8 or later. To put it on an iPhone, choose
your team in Xcode under "Signing & Capabilities".

## What stays on the phone

| What | Where | Until |
| --- | --- | --- |
| A pairing key for each device | the keychain or keystore of the phone | you sign out, or 30 days without contact |
| Devices, highlights and the last visits | the app's own storage | you sign out |
| Visits that wait to be sent | the app's own storage | they were sent |

The private key of a device never comes to the phone, and a WiFi password is never written in a
visit. Nothing goes into a backup of an Android phone.

A pairing key belongs to the certificate of the device. If you renew the certificate, the old key
works until the device has the new one.

## Before the first release: try it with a real board

Use a board with HyphenOS that has Bluetooth, on an iPhone and on an Android phone.

1. Hold the button for 3 seconds. The device appears in the app under "Found", with its name.
2. Connect. The phone asks for a code itself. Type the one from the app within 30 seconds.
3. Leave, and connect again. It asks for no code (HyphenOS 0.1.7 or newer).
4. Type a wrong code three times. The device switches Bluetooth off until you hold the button again.
5. Compare the checks with the board: battery, solar, network, each sensor. Unplug a sensor and
   wait for one reading.
6. Set the level, then compare the value in Command Center.
7. Change one setting, such as how often it publishes, and see that the device keeps it after a restart.
8. Walk away until the connection breaks, come back and connect again.
9. Do 1 to 7 once in airplane mode with Bluetooth on. Close the app before you leave the place. Open
   it with a signal: the visit appears on the page of the device, once.
10. While one phone is connected, try to connect with a second one. It must not get in.
11. Do 1, 2 and 9 with the version for the store too, not only with the one from Xcode or Android Studio.
