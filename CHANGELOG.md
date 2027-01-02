# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## 2.6.0 (2027-01-02)

Goes together with version 2.6.0 of the API. Update the API first. Neither database needs an update after 2.5.0.

### Features

* An update over the air that loses its connection is no longer shown as if it went on, or as failed: the page says "Connection lost at 43%, waiting" and why, and when it goes on. With HyphenOS 0.2.2 the device carries on by itself for up to an hour
* The page of a device shows an update that is on its way, also after you closed the window or the page. It says when it is done, or why it did not finish

### Fixes

* Right after an update, the page of a device no longer shows the version before

## 2.5.1 (2027-01-02)

Goes together with version 2.5.1 of the API. Update the API first. Neither database needs an update after 2.5.0.

### Features

* When a device heard too few satellites for a good elevation, its page shows the rough one and how many there were. "Use this elevation" accepts it

## 2.5.0 (2027-01-02)

Goes together with version 2.5.0 of the API. Update the API first. Its database needs one update, see
"Update an existing install" in the README. The database of Command Center stays as it is.

### Features

* **Finished firmware:** instead of building it for every device, take the signed one that is the same for every board of a kind. Choose it in a profile, then flash it over USB or send it over the air. Profiles > Finished firmware shows which versions there are, looks for new ones, and takes a file when Hyphen has no internet. Your own builds work as before
* A device that still has its settings inside its firmware needs one more build of its own, with HyphenOS 0.2.0. The page says so
* **Other WiFi or APN without new firmware:** "Change settings" under Controls sends them to the device. It tries them, and goes back by itself when it can't connect. The page shows whether the device is still trying, kept them, or went back
* **A device finds its own place:** choose "Find it by GPS" on its page, or run the function `getPosition`. It needs GPS, an antenna with a view of the sky, and HyphenOS 0.2.0
* **Elevation:** the page of a device shows it, from GPS or typed in. GPS can be wrong by tens of metres, so one that you type in stays, with the one from GPS beside it

### Changes

* The page of a device shows the APN that it uses

## 2.4.1 (2027-01-01)

Goes together with version 2.4.0 of the API. The database needs no update after 2.4.0.

### Fixes

* The graph of a site with more than eight devices begins with those that were heard last. Until now it also took some that had been silent for months

## 2.4.0 (2027-01-01)

Goes together with version 2.4.0 of the API. Update the API first. Its database needs one update for new tables, see
"Update an existing install" in the README. The database of Command Center stays as it is.

### Features

* **A longer look back:** the page of a device shows a reading over a day, a week, a month or a year, with arrows to go back. Point at the graph for the exact value, or show it as a table
* A highlight says what it is over days and months: the average with the lowest and the highest, or the total, such as the rain of a day. Highlights that were bars become a total
* **The devices of a site in one graph:** the page of a site shows what its devices measure together, such as the soil moisture of all of them, with each one's average or total. Up to eight at once, and you choose which
* **Two values of a device beside each other:** choose one under "Compare with" on its page. With the same unit they share a graph. Otherwise one stands below the other on the same times, because two scales in one graph are easy to misread
* **A public page per device:** an admin opens it on the page of the device, and gives people the link or a code to print. Nobody has to sign in. You choose the title, a text, the values and their order. No device has one until you make it

### Changes

* A reading that arrives late is shown when it was measured

## 2.3.0 (2027-01-01)

Goes together with version 2.3.0 of the API. Update the API first. Both databases need one update for new tables,
see "Update an existing install" in the README. Nothing else in them changes.

### Features

* **Apps:** give a program of your own a key under Agents > Apps. It reads the fleet, hears what happens, and can run functions on devices when you allow it. You choose its sites and how long the key works, and can pause or end it at any moment
* The history of a device shows which app gave an order
* When an app is paused, ended or may do less, its orders that still wait for a device are canceled

## 2.2.1 (2026-12-31)

Goes together with version 2.2.0 of the API. The database needs no update after 2.2.0.

