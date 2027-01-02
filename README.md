<img src="static/favicon.png" width="60px" alt="Hyphen" />

# Hyphen Command Center

See how your devices in the field are doing, ask them something, and keep them up to date.
Command Center is the web app of Hyphen, an open platform by [Similie](https://similie.com) for
fleets of devices that measure things: weather stations, water levels, or whatever you connect.

It works with the [Command Center API](https://github.com/similie/hyphen-command-center-api), which
talks to the devices.

![The fleet on a map, with the health of every device and the last 24 hours](static/platform-1200.jpg)

## What you can do with it

- **Fleet:** every device on a map, its health, and the last 24 hours to play back. A device with GPS finds its own place there when you ask it to
- **Devices:** what a device sends, over a day or back to its first reading, one value or two beside each other, its sensors, its settings, and commands with their outcome
- **Problems:** what is silent, low on battery or losing its signal, with one email for what starts together
- **Sites:** devices that belong together, with what they measure in one graph
- **Sensors and highlights:** you decide what the values of your devices mean. A highlight such as "Temperature" can come from `t` in one device profile and from `temp` in another
- **Firmware:** take the finished, signed one that is the same for every board of a kind, or build your own. Send it over the air, or write it over USB from the browser. Settings such as the WiFi of a site can change without new firmware.
  The settings of one device, such as the WiFi of its site, are kept for the next time
- **Forwarders:** pass measurements on to your own systems
- **Flows:** draw what happens with a message, and send it to one system or to several. See [Draw a flow](#draw-a-flow)
- **People:** invite them, and choose what each may do
- **Agents:** let an assistant such as Claude look at the fleet, answer questions about it and, where you allow it, run functions on devices. See [Connect an agent](#connect-an-agent)
- **Apps:** let a program of your own read the fleet, hear what happens and run functions, in TypeScript or over plain HTTP. See [Give a program a key](#give-a-program-a-key)
- **Public pages:** show what one device measures to people without an account, by a link or a printed code. See [Show a device to everybody](#show-a-device-to-everybody)
- **Hyphen Field:** a phone app for work next to a device, also without a signal. It stays signed in for a month and opens with your face or finger. See [`phone/`](phone/README.md)

![One device: its water level over the last 24 hours, where it is, and its battery and signal](.github/pictures/device.jpg)

Hyphen looks at the health of devices and shows what they send. It gives no alerts on measured values.

Night and day colours, times at the site or your own, and metric or US units: everyone chooses for
themselves.

### Who may do what

| Role | May |
| --- | --- |
| Admin | Everything, with the settings of the install |
| User manager | People, device profiles, forwarders, flows and highlights |
| Manager | Devices: change them, send commands, update firmware. Connect agents |
| Visitor | Look at everything about devices, change nothing |
| Guest | Nothing, until someone lets them in |

### Draw a flow

A flow takes a message from a device through steps, and on to other systems. You draw it, so you see where
everything goes.

![A flow: a message gets readable names, goes to one system, and to a second one when it is warm](.github/pictures/flow.jpg)

1. Under **Forwarders > Connections**, add the system that you send to: any web API, the message broker of
   your install, or Parabl. What signs in there is kept encrypted.
2. Under **Forwarders > Flows**, create a flow, empty or from a template such as "Readings to Parabl". Say
   which devices and messages it is for.
3. Add steps. Draw a second line from a step to send the same message to one more place.
4. Press **Try** and choose a message that a device really sent. You see what every step makes of it, and
   nothing is sent.
5. Press **Publish**. Until then nothing runs, and you can go back to every published version.

| Steps that | Are |
|---|---|
| Send | Send, to another system through a connection |
| Change data | Rename fields, Set values, Decode, Code (JavaScript) |
| Direct it | Condition, Several paths, For each, Only when changed, Wait, Pace, Collect |
| Look up | Ask a system, Remember |
| Debug | Log |

Then watch it under **Live**: what went along every line, what the other systems answered, and what came
through a **Log** step. An answer can go on to a next step, or start another flow.

- **Every system is tried again by itself.** When one is down, the others still get their messages.
- **What didn't arrive** is on one list with the reason, and stays there for 30 days. Send it again after you
  corrected the flow.
- **Messages of the past** can go through a flow too, for a day that it missed or from before you made it.
- **No orders to devices, and no alerts.** A flow only passes on what devices send.

A service with a web API needs one JSON file to become a connection of its own, and no code. See
[Add a service that flows can use](https://github.com/similie/hyphen-command-center-api/blob/main/docs/connections.md).

The older forwarders still work beside flows.

### Connect an agent

Command Center speaks the [Model Context Protocol](https://modelcontextprotocol.io), so assistants such
as Claude can work with it.

1. Add the address of your install, `https://hyphen.example.org/mcp`, to the assistant, as an MCP server or
   connector. For Claude Code:

   ```bash
   claude mcp add --transport http hyphen https://hyphen.example.org/mcp
   claude mcp login hyphen
   ```

2. The assistant opens Hyphen. Sign in, and look at the address it goes back to: a program chooses its own
   name.
3. Say what it may do, give it the whole fleet or some sites, and say for how long. Then let it in.

Then ask it something, such as "which devices are offline, and since when?" or "where did it rain in the
last hour?". It finds devices, their latest values, what they sent and what was sent to them.

Two other ways in are on the page **Agents**, under **Connect an agent**:

- **With a key,** for a program that can't open a page to ask you. It sends the key with every question, as
  `Authorization: Bearer <key>`. You see the key once.
- **With a client ID,** for a program that asks for a client ID and a secret. Fill in the address that this
  program goes back to.

#### Let it use devices

An agent reaches no device until an admin turns on **Agents can reach devices** on the same page. Then:

| The agent may | It can |
|---|---|
| Only look | Read what Hyphen knows, and ask a device for a variable |
| Run safe functions | Also run the functions that somebody marked as safe |
| Run every function | Also run those that need approval, such as a restart |

Under **Profiles > Functions** you say for each function whether it is *safe*, *needs approval* or is *not for
agents*. Until you do, it needs approval. Functions with a secret, or that another page takes care of, are
never for agents.

- **Approval is up to the program.** Hyphen labels each tool in the way of the protocol, so that Claude and
  others ask a person first. It can't check that they do. Only allow every function to a program that you
  trust with it.
- **One device at a time,** and by default 10 orders and 60 questions in a minute for each agent.
- **Nothing late by accident.** Nothing is sent to a device that is offline, unless the agent asks to wait,
  for a day at most.
- **You see what it did.** The history of a device names the agent, and **What it did** shows the last 90 days
  of each one.
- **Stop all agents** is there for everyone who can connect one. Only an admin lets them in again.

An agent can be wrong, slow or offline. What must never go wrong, such as a pump that runs dry, belongs in
the device itself.

#### Whose it is

An agent acts for the person who connected it. It stops when somebody ends it on that page, when its time
runs out, when that person is no longer a manager, or when Hyphen is removed in the assistant. What it reads
goes to the company behind the assistant, so choose one that you trust with your data.

#### For who runs the install

- **Address of Command Center** in the settings has to be the address that people use, with `https://`.
  Programs sign in at that address and at no other.
- An assistant that runs somewhere else, such as claude.ai, has to reach that address from the internet. One
  on your own computer, such as Claude Code, only has to reach it from there.
- A proxy in front has to pass on `/mcp`, `/oauth/` and `/.well-known/oauth-*`.
- Programs sign in with OAuth 2.1 and PKCE, and ask for their client ID by themselves. They go back to an
  `https://` address or to the same computer. Access lasts an hour, and the program renews it.

### Give a program a key

A program of your own, such as one that keeps every reading in its own database, comes in with a key:

1. As an admin, open **Agents > Apps** and press **Add an app**. Say whether it only reads or also
   runs functions, whether it may see the whole fleet or some sites, and how long the key works.
2. Copy the key into the environment of the program. Nobody can read it again.
3. Use it with the [SDK for TypeScript and JavaScript](https://github.com/similie/command-center-sdk), or send it
   as `Authorization: Bearer <key>` to `https://hyphen.example.org/api/apps/v1/`.

It reads sites, devices, their values with the names and units that you gave them, everything they sent, and
problems. It can also listen: a moment after a device measured something, went silent or came back, or a problem
started or ended, the program hears of it. When the program was away for a while, it first gets what it missed, up
to 30 days back. It never changes what you set up, and it never sees people, settings or passwords.

It can ask a device for a variable. An app that also runs functions can switch things in the field, day and night,
and it asks nobody first:

- What is *not for agents* under **Profiles > Functions** is closed for apps too. A function that needs approval isn't.
- A device that is offline gets nothing, unless the program says how much later it may still be.
- The history of a device shows which app gave an order.
- When you pause an app, end it or let it do less, what still waits for a device is canceled.

A program that listens keeps a request open for up to 25 seconds. A proxy in front has to allow that, as most do.

Unlike an agent, an app belongs to the install and not to a person. Its key goes on working when the admin who
made it leaves, until somebody ends it. On the same page an admin can also pause an app, or all of them at once.

### Show a device to everybody

People who live beside a device can see what it measures, without an account. No device has such a page until an
admin makes one:

1. On the page of the device, under **Public page**, press **Make a public page**.
2. Give it a title and a text in the language of the people who read it, and choose the values. Each can have another name there.
3. Save it, and give people the link. **Print a code** gives you a code to put up where the device is.

The page shows the last values, when the device was last heard, and graphs for a day, a week, a month and a year.
It is made for a phone with a slow connection, and asks for new values every minute while somebody looks at it.

- Everybody with the link can read the page. It asks search engines to leave it out, but a link can be passed on.
- It never shows keys, settings, notes, the identity of the device, its place on the map, its messages or who works with it.
  Its times do tell the time zone. What you write in the title and the text is for everybody too.
- When you close the page, its link opens nothing. It works again when you open the page again, so a printed code stays good.
- **Make a new link** ends the one before for good, with every code that was printed with it.

## How the parts fit together

```mermaid
flowchart TD
  People["People, in a browser"] <--> CC["Command Center (this repository)"]
  Phone["Hyphen Field, on a phone"] <--> CC
  Agents["Agents, such as Claude"] <--> CC
  Apps["Your own programs, through the SDK"] <--> CC
  CC <--> API["Command Center API"]
  API <--> MQTT["AWS IoT Core"]
  MQTT <--> Devices["Devices with HyphenOS or Hyphen Connect"]
  Phone <-. Bluetooth .-> Devices
  API --> Others["Your own systems, through forwarders and flows"]
  CC --- DB[("PostgreSQL and Redis")]
  API --- DB
```

Pages never call the API directly. They call `/api/v2/` on Command Center, which adds who is signed
in and passes the call on. Devices do use the address of the API, to download firmware.

## Run it

You need Docker. The Compose file in this repository starts Command Center, the API, PostgreSQL
(TimescaleDB), Redis and NGINX.

1. Make a file `.env` next to `docker-compose.yml`:

   ```bash
   # The same value for both services: openssl rand -hex 32
   JWT_CLIENT_SECRET=
   # Protects saved forwarder secrets, exactly 32 characters: openssl rand -hex 16
   ENV_SECRET_KEY=
   # Letters and numbers only: openssl rand -hex 24
   DB_PASSWORD=
   # Sends email with Amazon SES
   AWS_ACCESS_KEY_ID=
   AWS_SECRET_ACCESS_KEY=
   # Talks to devices with AWS IoT Core, see the README of the API
   AWS_REGION=
   AWS_ACCESS_KEY_ID_API=
   AWS_SECRET_ACCESS_KEY_API=
   MQTT_IOT_ENDPOINT=
   MQTT_IOT_PORT=8883
   SYSTEM_IDENTITY_NAME=CommandCenter
   ```

2. Change `DEFAULT_EMAIL_ADDRESS` and `TZ` in `docker-compose.yml` to your own.
3. Start it: `docker compose up -d`
4. Find the setup code: `docker compose logs hyphen | grep "Setup code"`
5. Open the install, on port 4173. As long as nobody is there, every page leads to the setup. Fill
   in the code, your name, email, username and password, and the name and address of the install.
   You are its admin then, and the setup is closed for good.
6. Under Settings, fill in the address where devices reach the API, such as
   `https://hyphen.example.org:1612/api/v2/`. They download their firmware there.

The Compose file expects https in front of port 4173. To try it without, set `SECURE_HOST=false`.

There is a new code every time the server starts, so use the last one. An install that already has
people never shows the setup.

### Settings

| Setting | What it is |
| --- | --- |
| `DATABASE_URL` | The PostgreSQL database of Command Center. The API has one of its own |
| `REDIS_CONFIG_URL` | The same Redis and the same database number as the API |
| `JWT_CLIENT_SECRET` | The same as in the API, or nobody can sign in |
| `SIBLING_API_URL` | Where Command Center itself reaches the API. Pages don't work without it |
| `PUBLIC_API_URL` | Only counts while you build your own image, and may be empty. Used when `SIBLING_API_URL` isn't set |
| `SECURE_HOST` | `true` when people open the install with https |
| `DEFAULT_EMAIL_ADDRESS` | Who emails come from |
| `OPT_EXPIRE_IN_MINUTES` | Optional. How long an emailed code works |
| `PUBLIC_GA_TRACKING_ID` | Optional, for Google Analytics. Needed when you build, and may be empty |

The rest is in the app, under Settings.

## Update an existing install

Version 2 needs version 2 of the API. Do the API first.

1. Stop both services and make a backup of both databases: `hyphen` and `hyphen_api`.
2. Get the new images: `docker compose pull hyphen hyphen-command-center-api`
3. Update the tables of the API. The first line only shows what will happen:

   ```bash
   docker compose run --rm hyphen-command-center-api npm run migrate -- --show
   docker compose run --rm hyphen-command-center-api npm run migrate
   ```

4. Update the tables of Command Center: `docker compose run --rm hyphen pnpm run migrate`.
   It asks before it removes or renames anything. Version 2 needs neither, so say no and look into it.
5. Clear the copies of settings and devices that the old version keeps in Redis for up to a day.
   The new version makes its own from the database:

   ```bash
   docker compose exec redis sh -c 'for p in "device:*" "siteConfig:*" "publicRoutes:*"; do redis-cli -n 1 --scan --pattern "$p" | xargs -r redis-cli -n 1 del; done'
   ```

   `-n 1` is the number at the end of `REDIS_CONFIG_URL`.
6. Start both: `docker compose up -d`

NGINX has a fixed version in the Compose file. Look at its
[security advisories](https://nginx.org/en/security_advisories.html) now and then, and raise it.

Our own images are called `latest` in the Compose file, so a restart can bring a new version. To choose
the moment yourself, write a version there, such as `similie/hyphen-command-center:2.4.1`.

## Work on it

You need Node.js 24, pnpm, and a running API, PostgreSQL and Redis.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm check      # types
pnpm build
```

```bash
node test/run.mjs                      # every test
node test/run.mjs test/smoke.test.mjs  # one file
```

The tests need Docker and start a PostgreSQL and Redis of their own. Email is a stand-in, so nothing
is sent. They refuse to run in a folder with a `.env`.

| Folder | What is in it |
| --- | --- |
| `src/routes` | Pages, and the addresses under `/api` |
| `src/components/ui` | The building blocks: buttons, fields, tables, dialogs. See them at `/design` |
| `src/lib` | The rules, without a page: units, times, roles, problems, highlights |
| `src/lib/server` | The database, sessions, email |
| `phone` | Hyphen Field, the phone app |
| `test` | The tests |

All words on the screen go through `svelte-i18n`, with the English text as the key.

Built with [SvelteKit](https://svelte.dev/docs/kit), [Tailwind](https://tailwindcss.com),
[Drizzle](https://orm.drizzle.team), [MapLibre](https://maplibre.org) and
[Socket.IO](https://socket.io).

## Related projects

| Project | What it is |
| --- | --- |
| [Command Center API](https://github.com/similie/hyphen-command-center-api) | Talks to devices, builds firmware, keeps what devices send |
| [Command Center SDK](https://github.com/similie/command-center-sdk) | For programs of your own that read the fleet |
| [HyphenOS](https://github.com/similie/hyphen-os) | The firmware we use for our own stations |
| [Hyphen Connect](https://github.com/similie/hyphen-connect) | The library that connects an ESP32 to Hyphen |
| [Hyphen Elemental](https://github.com/similie/hyphen-elemental) | The boards we designed for HyphenOS |
| [Ellipsies](https://github.com/similie/ellipsies) | The framework under the API |

## Contributing

Fork the repository, make a branch, and open a pull request that says what you changed. New
behaviour needs a test.

## License

GNU General Public License v3, with additional terms for commercial use. Community and nonprofit
use is open and encouraged. For commercial or for-profit use, hosted services or derived works, you
need a commercial license: [licensing@similie.org](mailto:licensing@similie.org). See
[`LICENSE.md`](LICENSE.md).

© 2025–2027 [Similie](https://similie.com), [info@similie.org](mailto:info@similie.org)