### Fixes

* A board restarts by itself after flashing over USB, also when flashing failed. Until now it stayed as it was until somebody pulled its power
* When the USB cable is pulled and plugged in again, the window goes on by itself. Some boards have no serial number of their own; for those it offers to choose the board again
* Noise on the line, as while a board restarts, no longer ends the log of the board

### Features

* "Restart the board" restarts a board on USB without flashing it

## 2.2.0 (2026-12-31)

Goes together with version 2.2.0 of the API. Update the API first, its database needs one update. The database of
Command Center needs none after 2.1.0.

### Features

* What you change when you flash a device is kept for that device, and filled in the next time: its WiFi, its SIM or any other setting. "Use the profile's" goes back, and a switch turns the keeping off for one build
* A setting of a profile can be a password. One that is saved for a device can be replaced, but nobody can read it again
* A profile says how many devices have a value of their own

## 2.1.0 (2026-12-31)

Goes together with version 2.0.2 of the API, which stays as it is. After 2.0.2 the database of Command Center
needs one update, for a new table: `docker compose run --rm hyphen pnpm run migrate`. Nothing else in it changes.

### Features

* **Hyphen Field:** stays signed in until 30 days after its last contact, on a phone with a screen lock
* **Hyphen Field:** asks for your face, your finger or the code of the phone when it opens, and after five minutes away. It needs no signal for that, and a visit goes on meanwhile
* "Your account" lists your phones, and signs one out that you lost

### Changes

* Signing out in a browser no longer signs out your phones. A new password, blocking somebody and "Sign out everywhere" still do

## 2.0.2 (2026-12-30)

Goes together with version 2.0.2 of the API. The database needs no update after 2.0.1.

### Features

* The page of a device shows a new version of the firmware as soon as the device registers, for those who manage devices. It needs HyphenOS 0.1.8, or `setup()` of Hyphen Connect 1.4.0 with a version

### Fixes

* **Hyphen Field:** a visit says what a device answered, and the app notices when a device refuses something

## 2.0.1 (2026-12-30)

Goes together with version 2.0.1 of the API. The database needs no update after 2.0.0.

### Features

* The form of a device says which version of HyphenOS keeps parts of an hour
* **Hyphen Field:** connects without a code to a device that remembers this phone, which HyphenOS does since 0.1.7

### Fixes

* **Hyphen Field:** counts down the 30 seconds that Bluetooth gives for the code, and no longer shows the code of a connection that failed
* **Hyphen Field:** builds with pnpm, as its README says

## 2.0.0 (2026-12-30)

A new Command Center, by day and by night. It needs version 2.0.0 of the API. **Before you start it:**
make a backup of the database and run `npm run migrate`, see "Update an existing install" in the README.

### Changed for people who run an install

* `SIBLING_API_URL` has to be set. Pages call the API through Command Center
* `JWT_CLIENT_SECRET` has to be set, with the same value as in the API
* A new install starts with a setup page. Its code is in the log of the server
* A link to choose a password that was sent before the update doesn't work any more. Ask for a new one
* The image has exactly the packages of `pnpm-lock.yaml`
* The NGINX of the Compose file starts again: `container-stream.conf` had one `stream` too many
* The Compose file asks for NGINX 1.30.9 by its number, no longer for `stable`
* Pages have short headers, which proxies such as NGINX need
* Clear the old version's copies in Redis during the update, see step 5 in the README
* `PUBLIC_API_URL` is gone from the Compose file. It only ever counted while an image was built

### Features

* **Fleet:** a map with the health of every device, and the last 24 hours to play back
* **Devices:** a list with the site, the sensors and the main reading of each, to filter and sort. One page per device with readings, sensors, controls and forwarders. Commands show their outcome
* **Highlights:** say what a value means and where it comes from, for any device
* **Sites:** devices that belong together, with a time zone of their own
* **Device problems:** what needs someone, who takes it, and one email for what starts together
* **Users:** invite people, let them in, change their role and details, or block them
* **Your account:** day or night, times at the site, your own or UTC, and metric or US units
* **Messages:** everything the fleet sends, live, with search and pause
* **Flows:** draw what happens with the messages of your devices, with the new package `@xyflow/svelte`. The drawing saves itself, what is missing shows on the step that has it, and nothing runs until you publish it. You can go back to every published version
* **A flow to start from:** choose "Readings to Parabl", enter its two keys, try it on a real message and publish it. It can go to a Parabl on your own server too
* **Trying a flow:** choose a message that a device really sent and see what every step makes of it, while you draw. Nothing is sent
* **Flows, live:** how many messages went along every wire in the last hour, day or week, and where something is stuck
* **Answers:** see what another system said to the last messages. An answer can go on to a next step, or start another flow
* **Log:** a step that shows what comes through it, live and in a trial, with what code writes with `console.log`
* **Not delivered:** what still didn't arrive after several tries, with the reason. Send it again after you corrected the flow, or send the messages of a whole past period
* **Connections:** the systems that flows send to or ask. One message can go to several, and each is tried again by itself
* **Agents:** connect an assistant such as Claude over the Model Context Protocol. It works with the whole fleet or some sites. This adds the table `agent`
* **Agents sign in:** add the address of your install to the assistant, sign in to Hyphen and choose what it may do. A key, or a client ID with a secret, works too. This adds the tables `agent_program`, `agent_code` and `agent_token`. "Address of Command Center" in the settings has to be the one that people use, and a proxy has to pass on `/mcp`, `/oauth/` and `/.well-known/oauth-*`
* **Agents and devices:** an agent can ask a device for a variable and run functions, once an admin allows it. You say what each one may do, and which functions are safe, need approval or are not for agents. See what each agent did in the last 90 days, and stop all of them with one button
* **Hyphen Field:** a phone app for work next to a device, over Bluetooth and without a signal
* **Flashing:** firmware over the air or over USB, with what happens on the screen
* Sign-in with a code from an email, and people choose their own password
* Every page works with the keyboard, with a screen reader and on a phone
* Who signs in again after the session ended goes on with the same page, and it shows at once what came in meanwhile
* Carries on when Redis restarts

### Removed

* Pages, components and packages that nothing used

### [1.1.3](https://github.com/similie/hyphen-command-center/compare/v1.1.2...v1.1.3) (2026-01-03)

### [1.1.2](https://github.com/similie/hyphen-command-center/compare/v1.1.1...v1.1.2) (2025-11-12)


### Bug Fixes

* corrected forwarders loading ([56a90c1](https://github.com/similie/hyphen-command-center/commit/56a90c13af9db788078b107a7275411046aa742d))
* corrected page layout for differing roles ([e0f04d4](https://github.com/similie/hyphen-command-center/commit/e0f04d407b03679abf14514be2a27fbbcc2dae08))

### [1.1.1](https://github.com/similie/hyphen-command-center/compare/v1.1.0...v1.1.1) (2025-11-09)

## 1.1.0 (2025-11-09)


### Features

* basic functionality implemented ([59c989b](https://github.com/similie/hyphen-command-center/commit/59c989b694c122cbfb783039293044fb86c6a118))
* local device flashing and sensor management ([be5e8b4](https://github.com/similie/hyphen-command-center/commit/be5e8b4285c063bdde09d6d81c2b1bb7632b0446))


### Bug Fixes

* correct URL for device profile ([112e929](https://github.com/similie/hyphen-command-center/commit/112e929eb7a1f1aded83efae12ac2ecc53ffe5ba))
* corrected connection-type input ([88ed74c](https://github.com/similie/hyphen-command-center/commit/88ed74c4c0fd301b5d742aa5508c4728136e4922))
* selected the correct value for the device profiles ([5c64138](https://github.com/similie/hyphen-command-center/commit/5c6413866c3bbc4fd10d8f7dfd717b0dcf886f04))
