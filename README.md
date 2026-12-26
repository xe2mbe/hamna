<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-completo-oscuro.svg">
    <img src="docs/logo/logo-completo.svg" width="420" alt="HAMNA — HAM Net Automation">
  </picture>
</p>

<p align="center"><a href="#english"><b>🇺🇸 English</b></a> · <a href="#espanol"><b>🇲🇽 Español</b></a></p>

<a name="english"></a>

# HAMNA — HAM Net Automation

> Amateur radio has always stood out for the creativity and innovation of its operators.
> In that spirit HAMNA (HAM Net Automation) was born: a project to make broadcasts from amateur
> radio stations easier and more modern, especially bulletins and other recurring content that
> is recorded or prepared in advance.

## What does HAMNA mean?

**HAM** (amateur radio) + **N**et + **A**utomation. A *net* is an on-air gathering of hams at a set time, run by a net control station. HAMNA takes care of the part that can be prepared ahead of time —bulletins, announcements, recorded programs— so it goes on the air by itself, on time, and respecting the repeaters.

## How it started

HAMNA was born in December 2024 at the **Radio Club Guadiana A.C.** (Durango, Mexico) to broadcast the **Sunday Bulletin of the Federación Mexicana de Radio Experimentadores (FMRE)**. Every Sunday an operator had to stay live at the station to air content that, most of the time, had been prepared in advance. When work or personal commitments got in the way, the bulletin simply didn't go out: it was hard for other operators to step in, either because they didn't have the material or because they lacked experience running the broadcast and timing the pauses for the repeaters to drop. HAMNA automated that part: the material goes on the air by itself, on time, and the operator is free. All that's left is taking check-ins, which any operator can do.

- **The first version (December 2024)** was a Python script. The opening and closing messages, transmit and pause times, the pre-pause alert and the rewind on resume were set in the code or in a YAML file. PTT was physical: a GPIO pin (17) on the AllStar node's Raspberry Pi.
- **HAMNA Desktop (2026)** turned it into an application with a user interface: events built from sections, synthetic voice (Azure), audio leveling, automatic pauses and a weekly schedule. It lives at [xe2mbe/hamna_desktop](https://github.com/xe2mbe/hamna_desktop).
- **HAMNA Web (November 2026)** —this repository— moves all of that **into the node itself**, with no PC running: it's managed from the browser, transmits directly through AllStarLink or IRLP, and can be shared with the club members, each with their own user.

The same words it was born with still go on the air: *«Les recordamos que esta es una transmisión automatizada mediante la aplicación HAMNA, desarrollada por el Radio Club Guadiana A.C.»* ("We remind you that this is an automated broadcast made with HAMNA, developed by Radio Club Guadiana A.C.")

---

## HAMNA Web

HAMNA Web runs **inside the node** (AllStarLink 3, HamVOIP, ASL2 or IRLP) and automates bulletins, nets and programs: from the browser you upload audio or type text, build events, schedule them, and the node transmits them by itself, with automatic pauses to respect the repeaters' timeout timers. No PC needs to be on.

**Contents:** [Screenshots](#screenshots) · [What it does](#what-it-does) · [Requirements](#requirements) · [Installation](#installation) · [Updating](#updating) · [First steps](#first-steps) · [The page](#the-page) · [Scheduling and time zones](#scheduling-and-time-zones) · [Short announcements](#short-announcements) · [Times from another time zone](#times-from-another-time-zone) · [Pronunciation dictionary](#pronunciation-dictionary) · [Sections and audio](#sections-and-audio) · [How it goes on the air](#how-it-goes-on-the-air) · [Automatic pauses](#automatic-pauses) · [Node dashboard](#node-dashboard) · [Live listening](#live-listening) · [Recordings](#recordings) · [Syncing events between nodes](#syncing-events-between-nodes) · [Nodes panel](#nodes-panel) · [Telegram alerts](#telegram-alerts) · [Telegram bot](#telegram-bot) · [Backups](#backups) · [Equipment health and diagnostics](#equipment-health-and-diagnostics) · [Users and security](#users-and-security) · [Cron](#cron) · [Files](#files) · [Common problems](#common-problems) · [Development](#development)

### Screenshots

Taken from the Radio Club Guadiana hub **299081** (the page is shown in Spanish; each user can switch it to English).

<p align="center"><img src="docs/img/pc-programacion.png?v=1.32.0" width="900" alt="Schedule: events with the node time, the source time and their broadcast number"></p>

| Events and their sections | Sections grouped by event |
|---|---|
| <img src="docs/img/pc-eventos.png?v=1.32.0" alt="Event detail with its sections in order"> | <img src="docs/img/pc-secciones.png?v=1.32.0" alt="Sections by event, including the ones renewed every broadcast"> |

| Dashboard | Nodes panel (hub) |
|---|---|
| <img src="docs/img/pc-conexiones.png?v=1.32.0" alt="Connections: nodes linked right now"> | <img src="docs/img/pc-nodos.png?v=1.32.0" alt="Cards for the nodes reporting to the hub"> |

<p align="center"><img src="docs/img/pc-respaldo.png?v=1.32.0" width="900" alt="Automatic backup to another node and to the cloud"></p>

**On a phone** — schedule, menu and nodes panel:

<p align="center"><img src="docs/img/celular.png?v=1.32.0" width="900" alt="HAMNA Web on a phone"></p>

### What it does

- **Events built from sections**: audio files (MP3, WAV, OGG, FLAC…), text read with synthetic voice (Azure, Google Cloud, ElevenLabs, Piper or eSpeak, with automatic fallback between engines) and sounds, in any order you want.
- **Scheduling**: once, daily, weekly or Monday to Friday, **in the program's time zone** (it follows that zone's daylight saving changes by itself), with **automatic numbering** of the broadcasts.
- Scheduled short **announcements** (text → voice, uploaded or recorded audio) that go out on their own when the channel is clear.
- **Automatic transmission** through AllStarLink or IRLP, with an even audio level (-18 LUFS) and automatic pauses for the repeaters.
- **Automatic connections** before and after each event, and a **Dashboard** tab to see and control the node live with your HAMNA user: on ASL its links, favorites and a node search, on IRLP it replaces IRLPvCON (favorites, enable/disable, DTMF, AUX and log).
- **Listen to the node live** from the page (computer or phone), no plugins, on ASL and IRLP, and **record** what you hear (e.g. the check-ins) to MP3.
- **Sync between nodes**: another HAMNA (for example, one rebroadcasting in another city) pulls the sections and audio of an event by itself, every week.
- **Nodes panel** on the hub: one card for each of the club's HAMNA nodes with its status, health and last backup.
- **Telegram**: alerts and a **bot** to check status, transmit, record and let contributors send their audio.
- **Backups**: downloadable and automatic (to another node, to Google Drive / OneDrive or via Telegram), and restore from the page.
- **Users with roles** (including **Contributor**, who only uploads the audio of their own sections), profile with photo, per-user language (English or Spanish), light or dark theme and station logo.
- **Equipment monitor and health** (CPU, RAM, disk, temperature, SD card, undervoltage), **Check this node** and **update notices** from GitHub.
- Lightweight: no Python packages, designed for a Raspberry Pi.

### Requirements

| | ASL3 (Debian 12/13) | HamVOIP | IRLP |
|---|---|---|---|
| Python | 3.5 or newer (comes with the system) | 3.5 (comes with the system) | 3.5 or newer |
| Audio | `ffmpeg` (the installer installs it) | `sox` and `mpg123` (already there; pacman is not touched) | `ffmpeg` and `alsa-utils` |
| Voice | Azure, Google, ElevenLabs, Piper (`asl3-tts`) or eSpeak | Azure, Google or ElevenLabs | Azure, Google, ElevenLabs or eSpeak |
| Page at `/hamna/` | Apache (Allmon3 / AllScan) | httpd (Supermon / Allmon2) | — (port 8090) |

### Installation

On the node, as root (or with `sudo`):

```bash
curl -sL https://raw.githubusercontent.com/xe2mbe/hamna/main/update.sh | sudo bash
```

(On HamVOIP, without `sudo`.) It installs the **latest published release**. If you'd rather review the files first, download the release package from the GitHub *Releases/Tags* page, unpack it and run `sudo bash install.sh`.

The installer:

1. Detects whether the node is **AllStarLink 3**, **HamVOIP**, ASL2 or **IRLP**, and the node number.
2. On Debian/Raspbian it installs `ffmpeg` and `espeak-ng` with apt (if the node has `asl3-tts`, it doesn't install `espeak-ng`: they conflict). On HamVOIP it **doesn't touch pacman**.
3. Copies the program to `/opt/hamna-web`. Data goes to `/var/lib/hamna`.
4. Creates the `admin` user and asks for its password (with no terminal, it generates one and shows it).
5. If the node has Apache, it publishes the page at **`https://NODE-IP/hamna/`** (HamVOIP: `http://`), on the same port as Allmon/AllScan/Supermon: no extra port needs to be opened.
6. Creates the `hamna-web` service. With Apache, the service listens **only inside the node** (127.0.0.1:8090) and port 8090 is closed in the firewall: everything goes through `/hamna/`, with the password encrypted. Without Apache (e.g. IRLP), it's at `http://NODE-IP:8090` and that port is opened in the firewall.
7. Creates the `sudo` rules so the page can view/edit cron (see [Cron](#cron)).

`install.sh` options:

| Option | What for |
|---|---|
| `--type asl\|irlp` | Force the node type (normally detected) |
| `--node 12345` | ASL node number or IRLP stationid |
| `--port 8090` | Internal port of the page |
| `--password PASS` | Password for the `admin` user, without asking |
| `--no-packages` | Don't install anything with apt |
| `--no-cron` | Don't give the page permission over cron |
| `--no-apache` | Don't publish `/hamna/` in Apache |
| `--listen-all` | Keep 8090 open to the network even with Apache |
| `--force` | Install even if something is on the air or being prepared |

The older Spanish options (`--tipo`, `--nodo`, `--puerto`, `--sin-paquetes`, `--sin-cron`) still work.

### Updating

```bash
sudo /opt/hamna-web/update.sh
```

On HamVOIP, without `sudo` (you're already root). On nodes with a version older than 1.6.5, use the [Installation](#installation) command.

The updater installs the **latest published release** (the newest `vX.Y.Z` tag in the repository), not whatever was last pushed to `main`: changes under test don't reach the nodes until a release is published. Options: `--version v1.7.0` to install a specific version (also to go back to an older one) and `--branch main` to try the latest unpublished code. It then runs that version's `install.sh`, which:

- **refuses to install if something is on the air or preparing audio** (so it never cuts a broadcast);
- first backs up the data and the program to `/var/backups/hamna/` (keeps the last 5);
- keeps events, audio, users, settings and schedule.

On the page, the version tag next to "HAMNA Web" turns **green** when you're up to date and **amber** when there's a new version; **Settings → System → Updates** shows the changes and the command to install it. GitHub is only queried for administrators, and the answer is cached for 6 hours.

| Task | Command |
|---|---|
| Change a user's password | `sudo hamna-web-passwd USER` (asks for it without showing it and signs out their sessions) |
| Recover access | `sudo hamna-web-passwd admin` (if `admin` doesn't exist, it's created as administrator) |
| Create another administrator from the terminal | `sudo hamna-web-passwd --create USER` |
| View the log | `journalctl -u hamna-web -f` (or `/var/lib/hamna/hamna.log`) |
| Restart | `sudo systemctl restart hamna-web` |
| Uninstall | `sudo /opt/hamna-web/uninstall.sh` (add `--delete-data` to delete the data too) |

### First steps

1. Open `https://NODE-IP/hamna/` and sign in as `admin`.
2. **Settings → Node**: check the node number and the playback mode (see [How it goes on the air](#how-it-goes-on-the-air)), and upload your station logo. Try a test transmission.
3. **Settings → Voice**: choose the voice engine (Azure needs a key and region; Google and ElevenLabs, their API key).
4. **Settings → Users**: create a user for each club member with their role.
5. **Sections**: upload audio or type text.
6. **Events**: create an event, add sections and put them in order.
7. **Schedule**: schedule the event with its time and time zone.

### The page

- **Sidebar** with the tabs, the equipment monitor, your user and the node's clock. It hides with the ‹ arrow (and comes back with ☰); on a phone it's a menu that slides in from the left. Next to the name, color tags show the node number and the detected type: ASL3/ASL (blue), HamVOIP (orange) and IRLP (purple).
- **My profile** (click your photo or name): photo, name, language, password and open sessions. The photo is shrunk in the browser before uploading.
- **Per-user language**: English (default) or Spanish, in **My profile**; the sign-in screen has its own selector. What goes on the air (voices, dates) stays in Spanish.
- **Light or dark theme** (moon button), remembered by each browser.
- **Station logo** (Settings → Node): shown in the sidebar, on the sign-in screen and in the browser tab. The browser shrinks it before uploading.
- **On-air bar**: status, current section, **time remaining / duration** of the section and the event, and controls (pause, skip wait, next, stop, log).
- **Equipment monitor**: CPU, RAM, disk, temperature (not available on HamVOIP), load, network and uptime. With the menu hidden, the top bar shows CPU and temperature.
- **Resource use**: the page polls the status every 1 s only while something is on the air, every 5 s when idle, and not at all when the tab is hidden. The monitor comes in that same request (reading it takes ~4 ms on a Pi 3).

### Scheduling and time zones

- Each scheduled event has its own **time zone**: the time and day are taken in that zone and HAMNA converts them to the node's time **for each date**. If the program comes from San Antonio (America/Chicago) or Tijuana, the event shifts by itself when that zone changes to or from daylight saving time. Without a zone, the node's time is used.
- In the zone list each zone shows its UTC offset (e.g. *US Central (UTC−6, summer UTC−5)*), and the UTC time is shown next to the time field.
- The card shows the **node time** in large type with its zone (*19:00 · CDMX/Monterrey*), the source time below it (*Broadcast from: 17:00 Tijuana*), and warns about the next daylight saving change (*"From 17 Mar 2027 it will be at 18:00 (Daylight Time)"*).
- The **Next event** strip with the countdown sits above the card of the upcoming event.
- **Days off and end date** (for repeating schedules): *Not on air on these days* takes a list of dates (Christmas, New Year, a contest…) when it doesn't go out even if the repetition says it should, and *Until* is the last day of the series. Neither counts for the automatic numbering, and the card shows the upcoming days off crossed out (*Not on air: ~~24 Dec~~ · ~~25 Dec~~*) and *Until 30 Jun 2027*. The connections, the check 30 minutes before and the Telegram alerts skip those days too.
- **🚫 Node days off** (Programación → *Edit* next to *Node days off*): dates when **no event** goes out, including the ones scheduled *once*. They don't count for the numbering and show up crossed out on the cards. Only events: announcements and the alerts source still go out (an announcement tied to an event, *N min before*, doesn't, because the event doesn't happen). Add the dates **before** they come: a past date also changes the automatic numbering of every series that went out that day.
- Each card's **timeline** shows the event's connections and the users' cron jobs (root, asterisk, IRLP) that fall nearby; the system ones (`/etc/cron.d`) are only shown in the Cron tab.
- An event's audio is prepared (converted and leveled) **as soon as** you add sections or save the schedule, and again 20 minutes before air time.
- Variables for voice texts: `{fecha}`, `{fecha_larga}`, `{hora}`, `{dia}`, `{saludo}` (buenos días / buenas tardes / buenas noches), `{despedida}` (buen día / buena tarde / buena noche), `{evento}`, `{numero}`, `{emision}`, `{emision_anio}`, `{anio}`, `{num_secciones}`, `{duracion_total}`, `{dur_contabilizable}`, `{titulo}`, `{descripcion}`, `{pausa_cada}`, `{pausa_duracion}`, `{pausa_alerta}`, `{nodo}`. Voice sections with "Regenerate before transmitting" are generated again right before going on the air.
- **Automatic numbering** (event detail): `{emision_anio}` counts the event's scheduled dates in the year (the 46th Sunday is #46) and restarts every January 1; `{emision}` is the global number based on "the broadcast on day R is #N". Numbers come from the calendar, not from a counter: a test, a restart or restoring a backup doesn't move them. The number advances when the day's broadcast ends (time + duration + 30 min), so a Saturday test already says Sunday's number. It's shown on the Schedule cards.

> On HamVOIP the system's time zone database is from 2016: US zones work fine, but central Mexico zones still think there's daylight saving time. Use "Node time" there for Mexican programs.

### Short announcements

**Schedule → Announcements** (next to **Events**): short announcements (60 s by default; up to 170 s in Settings → Voice) that the node transmits on its own.

- **What it says**: text read by the voice of Settings → Voice (with `{hora}`, `{dia}`, `{fecha}`, `{fecha_larga}`, `{saludo}`, `{despedida}`, `{nodo}`; if the text has variables the voice is generated again right before it goes out), an uploaded audio file, or a recording made from the page (needs https). Uploads and recordings are converted in the browser.
- **When**: at given times on the chosen days, every N minutes within a time window, just once, or **N minutes before an event** (it follows the event's time, time zone and pauses); optionally only between two dates.
- **RF or RF + Net per time slot**: in «At these times» each time has two checkboxes, 📻 RF (always on: AllStar can't send audio only to the linked nodes) and 🌐 Net (e.g. 09:00 and 13:00 RF only, 20:50 to the whole network). The card shows it at a glance: *🌐 Net only 20:50*. «Transmit now» asks where it goes this time.
- **Where**: only this node's radio (`localplay`, or IRLP local) or also the linked nodes / reflector (`playback`, or IRLP network).
- **It never interrupts**: it waits for the channel to be quiet (nobody receiving, transmitting or talking through a link, and no HAMNA event on the air) for 3 s; if the channel doesn't clear in 5 min, that slot is skipped and logged. An event that starts while an announcement is playing waits for it to finish.
- Each card has ▶ Listen, 📡 Transmit now, pause/activate, edit and delete, plus the next slot and the last result; the **announcement log** shows what went out, what was skipped and why. Administrators and operators create them; read-only users see them.
- **🌐 From an address** (administrators only): the text is downloaded from an `https://` address right before it goes out, with the channel already clear, and gets the variables and the pronunciation dictionary. If the server answers `204`, or the `X-HAMNA-Vence` header (ISO 8601 UTC) has passed, it doesn't go out that day and it's logged as *no content*. If it fails (another code, timeout, TLS, HTML…) it says the fallback text or it's skipped, as chosen. A text longer than the maximum length is split into parts **only between paragraphs** (separated by a blank line), waiting between parts for the node to unkey and the channel to clear, so the TOT starts over. Limits: 10 s, 16 KB, up to 3 redirects (all https), `User-Agent: HAMNA/<version>`, verified certificate. Addresses on the local network or the node itself are refused; Settings → Voice can limit them to some domains and give a certificate file for old devices. **🔎 Test the address** shows the text as received and as it will be said, and **▶ Test with voice** plays it with its parts.
- **🌐 In event sections too**: a voice section can take its text from an address (section editor → *🌐 Text from an address*, administrators only). It's downloaded right before that section, with the event already on air; the section's text is the fallback; with `204` or an expired `X-HAMNA-Vence` the section is skipped that day. Sections have no length limit (the automatic pauses apply as usual). 20 min before the event the address is tested and a failure is reported by Telegram.
- **📣 Alerts feed** (an administrator turns it on and sets the address and how often it's checked in Settings → Voice → *Alerts feed*; the voice and how far the alerts reach are in **Schedule → 📣 Alerts**): HAMNA checks an `https://` address every 1 to 60 minutes (in its own thread: a slow server never delays events or announcements) with a list of short alerts already written for the voice, in JSON: `{"version": 1, "avisos": [{"id", "texto", "vence", "destino", "tipo", "repetir": {"veces", "cada_min"}}], "tipos": [{"id", "nombre"}]}`. Each new alert (an `id` not said yet) goes through the announcements queue: it waits for the channel to clear, never interrupts an event, and a long alert goes out in parts that fit the node's TOT (like *From an address*). `repetir` says how many times and how often (default once), after `vence` (ISO 8601 UTC) it no longer goes out, and `destino` is `red` or `local`, but the setting here is the cap: if Settings says *this node only*, every alert stays local. An empty list or a `204` is normal: nothing to say. An alert counts as said once it actually went on the air (if it was skipped because the channel was busy, it goes out on the next round). What was said is kept in `avisos_estado.json` (it survives a restart) and forgotten when the alert expires. Same safety as *From an address* (https only, no local network, allowed domains, 10 s, 64 KB). **Test the feed** shows the valid alerts, the discarded ones with the reason, and how many times each was said, without transmitting.
- **📣 Schedule → Alerts**: the alerts feed seen from the schedule. Anyone with *Read only* sees whether it's on, when it was last checked and the last alerts (went out, skipped because the channel was busy, or failed). An operator chooses the alerts' own voice (voice, style, speed and pitch, as in an announcement; empty = the one in Settings), listens to it, sets how far they reach (RF + Net or RF only) and can *Test the feed* with the saved address. If the list sends a `tipo` with each alert (optional: `a-z`, `0-9`, `_` and `-`, e.g. `satelites`), each type that arrives is remembered (up to 20) and under *For* it can get its own voice; a type without one uses the voice for all alerts. The optional `tipos` catalog (`[{"id", "nombre"}]`) lists the types the server can send with a display name: with it, HAMNA knows them all from the first check and shows *Space weather (espacial)* instead of the bare id. Turning the feed on, its address and how often it's checked stay with the administrator in Settings; everyone else only sees the server's name, because the address can carry a key.
- **📄 Load .txt** fills the text from a file on your computer (UTF-8 or the old Notepad's Windows-1252); a blank line is a short pause. The editor counts the characters against the limit.
- **🎙 Voice per announcement** (Azure): a different voice, style, speed and pitch for each one, with ▶ Listen; empty = the one in Settings → Voice. If that voice ever fails, it goes out with the one in Settings and it's noted in the log.
- **⬇ Download** the audio of each announcement (the 8 kHz WAV that goes on air).
- **Limits** in Settings → Voice: maximum length (30–170 s, default 60) and maximum characters (200–4000, default 2000). It shows the node's TOT (`totime` in rpt.conf) and warns if an announcement that long would be cut; check the TOT of the linked nodes too.
- They're included in backups.

### Times from another time zone

A net at "9 pm Chicago time" is 9 pm here in winter and 8 pm in summer. Instead of writing the time, insert it with **🕗 Time in another zone** (next to the variables): choose the time there, the zone and how to say it. The text gets `{hora 21:00 America/Chicago}` and the voice says the right local time on the day it goes out: «9 de la noche» now, «8 de la noche» after the US changes to daylight saving time, without touching the text.

- **📅 Time of an event**: `{hora_evento Red de los martes}` says the time of that event's next broadcast, taken from its schedule (with its time zone): if you change the event's time, the text follows.

- Formats: words («9 de la noche», the default), `| 24h` («21:00») or `| 12h` («9 pm»).
- In the editor these times are highlighted in green and below it says what they'll say today; a wrong one is flagged with ⚠ (and isn't read).
- The voice is generated at air time: announcements already do it, and in sections using these times «Regenerate right before transmitting» is turned on by itself.
- The pronunciation dictionary isn't applied inside the token (the time is calculated first).

### Pronunciation dictionary

**Settings → Voice → Pronunciation dictionary**: a table of *Written* → *How it's said* (e.g. `WSPR → uísper`, `ON4KST → o ene cuatro ka ese te`). It's applied to everything the voice says (sections, announcements and tests), with any voice engine, right before the text goes to the engine and after the variables; what's written doesn't change.

- Whole words only (`FT8` changes in "(FT8)," but not inside `FT8CALL`); longest terms first (`FT8 DX` before `FT8`); one single pass.
- Exact case by default; tick **Aa** on a term to ignore case.
- ▶ on each row plays just that term; **Try a text** shows what the voice gets and plays it, even before saving.
- **Paste list** takes one term per line (`WSPR = uísper`, add `| Aa` to ignore case) and shows what's new, what changes and which lines it didn't understand; **Copy list** gives the same format to share it.
- When you save, the stored voices that use a changed term (TTS sections and announcements) are generated again in the background. Up to 500 terms; it's included in backups.

### Sections and audio

- **The sections are the library** (it used to be a separate tab, Schedule → Library, in v1.54; what was there became unused sections on its own). A section can be in several events or in none.
- **Voice per section** (voice sections, Azure): voice, style, speed and pitch, with ▶ Listen; if it ever fails when regenerating, it goes out with the one in Settings. **📄 Load .txt** in the editor; **📄 Load several .txt** in the view creates one voice section per file (up to 20). In audio sections, **⏺ Or record here** besides uploading a file.
- **Series** (📦): in Events, **📦 Series** downloads the event with its sections in order (text, voice, title, which ones count, rotation voices) and their audio in a `.zip`; in Sections, **📦 Import series** takes that `.zip` (or a `.json` you write yourself) and first shows what it will create and which sections already exist with the same name (use the ones here, or create new ones). Voice sections that come with their audio don't need to be generated, so the other node doesn't need Azure; the ones without audio are generated there. Handy to move a course or a bulletin from one node to another, or to load a long series without adding sections one by one.
- **🎙 Rotation voices** (event view, Azure): a list of voices the event's voice sections take in turn — the first section without its own voice gets voice 1, the second voice 2, and around again. Audio sections don't use a turn and a section's own voice still wins. Saving the list, reordering, adding or removing sections regenerates in the background only the sections whose voice changed. If a section is in two events with rotation voices, it keeps the one from the last event that arranged it.
- **📡 Transmit now** goes through the announcements queue: you choose RF or RF + Net, it waits for a clear channel and never cuts what's on the air. **📢 Schedule as announcement** opens a new announcement with a copy of the audio (it keeps the announcement limit). **⧉ Duplicate**.
- **"By event" view**: sections grouped by event in the order they go on the air; those not used by any event are kept, collapsed, under "Unused".
- **"Renewed every broadcast" 🔁**: for sections that change every week (editorial, DXpeditions, statistics…). The pre-broadcast check warns if any of them still has the previous broadcast's audio.
- **Previous version**: when you replace an audio file, the old one is kept (`audios/anteriores/`, not included in backups) and you can go back to it. It's controlled by the option "When replacing a section's audio, keep the previous one".
- **Download ⬇** a section's audio: the file as is if it's a common format; otherwise, converted to WAV.
- **Export** an event's sections to a single file (MP3 or WAV): you pick and order the sections, the silence between them and the LUFS level; it's built in the background and downloaded when done (44.1 kHz if the originals exist, 8 kHz if only the on-air version exists).
- If you upload audio the node can't read (e.g. MP3 on a node without mpg123), the page converts it to WAV in the browser before uploading. Uploads are rejected before copying if there's not enough space.

**Voices** (Settings → Voice): Azure, **Google Cloud** (Neural2 / Chirp HD, with an API key), **ElevenLabs** (API key; the quota is shown), Piper and eSpeak. Long texts are split by sentence. With **automatic fallback** enabled, if the chosen engine fails the other configured ones are used (Azure → Google → ElevenLabs → Piper → eSpeak) and a single Telegram alert is sent.

### How it goes on the air

| Node | How it transmits | Service user |
|---|---|---|
| ASL3 / HamVOIP | `asterisk -rx "rpt localplay\|playback <node> <file>"`; app_rpt keys and unkeys the PTT. Stop/Pause/Next cut it with `rpt cmd <node> cop 24 0`. | `asterisk` on ASL3, `root` on HamVOIP |
| IRLP | `$BIN/key` → `aplay` → `$BIN/unkey`, with the environment from `/home/irlp/custom/environment`. In **Radio + network** mode (default) the same audio also goes to the connected reflector or node. | `repeater` |

**Silence at the start and at the end** (Settings → Timing and pauses): every audio that goes on the air, each part of a section and each announcement, starts with **PTT delay** (`ptt_on_delay`, 0.5 s) of silence, so the transmitter and the repeaters key up without eating the beginning, and ends with **Silence at the end** (`ptt_off_delay`, 0.5 s), so the end isn't cut when PTT is released. The silence goes inside the file because app_rpt keys the transmitter when playback starts. For announcements both count toward the maximum length: with 60 s, the voice can last 59 s.

**ASL playback mode** (Settings → Node):

- `localplay`: only this node's transmitter.
- `playback`: this node **and all linked nodes**.
- **This node has no radio of its own**: for a node that is only heard through its links (a hub or a studio node). Everything goes out with `playback` (events, announcements and «Transmit now»), whatever the mode or destination says, and «RF only» is no longer offered.

**IRLP playback mode** (Settings → Node):

- **Radio + network** (default): this node **and the connected reflector or node**, like `playback` on ASL.
- **Radio only**: only this node's transmitter.

IRLP only sends to the network what comes in through the receiver with COS, so `aplay` alone doesn't reach the reflector. HAMNA uses IRLP's own `imike` in file mode, with the node's identity (`SPEAKFREE_CNAME` and `SPEAKFREE_ID`), and an internal relay that forwards it to the reflector from a single port and drops the RTCP goodbye (with it, the reflector forgets the sender). imike compresses in the channel's format (UNCOMP, ADPCM or GSM). The IP, port and format come from `local/calledip`, `local/udp_port` and `local/codec`, which IRLP writes when connecting; on an incoming call from another IRLP node it doesn't save the IP and the audio only goes out over the radio. If anything in the network part fails, the radio keeps transmitting and it's noted in the log. While HAMNA plays, the PTT is re-keyed every 0.3 s, because IRLP drops it when someone stops talking on the reflector. Tested with echo reflector 9990.

> **Important (ASL3):** app_rpt only sends `playback` to the links if the node has `duplex` greater than 0 **or** `linktolink = yes`. On a hub with `duplex = 0`, add `linktolink = yes` to its stanza in `rpt.conf` and restart Asterisk with `sudo systemctl restart asterisk` (never `rpt restart`). Without it, the audio plays on the hub but the linked nodes don't hear it.

Everything is converted to 8 kHz, 16-bit, mono WAV and leveled to **-18 LUFS** measured in mono, with a limiter at -2 dB. With ffmpeg, loudness is measured with the `ebur128` filter (17 min of audio: ~1 min on a Pi 3); with sox (HamVOIP) it's approximated with K-weighting. Conversion runs at low priority so Asterisk never waits for the CPU.

In **Settings → Audio level** you can turn off "Keep the original audio" to save space: only the on-air version is kept.

Formats: with ffmpeg, MP3, WAV, M4A, OGG, FLAC, AAC, OPUS; with sox + mpg123 (HamVOIP), MP3, WAV, OGG, FLAC.

### Automatic pauses

Each section longer than the "time before pausing" is cut into segments; each segment is a single file, so the PTT is never released halfway:

```
[PTT silence] + [We continue] + audio + [Going to pause]
                         alert ↑ mixed in N s before the cut
```

Between segments the PTT is released for the pause, and the next segment can start a few seconds before the cut point (rewind).

### Node dashboard

**Dashboard tab** (it used to be called Connections): one place to control the node with your HAMNA user, without the AllScan or IRLPvCON passwords. On ASL: the nodes linked right now, with callsign and city (from the AllStar directory), mode, direction, time connected, IP and who is talking; a summary with the nodes reachable across the whole network; buttons to **connect** (transceive, monitor or local monitor) and **disconnect** one or **all** of them; and your **favorites** as mini cards, with the node number on the left and its description below (they connect in the mode chosen next to the Connect button). The first time, the favorites are imported from AllScan; after that the administrator edits them in HAMNA (✏️ Edit), because AllScan's file belongs to www-data. The bot uses the same list. A **node search** looks up the AllStar directory by callsign or node number (by how they start: `XE` lists every XE… node, `XE2MBE` your nodes) or, with 3 letters or more, by description or location, and connects any result in the chosen mode. Search results and favorites show whether each node is online: **● Online** (registered with AllStar and answering), **● No reply** (on and registered, but it doesn't accept incoming connections, usually because UDP port 4569 isn't forwarded on its router; it can still connect to you) or **○ Offline** (not registered). HAMNA checks it with AllStar's DNS and an IAX POKE, and remembers it for a couple of minutes. Administrators can add a search result to the favorites with **☆ Add to favorites** (or remove it with **⭐ In favorites**). **✏️ Edit** opens the favorites as a list: rename each one in place, drag it (or use ↑ ↓) to reorder, 🗑 to remove, and add new ones by searching the directory. Favorites can be organized in **categories** (for example "XE nodes" or "Friends"): each node belongs to one category, the Dashboard shows them as **tabs** (All + one per category, and it remembers the last one), each category with its own color and, in All, in its own box with how many nodes it has and how many are connected; the favorites go below the direct links; the direct links table has column headers and shows the favorites group each node belongs to, the editor has one section per category (rename, reorder, delete, drag nodes between them) and **☆ Add to favorites** asks which category, or creates a new one. In the Telegram bot, 🔗 Conexiones first shows the categories and then their nodes. Up to 120 favorites in 30 categories. If Asterisk has several nodes, you choose which one to view. It refreshes every 4 s, only while the tab is open.

**Connection history** (Dashboard, below the direct links): a timeline of every link of the node — when it connected, incoming or outgoing, mode, IP and who asked for it (Dashboard and user, Telegram, the hub's bot or a scheduled event); failed attempts (the node didn't answer or didn't finish connecting); and, when it disconnected, how long it lasted. It also logs links made by DTMF or by other nodes, keeps 90 days, and can show the last 24 hours, 7 or 30 days, or only failed, incoming or outgoing ones.

**On IRLP** the tab shows which node or reflector it's connected to (from `$LOCAL/active`), with the IP, port and audio format; the radio state (COS and PTT) and whether HAMNA is transmitting, read every 1.5 s; and the **other nodes on the same reflector**, according to status.irlp.net (that page updates every few minutes, so a connection of a few seconds may not show up).

**IRLP node control** (Dashboard tab; replaces IRLPvCON): connect to a node or reflector by number or with one click on a **favorite**, and disconnect; **enable or disable** the node; turn the **inactivity disconnect** on or off (`$LOCAL/timeout`); switch the **AUX1–3** outputs; run a **DTMF code** as if it came in over the radio; and read the **IRLP log** (`/home/irlp/log/messages`). Operators and administrators use the controls, read-only users only see them, and only administrators edit the favorites. The first time, the IRLPvCON favorites are imported. Everything goes through `bin/hamna-irlp` as the `repeater` user, which only accepts those commands with validated values.

**Turning IRLPvCON off** (**Settings → System → IRLPvCON**, administrator, IRLP only): one button turns the old console off or back on. HAMNA replaces its `.htaccess` (in `/var/www/html/irlpvcon/` and `/usr/lib/cgi-bin/irlpvcon/`) with `Require all denied` and keeps the original as `.htaccess.hamna-antes`; turning it on restores it exactly. It doesn't need root or an Apache restart.

**Settings → Connection alerts**: when a node connects or disconnects, HAMNA can say it by voice on this node's radio (local only, waiting for a clear channel; not on a node *without its own radio*) and send it by Telegram. Each event has its own checkbox and phrase: ↘ *another node connected to mine*, ↗ *my node connected to another* and 🔌 *a node disconnected*. Phrases take `{indicativo}`, `{ubicacion}`, `{descripcion}`, `{nodo}`, `{mi_nodo}` and `{duracion}` (from the AllStar node list, `astdb.txt`); what isn't known is dropped without stray commas, and the voice says node numbers digit by digit. **▶** plays a phrase before saving. It hangs off the connection history (every 3 s), so it doesn't touch rpt.conf, it sees connections that don't go through HAMNA and it can live next to ASLSCAN's. The same node with the same event isn't repeated within 60 s. **The ASL announcement** («node 2000 connected to node…») can be turned off from there: it sets `telemdefault = 0` in your node's section (a copy of rpt.conf is saved first) and puts back what was there when turned on again. It works after restarting Asterisk: a banner on every tab says when rpt.conf has changes Asterisk hasn't loaded (also if it was edited by hand) and **Apply now** restarts it once nothing is on the air, checking the node comes back (if not, the previous rpt.conf is restored).

**Automatic connections for an event** (Events → detail → bottom): connect or disconnect links before starting and when finished.

| System | Connect | Disconnect |
|---|---|---|
| ASL / HamVOIP | `rpt cmd <node> ilink 3` (transceive), `2` (monitor), `8` (local monitor) or `13` (permanent) | `ilink 1 <node>` or `ilink 6` (all); if a permanent link is still up, `ilink 11 <node>` |
| IRLP | `$SCRIPT/decode <node or reflector>` | `$SCRIPT/end` |

"N min before" only runs early when the event is scheduled; if you start it by hand, it runs at the start. The "when finished" ones also run if you stop the event.

**Own connections for a schedule** (Programación → 🔗 on the card): a schedule can use **the event's** connections (as always) or **its own**, with the same form. That way the same bulletin can link to one hub on Mondays and to another on Thursdays without duplicating the event. *Copy the event's* starts from them. Own connections only apply when that schedule starts the event; started by hand, the event uses its own.

**Connection for an announcement or for the alerts** (the announcement editor → *Where*, and Programación → 📣 Alerts → *How they are said*): 🔗 *Connect to another node before saying it*. When it's its turn and the channel is clear, it connects to that node (ASL with its mode, or IRLP), waits a few seconds for the link to settle and for the channel to clear again (up to 2 min), says it and, if *Disconnect when finished* is checked, disconnects that node. It only undoes what it did: if the node was already connected to that one (or IRLP was connected to another), or HAMNA can't tell what's connected, it doesn't connect or disconnect anything. If an event or someone asks for that same node from HAMNA (the page or the bot) during the announcement, the announcement no longer disconnects it; a request by DTMF can't always be detected. If an event starts while the announcement is connecting or between two parts, the announcement gives way and disconnects; if it's already on the air, the event waits for it. If it can't disconnect after several tries, it's noted in the log, and if HAMNA restarts halfway through, it disconnects that link when it comes back (only if it was less than 15 min ago, the computer wasn't restarted and it's the same link). There's no *disconnect all* here. When it finishes, it disconnects that node even if someone there is talking. It only applies when it goes out over 🌐 Net; the log says what it did (🔗 connected to… / already connected…).

### Live listening

With the **🔊** speaker on the bottom card (next to the counter) you can listen to the node from the page, on a computer or phone: what HAMNA transmits, the members' check-ins and the linked nodes. It arrives with a 1 to 2 second delay, in radio quality (8 kHz), using about 64 kbps per listener. Up to 8 people can listen at once; any user, even read-only.

To enable it, add this line to your node's stanza in `/etc/asterisk/rpt.conf` (ASL3 and HamVOIP) and restart Asterisk **when nothing is on the air** (`sudo systemctl restart asterisk`; on ASL3 never use `rpt restart`):

```
outstreamcmd = /opt/hamna-web/bin/hamna-live
```

app_rpt hands the node's audio to that small program, which forwards it to HAMNA Web on the same machine (127.0.0.1:8091). If HAMNA Web is off, the audio is simply discarded: it never blocks Asterisk. HAMNA converts it to µ-law only while someone is listening (≈1% CPU on a Raspberry Pi 4) and the browser plays it with no plugins. **Settings → System** shows whether audio is arriving and who is listening.

**With [ASLSCAN](https://github.com/xe2mbe/aslscan) on the same node** (HAMNA's Dashboard as a separate program): `rpt.conf` accepts only one `outstreamcmd`, and since 1.42 `hamna-live` also sends the audio to ASLSCAN (127.0.0.1:8096), so one line feeds both (ASLSCAN's `aslscan-live` does the same the other way). On IRLP, ASLSCAN uses the same tap. A HAMNA hub also accepts ASLSCAN nodes' automatic backups and their nodes-panel reports.

**On IRLP** it's turned on from the page: **Settings → System → Live audio** (administrator). HAMNA adds a marked block to `/home/irlp/.asoundrc` that taps what IRLP plays into `bin/hamna-live-irlp`, and reads the receiver with `arecord` (dsnoop), without taking the sound card away from IRLP. When turning it on it tests the output and the receiver and, if anything fails, leaves everything as it was. It's off by default; it can also be managed with `/opt/hamna-web/bin/hamna-irlp-envivo on|off|status`, and the uninstaller removes the block.

### Recordings

Records what is heard on the node (what it receives and what it transmits), for example the **check-ins** after the bulletin. It uses the same audio as [Live listening](#live-listening), so it needs `outstreamcmd` (ASL) or live audio turned on (IRLP).

- It starts by hand, from the bot (`/grabar`), or by itself when an event ends or starts (Settings). While recording, the bottom bar shows **REC**.
- Long silences aren't recorded (pauses of up to 1 s are kept), so the recording flows. It stops by itself after N minutes with no activity (5 by default) or when it reaches the limit (180 min), and the end is trimmed.
- It's saved as MP3 if the node can (otherwise WAV) with a title like «Boletín Dominical 46 · Toma de reportes», in the **Recordings** tab. Recordings are deleted after 30 days (adjustable).
- Optional: Telegram alerts when it starts and ends, and the audio sent to the alerts group.

### Syncing events between nodes

Lets another node rebroadcast an event without anyone sending it the audio. Example: the Tijuana node rebroadcasts the Sunday Bulletin that is put together on the hub.

**On the sharing node** (event → **Share with other nodes**): an administrator creates an **access code** and gives it to the other node along with the address of its HAMNA. The code is **read-only**, works **only for that event** (it can't be used to sign in to the page) and can be revoked; the same place shows when and from which IP it was used.

**On the receiving node** (its event, e.g. "Rebroadcast" → **Sync from another node**):

1. The address of the source HAMNA (e.g. `https://299081.nodes.allstarlink.org/hamna/`) and the code. **Test connection** shows the event, how many sections it has and its size.
2. **When to sync**: days and time, and/or "N hours before each scheduled run of this event". There's always a **Sync now** button.

When syncing:

- the order of the sections, their names, texts and the edition number (`{numero}`) are copied;
- **only audio that changed is downloaded** (compared by its sha256 fingerprint);
- voice sections (opening, closing) are copied once and stay as **📌 local**: this node can use its own text and the sync leaves them alone. Any section can be marked or unmarked as local;
- sections removed at the source are removed here;
- if the source doesn't answer or the code was revoked, **what was there last time is kept**;
- with HTTPS and a self-signed certificate (the ASL3 default), the certificate fingerprint is saved the first time and checked on every connection after that.

The receiving node needs to reach port 443 (or 80) of the sharing node.

### Nodes panel

Each HAMNA can report to a **hub** (the club's central node) every 60 s; the hub's **Nodes** tab shows one card per node with:

- station, number, type (ASL3/ASL/HamVOIP/IRLP) and version (green if up to date, orange if it needs updating);
- what's on the air or the next event, whether it's recording, equipment health, CPU/RAM/disk/temperature and the last backup received;
- **Edit** (administrator): the address of the node's dashboard on the local network and on the internet. Clicking the name opens it: the local one if you reached the hub from the local network, the internet one otherwise. Only addresses saved on the hub are used, never ones sent by the node.

To report, on the node: **Settings → Node → Nodes panel**, check "Report this node's status to a hub" and enter the hub's address and code (if left empty, the ones for backing up to another node are used). Each node's own tab shows only its card and those of the nodes reporting to it; the full panel is on the hub. If a node stops reporting for more than 10 min (adjustable), the hub sends a Telegram alert, and another when it comes back. "🗑 Remove from panel" deletes the card.

**Control other nodes from the hub's bot.** One bot is enough for every node: on each node, **Settings → Node → Nodes panel**, also check "Let the hub control this node". The node then keeps asking the hub for orders (it always calls out, so it works behind any router). In the hub's bot, **🗺 Nodes** lists the nodes you may use; tap one for 🩺 status and health, 🔗 connections (connect from favourites or by number, change mode, disconnect), 📢 announcements (transmit now on RF or RF + Net, pause), 🌤 weather and alerts (ASLSCAN) and 📡 broadcasts (HAMNA: transmit an event, stop, record). Permissions are per node: on the hub, **Nodes → 🎛 Bot** on each card — administrators control everything; each other user gets "View" or "Control" node by node. Each node is bound to the access code it first used, so another code can't pose as it.

### Telegram alerts

In **Settings → Alerts** (administrators) HAMNA can send you a Telegram message when something goes wrong:

- ❌ an event couldn't start or ended with an error;
- ⚠ the **check 30 minutes before** each scheduled event found a problem: sections without audio, the node isn't responding, the Azure key is missing for voices that are regenerated, low disk space, or the last sync failed;
- ❌ an automatic sync from another node or an automatic backup failed;
- optional, off by default: 📢 an announcement was skipped (the channel stayed busy) or failed (voice, audio, or text from an address);
- ⚠ equipment health got worse (see [Equipment health](#equipment-health-and-diagnostics)), a node on the panel stopped reporting, or a voice engine failed;
- optional: N minutes before each scheduled event (one or several alerts), a summary at start and end, each section as it starts, recordings, and when a contributor uploads their audio.

**Test alerts** sends a simple message or a sample of each type with data from a real event.

To set it up: create a bot with **@BotFather** (`/newbot`), paste its token, send something to the bot (or add it to a group) and use **Find my chat**; save and try **Send a test**. To have alerts arrive with the HAMNA logo, use `/setuserpic` in @BotFather and send it [`hamna/static/icon-512.png`](hamna/static/icon-512.png). Each message says which station and node it comes from; the same alert isn't repeated within 15 minutes, and messages are sent in the background (they never hold up a transmission).

### Telegram bot

With **"The bot answers commands"** turned on (Settings → Alerts) (on only one node per bot), the same bot also answers. Each user **links** it from My profile with a 6-digit code, and the bot offers what their role allows. The bot speaks Spanish; the button and command names below are the ones it shows.

- **Button menu** (📋 Menú, `/menu`): status, next event, health, history, nodes, transmit an event and record, with confirmation before acting.
- Commands: `/estado` (status), `/proximo` (next), `/salud` (health), `/historial` (history), `/nodos` (nodes, on the hub), `/grabar [title]` (record), `/ayuda` (help).
- Buttons on alerts: "next section" and "details" when starting; "transmit now" and "skip this time" on the next-event alert.
- **Contributors**: send their audio or voice note (up to 20 MB) and choose the section; they get a reminder days before if they haven't uploaded it, and a message when their section went on the air. Administrators can replace any section this way.
- **🤝 Colaboración** (in the menu): the events, soonest first, and in each one its sections in order, with duration and whether they were updated. Tapping a section lets you send new audio, change the text of a text-to-speech section (or generate the voice again), listen to it or go back to the previous version. Contributors see the events they appear in and edit only their own sections. Operators and administrators edit any section, can **add a new section** at the end of the event (audio or text-to-speech), **move it** (↕ up, down, to the start or to the end) and **delete it** (remove it from that event only, or delete it completely with its audio).
- **🔗 Conexiones** (in Nodes): the node's links with their mode and time connected; connect as transceive, monitor or local monitor, choosing from your **favorites** or typing the number; change the mode, disconnect one or all. On IRLP: connect to a node or reflector (with your IRLP favorites), disconnect, and enable or disable the node.
- Telegram's ☰ menu only lists `/menu` and `/start`; everything else is in the menu buttons (the commands still work if typed).
- **Backup via Telegram**: the automatic backup (without audio, up to 49 MB) is sent privately to linked administrators.

### Users and security

| Role | Can |
|---|---|
| Administrator | Everything: Settings, Cron, logo, users, backups, sharing and setting up syncs |
| Operator | Transmit, schedule, edit events and sections, connect and disconnect nodes, sync by hand, record, view cron |
| Read only | View status, schedule, events, sections and connections; listen live |
| Contributor | Only their **My sections** page: upload the audio of the sections assigned to them (from the page or via Telegram), see the cards and details of the events they appear in, and listen to the section or the whole event |

- The server checks the role on every action; the page also hides what the role can't use.
- The log and the broadcast history record who did what and from which IP (behind Apache, the visitor's real IP is used).
- 5 wrong passwords for a user from one IP, 20 from one IP, or 30 for a user from any IP lock it for 15 minutes. An administrator can unlock in Settings → Users; restarting the service also clears the locks. In the bot, 5 wrong linking codes lock that Telegram account for 15 minutes.
- Sessions last 30 days from last use (90 at most), and over https the cookie is marked `Secure`. Open sessions are listed in **My profile** (your own) and **Settings → Users** (all) and can be closed. Changing a user's password or deactivating them signs them out immediately. Only a fingerprint of each session's code is stored.
- The last active administrator can't be deleted, deactivated or have their role removed.
- The page can't be embedded in an iframe on another site, and it accepts no files without a session.
- With Apache, the page only opens through `https://…/hamna/` (the password travels encrypted) and 8090 only listens inside the node. To reach 8090 from outside the node (not recommended), install with `--listen-all`, or use an SSH tunnel: `ssh -L 8090:127.0.0.1:8090 user@node`.


**Checklist for whoever installs it**

1. Install with `--no-cron` if nobody needs to edit the cron from the page (the Cron tab runs commands as root).
2. Long, unique passwords for administrators; **operator** users for day-to-day use.
3. Always https (the node's Apache) or an SSH tunnel; never forward 8090 on the router. With `--listen-all` or on IRLP the installer opens 8090 only to the local network (10.x, 172.16–31.x, 192.168.x), and the page warns when it's opened over plain http.
4. Treat every backup as a secret: it carries all the keys. Or make it **🔑 without keys** (Settings → Backup: a checkbox on the download, and one per destination of the automatic backup, on by default for the cloud and Telegram): it leaves out the service keys and the cloud access, and when it's restored the node keeps its own. The node's `secret_key` never goes in a backup.
5. Download the release tag, check its SHA-256 (in the release notes) and read `install.sh` instead of `curl | sudo bash`.
6. Asterisk's **AMI (port 5038)** must not be reachable from the internet: **Health** warns if it listens beyond 127.0.0.1.


### Mobile access (QSO One, DVSwitch Mobile, iaxRpt, Zoiper)

**Settings → Mobile access** (AllStar nodes, administrators only) manages the people who connect to the node with an app over IAX2. They aren't the users of the page.

- **Radio** (context `iaxrpt`): apps with a PTT button — QSO One (*Networks → IAX Direct*), DVSwitch Mobile (IAXRpt mode), iaxRpt. **Phone** (context `iax-client`): Zoiper and DVSwitch Mobile in phone mode; they show up as `CALLSIGN-P`. Changing the type keeps the password.
- Each person has a callsign (shown on the Dashboard), a case-sensitive username and a password. **📱** shows their connection details, ready to copy and send over a private channel.
- **Node address**: the address and UDP port people enter in their app. The router must forward that port to Asterisk's (`bindport` in iax.conf, normally UDP 4569).
- On ASL3 they're saved in `custom/iax/iaxrpt-users.conf` and `iaxclient-users.conf`; on nodes without those templates (HamVOIP, ASL2), at the end of `iax.conf`. Only that user's section changes. A copy is kept first in the data folder (`iax/`, the last 10 of each file), and the change is applied with `iax2 reload`, which doesn't restart Asterisk or drop anyone. If Asterisk doesn't load it, the previous files are put back.
- These users can transmit through your node and bypass the allow and deny lists: only give access to licensed hams. A deleted user who is connected stays until they disconnect. Asterisk stores these passwords in plain text, and they aren't included in the page's backups.

### Cron

The **Cron** tab shows and edits the node's scheduled tasks: the crontab of asterisk (and of other users who have one), and on IRLP `custom/custom.crons` (repeater's crontab is rebuilt by itself every day at 3:00 from `irlp.crons` + `custom.crons`). **root**'s crontab, `/etc/crontab` and `/etc/cron.d` are shown read-only: root's is edited on the node with `crontab -e`.

Each change is validated, rejected if the table changed while you were editing it, and the previous version is saved first to `/var/backups/hamna-cron/`. For this the installer creates `/etc/sudoers.d/hamna-web`, limited to the helpers `/opt/hamna-web/bin/hamna-cron` and `hamna-irlp`. A page administrator can schedule commands as those users (e.g. asterisk): give that role only to the right people and use strong passwords. Operators can see cron but not edit it. To not grant this permission, install with `--no-cron`.

### Backups

**Settings → Backup** (administrators), in three tabs:

- **Download and restore**: a `.tar.gz` with events, sections, schedule, users, settings (including the keys), logo, photos and pause sounds; section audio is optional. It's built while downloading, without using space on the SD card. **Restore** validates the file and the database, moves the current data to `/var/lib/hamna/antes-de-restaurar-<date>/` (keeps the last 2), can **keep the node's own data** (number, type, logo, Asterisk/IRLP connection) and restarts the service by itself.
- **Automatic**: every day at the chosen time (it waits if something is on the air), **to another HAMNA node**, **to the cloud** (Google Drive or OneDrive, with rclone; you paste the token from `rclone authorize`) and/or **via Telegram**. Section audio is only sent when it changed since the last backup with audio. **Back up now**, status of the last backup, and an alert if it fails.
- **Receive from other nodes**: the storing node creates an access code for each node that backs up to it. It keeps several backups without audio and 2 with audio per node (in `/var/lib/hamna/respaldos/<node>/`) and offers them for download. The connection checks the certificate fingerprint.

### Equipment health and diagnostics

- **Equipment health** (every minute, without root): SD card errors (dmesg and ext4), read-only disk, a write test every 10 min, **undervoltage**, temperature, disk and memory. If something gets worse a Telegram alert arrives with what to do, a reminder every 12 h and another when it's back to normal; the sidebar shows a **Check** badge. An unclean shutdown (power cut) is only noted.
- **Check this node** (Settings → System): node, live audio (`outstreamcmd`, with commands to copy), pause and section audio readable, voices (if the Azure key returns 401 it looks for the right region and offers to change it; ElevenLabs key, voice and quota), Telegram, automatic backup, health, time and version, each with how to fix it.

### API for scripts

The page uses a JSON API under `https://<node>/hamna/api/` that a script can use too:

1. Sign in once and keep the cookie: `curl -sc c.txt -H "Content-Type: application/json" -d '{"usuario":"USER","password":"PASS"}' https://<node>/hamna/api/login`
2. Send the cookie with every request (`-b c.txt`) and, on everything that isn't GET, the header **`X-HAMNA: 1`** (the CSRF defense: without it the request is refused with 403).
3. Uploads go as `multipart/form-data`: the fields, or a **`datos`** field with JSON, plus **`archivo`** with the audio file.

```
# A voice section (texto_tts) or an audio section (archivo); tipo: TTS | Audio | Sonido
curl -sb c.txt -H "X-HAMNA: 1" -F nombre="Episode 1" -F tipo=Audio -F archivo=@ep1.wav \
     -F descripcion="Notes" https://NODE/hamna/api/secciones
# A scheduled announcement: datos is JSON (the same fields as the editor), archivo if tipo=audio
curl -sb c.txt -H "X-HAMNA: 1" -F 'datos={"nombre":"Net","tipo":"tts","texto":"{saludo}…","modo":"horas","horas":[{"h":"21:00","red":true}],"dias":"0123456"}' \
     https://NODE/hamna/api/anuncios
```

Use a user with the right role (operator or administrator) and, from outside the node, always https. Durations come back in seconds with 2 decimals.

### Files

| Path | What's there |
|---|---|
| `/opt/hamna-web/` | The program, `install.sh`, `update.sh` and `uninstall.sh` |
| `/var/lib/hamna/hamna.db` | Database: sections, events, schedule, users, syncs |
| `/var/lib/hamna/settings.json` | Settings (including the Azure key) |
| `/var/lib/hamna/audios/` | Section audio (`anteriores/`: previous versions); `sonidos/` the pause sounds; `cache/` the on-air versions |
| `/var/lib/hamna/grabaciones/` | Recordings |
| `/var/lib/hamna/respaldos/` | Backups received from other nodes |
| `/var/lib/hamna/fotos/` | Profile photos |
| `/var/lib/hamna/hamna.log` | Log |
| `/var/backups/hamna/` | Backups made by the installer before each update (the last 5) |
| `/var/backups/hamna-cron/` | Previous versions of the cron tables |
| `/etc/apache2/conf-available/hamna-web.conf` | Publishing at `/hamna/` (HamVOIP: `/etc/httpd/conf/extra/hamna-web.conf`) |
| `/etc/sudoers.d/hamna-web` | Limited permissions for cron and IRLP |

### Common problems

| Symptom | What to check |
|---|---|
| `playback` plays on the hub but not on the linked nodes | `duplex = 0` without `linktolink = yes` in `rpt.conf` (see [How it goes on the air](#how-it-goes-on-the-air)) |
| "PREPARANDO" (preparing) for several minutes | Long audio that hadn't been prepared is being leveled; since 1.6 it's prepared when added, so this only happens the first time |
| Forgot your password | `sudo hamna-web-passwd YOUR_USER` on the node's terminal |
| "Too many attempts" when signing in | Wait 15 min, ask an administrator to unlock it, or `sudo systemctl restart hamna-web` |
| `hamna-web-passwd admin` said "at least 6 characters" | Versions before 1.6.8 took that word as the password; update |
| The updater says "is on air" or "preparing audio" | Wait for it to finish; it won't install mid-broadcast (or use `--force`) |
| Apache shows `AH00558: Could not reliably determine the server's fully qualified domain name` | It's only a warning; it goes away with `ServerName my-node` in the Apache configuration |
| The sync says the certificate changed | The source node renewed its certificate: in the sync settings, run "Test connection" again and save |

### Differences from HAMNA Desktop

- Same database schema and the same voice variables, plus `{fecha_larga}`, `{saludo}`, `{despedida}`, `{numero}`, `{emision}`, `{emision_anio}`, `{anio}` and `{nodo}`.
- Voices: Azure (same as Desktop), Google Cloud, ElevenLabs, Piper (`asl3-tts`, a local neural voice on ASL3) and eSpeak NG. There's no SAPI5. HamVOIP has no local voices.
- The gap between sections is a separate setting (in Desktop it was the same as the pause duration).
- Two events can't be scheduled in the same minute: the second one stops the first.

### Development

No dependencies: the web server is built on the standard library (`hamna/web.py`) and the code is compatible with Python 3.5 to 3.14. The page is HTML, CSS and JavaScript with no external libraries; the texts are in Spanish in the code and `hamna/static/i18n.js` translates them to English in the browser (if you add texts, add them to its dictionary too).

```bash
set HAMNA_DATA=%TEMP%\hamna
python -m hamna --init backend=simulado
python -m hamna --set-password prueba123 --user admin
python -m hamna --port 8090
```

`simulado` (simulated) mode doesn't transmit anything; it only keeps the timing.

**Publishing a release** (what the nodes see as an update):

```bash
# 1. bump VERSION in hamna/__init__.py and the ?v= in hamna/static/index.html
git commit -am "Release v1.8.0"
git tag v1.8.0
git push origin main v1.8.0
```

What's pushed to `main` without a tag isn't offered to the nodes. Converting audio needs `ffmpeg` in the PATH; time zones on Windows need the Python `tzdata` package.

| Module | What it does |
|---|---|
| `app.py` | API routes |
| `web.py` | HTTP server, sessions and roles |
| `engine.py` | Scheduler and transmission |
| `backends.py` | ASL / IRLP / simulated |
| `irlpnet.py` | IRLP: audio also to the connected reflector or node (imike + relay) |
| `audio.py` | Conversion and leveling |
| `tts.py` | Voices |
| `auth.py` | Users, sessions and locks |
| `tz.py` | Time zones |
| `sessions.py` | Dashboard tab (`rpt xnode`; IRLP with status.irlp.net) |
| `links.py` | Automatic connections |
| `conexaviso.py` | Connection alerts (voice, Telegram, the ASL announcement) |
| `rptconf.py` | rpt.conf changes, changes not applied yet, restart Asterisk |
| `share.py` / `sync.py` | Sharing and syncing events between nodes |
| `numeracion.py` | Automatic broadcast numbering |
| `export.py` | Exporting sections to a file |
| `sysmon.py` / `health.py` | Equipment monitor and health |
| `diagnose.py` | Check this node |
| `updates.py` | Update notices |
| `notify.py` / `bot.py` | Telegram alerts and bot |
| `live.py` | Live audio (receives from `bin/hamna-live` and `bin/hamna-live-irlp`) |
| `grabar.py` | Recordings |
| `hub.py` | Nodes panel (heartbeats) |
| `backup.py` / `autobackup.py` | Backup, restore and automatic backup |
| `cron.py` | Cron tab |

---

<a name="espanol"></a>

<p align="right"><a href="#english">↑ English</a></p>

# HAMNA — HAM Net Automation (Español)

> La radioafición siempre ha destacado por la creatividad y la innovación de sus operadores.
> En este espíritu nace HAMNA (HAM Net Automation), un proyecto diseñado para facilitar y
> modernizar las transmisiones en estaciones de radioaficionados, especialmente para boletines
> y otros contenidos recurrentes que se graban o preparan con anticipación.

## ¿Qué significa HAMNA?

**HAM** (radioaficionado) + **N**et + **A**utomation: automatización de redes de radioaficionados. Una *net* es la reunión al aire de colegas a una hora fija, guiada por una estación control; HAMNA se encarga de la parte que se puede preparar con tiempo —boletines, anuncios, programas grabados— para que salga al aire sola, a su hora y respetando los repetidores.

## Cómo nació

HAMNA nació en diciembre de 2024 en el **Radio Club Guadiana A.C.** (Durango, México) para transmitir el **Boletín Dominical de la Federación Mexicana de Radio Experimentadores (FMRE)**. Cada domingo, un operador debía permanecer en vivo frente a la estación para difundir un contenido que, en la mayoría de los casos, había sido preparado con antelación. Cuando sus actividades o compromisos personales se lo impedían, el boletín simplemente no se emitía: para otros operadores resultaba difícil relevarlo, ya fuera porque no contaban con el material o porque les faltaba experiencia en la conducción de la emisión y en el control de los tiempos para la caída de los repetidores. HAMNA vino a automatizar esa parte: el material sale al aire solo, a su hora, y el operador queda libre para sus actividades. Lo único que queda pendiente es la toma de reportes, que puede hacerla cualquier operador.

- **La versión primitiva (diciembre de 2024)** era un script en Python. Los mensajes de entrada y salida, los tiempos de transmisión y de pausa, la alerta antes de la pausa y el retroceso al reanudar se ajustaban en el código o en un archivo YAML. El PTT era físico: un pin GPIO (el 17) de la Raspberry Pi del nodo AllStar.
- **HAMNA Desktop (2026)** lo convirtió en una aplicación con interfaz: eventos armados con secciones, voz sintética (Azure), nivelación del audio, pausas automáticas y programación semanal. Vive en [xe2mbe/hamna_desktop](https://github.com/xe2mbe/hamna_desktop).
- **HAMNA Web (noviembre de 2026)** —este repositorio— lleva todo eso **dentro del propio nodo**, sin una PC encendida: se administra desde el navegador, transmite directamente por AllStarLink o IRLP y se puede compartir con los colegas del club, cada uno con su usuario.

Las mismas palabras con las que nació siguen saliendo al aire: *«Les recordamos que esta es una transmisión automatizada mediante la aplicación HAMNA, desarrollada por el Radio Club Guadiana A.C.»*

---

## HAMNA Web

HAMNA Web corre **dentro del nodo** (AllStarLink 3, HamVOIP, ASL2 o IRLP) y automatiza boletines, nets y programas: desde el navegador se suben los audios o se escriben los textos, se arman los eventos, se programan, y el nodo los transmite solo, con pausas automáticas para respetar el temporizador de los repetidores. No necesita una PC encendida.

**Contenido:** [Capturas](#capturas) · [Qué hace](#qué-hace) · [Requisitos](#requisitos) · [Instalación](#instalación) · [Actualizar](#actualizar) · [Primeros pasos](#primeros-pasos) · [La página](#la-página) · [Programación y zonas horarias](#programación-y-zonas-horarias) · [Anuncios](#anuncios) · [Horas de otra zona horaria](#horas-de-otra-zona-horaria) · [Diccionario de pronunciación](#diccionario-de-pronunciación) · [Secciones y audios](#secciones-y-audios) · [Cómo sale al aire](#cómo-sale-al-aire) · [Pausas automáticas](#pausas-automáticas) · [Dashboard del nodo](#dashboard-del-nodo) · [Escuchar en vivo](#escuchar-en-vivo) · [Grabaciones](#grabaciones) · [Sincronizar eventos entre nodos](#sincronizar-eventos-entre-nodos) · [Panel de nodos](#panel-de-nodos) · [Avisos por Telegram](#avisos-por-telegram) · [Bot de Telegram](#bot-de-telegram) · [Respaldos](#respaldos) · [Salud del equipo y diagnóstico](#salud-del-equipo-y-diagnóstico) · [Usuarios y seguridad](#usuarios-y-seguridad) · [Cron](#cron-1) · [Archivos](#archivos) · [Problemas comunes](#problemas-comunes) · [Desarrollo](#desarrollo)

### Capturas

Tomadas del hub **299081** del Radio Club Guadiana.

<p align="center"><img src="docs/img/pc-programacion.png?v=1.32.0" width="900" alt="Programación: eventos con la hora del nodo, la de origen y su número de emisión"></p>

| Eventos y sus secciones | Secciones agrupadas por evento |
|---|---|
| <img src="docs/img/pc-eventos.png?v=1.32.0" alt="Detalle de un evento con sus secciones en orden"> | <img src="docs/img/pc-secciones.png?v=1.32.0" alt="Secciones por evento, con las que se renuevan en cada emisión"> |

| Dashboard | Panel de nodos (hub) |
|---|---|
| <img src="docs/img/pc-conexiones.png?v=1.32.0" alt="Conexiones: nodos enlazados en este momento"> | <img src="docs/img/pc-nodos.png?v=1.32.0" alt="Tarjetas de los nodos que reportan al hub"> |

<p align="center"><img src="docs/img/pc-respaldo.png?v=1.32.0" width="900" alt="Respaldo automático a otro nodo y a la nube"></p>

**En el celular** — programación, menú y panel de nodos:

<p align="center"><img src="docs/img/celular.png?v=1.32.0" width="900" alt="HAMNA Web en el celular"></p>

### Qué hace

- **Eventos armados con secciones**: audios (MP3, WAV, OGG, FLAC…), textos que se leen con voz sintética (Azure, Google Cloud, ElevenLabs, Piper o eSpeak, con respaldo automático entre motores) y sonidos, en el orden que quieras.
- **Programación** única, diaria, semanal o de lunes a viernes, **en la zona horaria del programa** (se ajusta sola al horario de verano de esa zona), con **numeración automática** de las emisiones.
- **Anuncios** cortos programados (texto → voz, audio subido o grabado) que salen solos cuando el canal está libre.
- **Transmisión automática** por AllStarLink o IRLP, con nivel de audio parejo (-18 LUFS) y pausas automáticas para los repetidores.
- **Conexiones automáticas** antes y después de cada evento, y una pestaña **Dashboard** para ver y controlar el nodo en vivo con tu usuario de HAMNA: en ASL sus enlaces, favoritos y un buscador de nodos, en IRLP reemplaza a IRLPvCON (favoritos, habilitar/deshabilitar, DTMF, AUX y bitácora).
- **Escuchar el nodo en vivo** desde la página (computadora o celular), sin complementos, en ASL e IRLP, y **grabar** lo que se escucha (p. ej. la toma de reportes) en MP3.
- **Sincronización entre nodos**: otro HAMNA (por ejemplo, el que retransmite en otra ciudad) se trae solo las secciones y audios de un evento, cada semana.
- **Panel de nodos** en el hub: una tarjeta por cada HAMNA del club con su estado, salud y último respaldo.
- **Telegram**: avisos y un **bot** para consultar, transmitir, grabar y que los colaboradores manden su audio.
- **Respaldos** descargables y automáticos (a otro nodo, a Google Drive / OneDrive o por Telegram), y restauración desde la página.
- **Usuarios con roles** (incluido **Colaborador**, que solo sube el audio de sus secciones), perfil con foto, idioma por usuario (inglés o español), tema claro u oscuro y logo de la estación.
- **Monitor y salud del equipo** (CPU, RAM, disco, temperatura, tarjeta SD, bajo voltaje), **Revisar este nodo** y **aviso de actualizaciones** desde GitHub.
- Ligero: sin paquetes de Python, pensado para una Raspberry Pi.

### Requisitos

| | ASL3 (Debian 12/13) | HamVOIP | IRLP |
|---|---|---|---|
| Python | 3.5 o más nuevo (viene con el sistema) | 3.5 (viene con el sistema) | 3.5 o más nuevo |
| Audio | `ffmpeg` (lo instala el instalador) | `sox` y `mpg123` (ya vienen; no se toca pacman) | `ffmpeg` y `alsa-utils` |
| Voz | Azure, Google, ElevenLabs, Piper (`asl3-tts`) o eSpeak | Azure, Google o ElevenLabs | Azure, Google, ElevenLabs o eSpeak |
| Página en `/hamna/` | Apache (Allmon3 / AllScan) | httpd (Supermon / Allmon2) | — (puerto 8090) |

### Instalación

En el nodo, como root (o con `sudo`):

```bash
curl -sL https://raw.githubusercontent.com/xe2mbe/hamna/main/update.sh | sudo bash
```

(En HamVOIP, sin `sudo`.) Instala la **última versión publicada**. Si prefieres revisar antes los archivos, baja el paquete de la versión desde la página de *Releases/Tags* de GitHub, descomprímelo y corre `sudo bash install.sh`.

El instalador (sus mensajes y opciones están en inglés):

1. Detecta si el nodo es **AllStarLink 3**, **HamVOIP**, ASL2 o **IRLP**, y el número de nodo.
2. En Debian/Raspbian instala `ffmpeg` y `espeak-ng` con apt (si el nodo tiene `asl3-tts`, no instala `espeak-ng`: chocan). En HamVOIP **no toca pacman**.
3. Copia el programa a `/opt/hamna-web`. Los datos van a `/var/lib/hamna`.
4. Crea el usuario `admin` y pide su contraseña (si no hay terminal, genera una y la muestra).
5. Si el nodo tiene Apache, publica la página en **`https://IP-DEL-NODO/hamna/`** (HamVOIP: `http://`), en el mismo puerto que Allmon/AllScan/Supermon: no hay que abrir otro puerto.
6. Crea el servicio `hamna-web`. Con Apache, el servicio escucha **solo dentro del nodo** (127.0.0.1:8090) y el puerto 8090 se cierra en el firewall: todo pasa por `/hamna/`, con la contraseña cifrada. Sin Apache (p. ej. IRLP), queda en `http://IP-DEL-NODO:8090` y abre ese puerto en el firewall.
7. Crea las reglas de `sudo` para que la página pueda ver/editar el cron (ver [Cron](#cron-1)).

Opciones de `install.sh`:

| Opción | Para qué |
|---|---|
| `--type asl\|irlp` | Forzar el tipo de nodo (normalmente se detecta) |
| `--node 12345` | Número de nodo ASL o stationid de IRLP |
| `--port 8090` | Puerto interno de la página |
| `--password CLAVE` | Contraseña del usuario `admin` sin preguntar |
| `--no-packages` | No instalar nada con apt |
| `--no-cron` | No dar a la página permiso sobre el cron |
| `--no-apache` | No publicar `/hamna/` en Apache |
| `--listen-all` | Dejar el 8090 abierto a la red aunque haya Apache |
| `--force` | Instalar aunque haya algo al aire o preparándose |

Las opciones anteriores en español (`--tipo`, `--nodo`, `--puerto`, `--sin-paquetes`, `--sin-cron`) siguen funcionando.

### Actualizar

```bash
sudo /opt/hamna-web/update.sh
```

En HamVOIP, sin `sudo` (ya se entra como root). En nodos con una versión anterior a la 1.6.5, usa el comando de [Instalación](#instalación).

El actualizador instala la **última versión publicada** (la etiqueta `vX.Y.Z` más nueva del repositorio), no lo último que se haya subido a `main`: los cambios en prueba no les llegan a los nodos hasta que se publica una versión. Opciones: `--version v1.7.0` para instalar una versión concreta (también sirve para regresar a una anterior) y `--branch main` para probar lo último sin publicar. Después corre el `install.sh` de esa versión, que:

- **se niega a instalar si hay algo al aire o preparando audio** (para no cortar una transmisión);
- respalda antes los datos y el programa en `/var/backups/hamna/` (guarda los últimos 5);
- conserva eventos, audios, usuarios, ajustes y programación.

En la página, la etiqueta de versión junto a "HAMNA Web" se pone **verde** si estás al día y **ámbar** si hay versión nueva; en **Ajustes → Sistema → Actualizaciones** se ven los cambios y el comando para instalarla. La consulta a GitHub se hace solo para administradores y se guarda 6 horas.

| Tarea | Comando |
|---|---|
| Cambiar la contraseña de un usuario | `sudo hamna-web-passwd USUARIO` (la pide sin mostrarla y cierra sus sesiones) |
| Recuperar el acceso | `sudo hamna-web-passwd admin` (si `admin` no existe, se crea como administrador) |
| Crear otro administrador desde la terminal | `sudo hamna-web-passwd --create USUARIO` |
| Ver la bitácora | `journalctl -u hamna-web -f` (o `/var/lib/hamna/hamna.log`) |
| Reiniciar | `sudo systemctl restart hamna-web` |
| Desinstalar | `sudo /opt/hamna-web/uninstall.sh` (agrega `--delete-data` para borrar también los datos) |

### Primeros pasos

1. Entra a `https://IP-DEL-NODO/hamna/` con el usuario `admin`.
2. **Ajustes → Nodo**: revisa el número de nodo, el modo de reproducción (ver [Cómo sale al aire](#cómo-sale-al-aire)) y sube el logo de tu estación. Prueba con **"Transmitir prueba"**.
3. **Ajustes → Voz**: elige el motor de voz (Azure necesita clave y región; Google y ElevenLabs, su clave de API).
4. **Ajustes → Usuarios**: crea un usuario para cada colega con su rol.
5. **Secciones**: sube audios o escribe textos.
6. **Eventos**: crea un evento, agrégale secciones y ordénalas.
7. **Programación**: programa el evento con su hora y zona horaria.

### La página

- **Barra lateral** con las secciones, el monitor del equipo, tu usuario y el reloj del nodo. Se esconde con la flecha ‹ (y vuelve con ☰); en el celular es un menú que sale de la izquierda. Junto al nombre, etiquetas de color con el número de nodo y el tipo detectado: ASL3/ASL (azul), HamVOIP (naranja) e IRLP (morado).
- **Mi perfil** (clic en tu foto o nombre): foto, nombre, idioma, contraseña y sesiones abiertas. La foto se reduce en el navegador antes de subirla.
- **Idioma por usuario**: inglés (predeterminado) o español, en **Mi perfil**; la pantalla de entrada tiene su propio selector. Lo que sale al aire (voces, fechas) sigue en español.
- **Tema claro u oscuro** (botón de luna), recordado en cada navegador.
- **Logo de la estación** (Ajustes → Nodo): aparece en la barra, en la entrada y en la pestaña del navegador. El navegador lo reduce antes de subirlo.
- **Barra "Al aire"**: estado, sección actual, **tiempo restante / duración** de la sección y del evento, y controles (pausa, saltar espera, siguiente, detener, bitácora).
- **Monitor del equipo**: CPU, RAM, disco, temperatura (en HamVOIP no está disponible), carga, red y tiempo encendido. Con el menú escondido, la barra superior muestra CPU y temperatura.
- **Consumo**: la página pregunta el estado cada 1 s solo mientras hay algo al aire, cada 5 s en reposo y nada con la pestaña oculta. El monitor viene en esa misma consulta (leerlo toma ~4 ms en una Pi 3).

### Programación y zonas horarias

- Cada evento programado tiene su **zona horaria**: la hora y el día se toman en esa zona y HAMNA los convierte a la hora del nodo **para cada fecha**. Si el programa es de San Antonio (America/Chicago) o Tijuana, el evento se recorre solo cuando esa zona cambia de horario. Sin zona, se usa la hora del nodo.
- En la lista de zonas cada una dice su diferencia con UTC (p. ej. *EE. UU. centro (UTC−6, verano UTC−5)*), y junto al campo de hora se ve la hora en UTC.
- La tarjeta muestra en grande la **hora del nodo** con su zona (*19:00 · CDMX/Monterrey*), debajo la hora de origen (*Se emite desde: 17:00 Tijuana*) y avisa del próximo cambio de horario (*"A partir del 17 Mar 2027 será a las 18:00 (Horario de Verano)"*).
- La franja **Próximo evento** con la cuenta regresiva va encima de la tarjeta del evento que sigue.
- **Días sin transmisión y fecha de fin** (en lo que se repite): *No sale estos días* es una lista de fechas (Navidad, Año Nuevo, un concurso…) en que no se transmite aunque la repetición diga que toca, y *Hasta* es el último día de la serie. Ninguno de esos días cuenta para la numeración automática, y la tarjeta muestra tachados los días que vienen (*No sale: ~~24 Dic~~ · ~~25 Dic~~*) y *Hasta el 30 Jun 2027*. Las conexiones, la revisión de 30 minutos antes y los avisos de Telegram también se saltan esos días.
- **🚫 Días sin transmisión del nodo** (Programación → *Editar* junto a *Días sin transmisión del nodo*): fechas en que **ningún evento** sale, también los programados *una sola vez*. No cuentan para la numeración y salen tachados en las tarjetas. Solo eventos: los anuncios y la fuente de avisos sí salen (un anuncio ligado a un evento, *N min antes*, no, porque el evento no ocurre). Agrega las fechas **antes** de que pasen: una fecha que ya pasó también cambia la numeración automática de todas las series que salieron ese día.
- La **línea de tiempo** de cada tarjeta muestra las conexiones del evento y las tareas del cron de los usuarios (root, asterisk, IRLP) que caen cerca; las del sistema (`/etc/cron.d`) solo se ven en la pestaña Cron.
- Los audios de un evento se preparan (convierten y nivelan) **en cuanto** agregas secciones o guardas la programación, y otra vez 20 minutos antes de la hora.
- Variables para los textos de voz: `{fecha}`, `{fecha_larga}`, `{hora}`, `{dia}`, `{saludo}` (buenos días / buenas tardes / buenas noches), `{despedida}` (buen día / buena tarde / buena noche), `{evento}`, `{numero}`, `{emision}`, `{emision_anio}`, `{anio}`, `{num_secciones}`, `{duracion_total}`, `{dur_contabilizable}`, `{titulo}`, `{descripcion}`, `{pausa_cada}`, `{pausa_duracion}`, `{pausa_alerta}`, `{nodo}`. Las secciones de voz con "Regenerar antes de transmitir" se vuelven a generar justo antes de salir al aire.
- **Numeración automática** (detalle del evento): `{emision_anio}` cuenta las fechas programadas del evento en el año (el domingo 46 es la #46) y se reinicia cada 1 de enero; `{emision}` es el número global a partir de "la emisión del día R es la #N". Los números salen del calendario, no de un contador: una prueba, un reinicio o restaurar un respaldo no los mueven. El número avanza cuando termina la emisión del día (hora + duración + 30 min), así una prueba del sábado ya dice el número del domingo. Se ve en las tarjetas de Programación.

> En HamVOIP la base de zonas horarias del sistema es de 2016: las zonas de EE. UU. funcionan bien, pero las del centro de México todavía creen que hay horario de verano. Ahí usa "Hora del nodo" para los programas de México.

### Anuncios

**Programación → Anuncios** (junto a **Eventos**): anuncios cortos (60 s de fábrica; hasta 170 s en Ajustes → Voz) que el nodo transmite solo.

- **Qué dice**: un texto que lee la voz de Ajustes → Voz (con `{hora}`, `{dia}`, `{fecha}`, `{fecha_larga}`, `{saludo}`, `{despedida}`, `{nodo}`; si el texto lleva variables la voz se genera otra vez justo antes de salir), un audio subido o una grabación hecha desde la página (requiere https). Lo subido y lo grabado se convierte en el navegador.
- **Cuándo**: a ciertas horas los días elegidos, cada N minutos dentro de un horario, una sola vez o **N minutos antes de un evento** (sigue la hora, la zona horaria y las pausas del evento); si quieres, solo entre dos fechas.
- **RF o RF + Net en cada horario**: en «A estas horas» cada hora tiene dos casillas, 📻 RF (siempre marcada: AllStar no puede mandar un audio solo a los enlazados) y 🌐 Net (p. ej. 09:00 y 13:00 solo RF, 20:50 a toda la red). La tarjeta lo dice de un vistazo: *🌐 Net solo 20:50*. «Transmitir ahora» pregunta por dónde sale esa vez.
- **Dónde**: solo el radio de este nodo (`localplay`, o IRLP local) o también los nodos enlazados / el reflector (`playback`, o IRLP con la red).
- **Nunca interrumpe**: espera a que el canal esté en silencio 3 s (nadie recibiendo, transmitiendo ni hablando por un enlace, y ningún evento de HAMNA al aire); si en 5 min no se libera, ese turno se salta y queda en la bitácora. Un evento que empieza mientras suena un anuncio espera a que termine.
- Cada tarjeta tiene ▶ Escuchar, 📡 Transmitir ahora, pausar/activar, editar y borrar, con el próximo turno y el último resultado; la **bitácora de anuncios** dice qué salió, qué se saltó y por qué. Los crean el administrador y los operadores; solo lectura los ve.
- **🌐 Desde una dirección** (solo administradores): el texto se baja de una dirección `https://` justo antes de salir, ya con el canal libre, y le aplica las variables y el diccionario de pronunciación. Si el servidor responde `204`, o la cabecera `X-HAMNA-Vence` (ISO 8601 en UTC) ya pasó, ese día no sale y queda en la bitácora como *sin contenido*. Si falla (otro código, tiempo agotado, TLS, HTML…) dice el texto de respaldo o se salta, según se elija. Un texto más largo que la duración máxima se divide en tramos **solo entre párrafos** (separados por un renglón en blanco), esperando entre tramos a que el nodo suelte el PTT y el canal quede libre, para que el TOT vuelva a empezar. Límites: 10 s, 16 KB, hasta 3 redirecciones (todas https), `User-Agent: HAMNA/<versión>`, certificado verificado. No acepta direcciones de la red local ni del propio nodo; en Ajustes → Voz se puede limitar a ciertos dominios y dar un archivo de certificados para equipos viejos. **🔎 Probar la dirección** muestra el texto como llegó y como se dirá, y **▶ Probar con voz** lo hace oír con sus tramos.
- **↻ Reintentos** (Ajustes → Voz → *Anuncios desde una dirección*; apagado de fábrica): si la dirección o la voz fallan y no salió nada, el anuncio se intenta otra vez a los 2, 5 y 10 minutos y luego cada 15, hasta los minutos que elijas (tope 180) o hasta su siguiente turno. Sigue pendiente aunque HAMNA o el equipo se reinicien. El aviso de falla por Telegram sale sólo si ya no se va a intentar. No aplica si salió el texto de respaldo, si no había contenido ni a «Transmitir ahora».
- **🌐 También en las secciones de un evento**: una sección de voz puede tomar su texto de una dirección (editor de la sección → *🌐 Texto desde una dirección*, solo administradores). Se baja justo antes de esa sección, con el evento ya al aire; el texto de la sección es el respaldo; con `204` o un `X-HAMNA-Vence` vencido la sección se omite ese día. Las secciones no tienen tope de duración (aplican las pausas automáticas de siempre). 20 min antes del evento se prueba la dirección y, si falla, avisa por Telegram.
- **📣 Fuente de avisos** (un administrador la prende y le pone la dirección y cada cuánto se revisa en Ajustes → Voz → *Fuente de avisos*; la voz y hasta dónde llegan los avisos están en **Programación → 📣 Avisos**): HAMNA revisa cada 1 a 60 minutos una dirección `https://` (en su propio hilo: un servidor lento nunca retrasa los eventos ni los anuncios) con una lista de avisos cortos ya escritos para la voz, en JSON: `{"version": 1, "avisos": [{"id", "texto", "vence", "destino", "tipo", "repetir": {"veces", "cada_min"}}], "tipos": [{"id", "nombre"}]}`. Cada aviso nuevo (un `id` que no se ha dicho) va por la cola de los anuncios: espera a que el canal esté libre, nunca interrumpe un evento y un aviso largo sale en tramos que caben en el TOT del nodo (como *Desde una dirección*). `repetir` dice cuántas veces y cada cuánto (de fábrica, una vez), pasado `vence` (ISO 8601 en UTC) ya no sale, y `destino` es `red` o `local`, pero el ajuste de aquí es el tope: si en Ajustes dice *solo este nodo*, todos los avisos salen locales. Una lista vacía o un `204` es lo normal: no hay nada que decir. Un aviso cuenta como dicho cuando de veras salió al aire (si se saltó por canal ocupado, sale en la siguiente vuelta). Lo ya dicho se guarda en `avisos_estado.json` (sobrevive un reinicio) y se olvida cuando el aviso vence. La misma seguridad que *Desde una dirección* (solo https, sin red local, dominios permitidos, 10 s, 64 KB). **Probar la fuente** muestra los avisos válidos, los descartados con el motivo y cuántas veces se ha dicho cada uno, sin transmitir.
- **📣 Programación → Avisos**: la fuente de avisos vista desde la programación. Cualquiera con *Solo lectura* ve si está prendida, cuándo se revisó y los últimos avisos (salió, se saltó por canal ocupado o falló). Un operador elige la voz propia de los avisos (voz, estilo, velocidad y tono, como en un anuncio; vacía = la de Ajustes), la escucha, decide hasta dónde llegan (RF + Net o solo RF) y puede *Probar la fuente* con la dirección guardada. Si la lista manda un `tipo` en cada aviso (opcional: `a-z`, `0-9`, `_` y `-`, por ejemplo `satelites`), cada tipo que llega se recuerda (hasta 20) y en *Para* se le puede dar su propia voz; un tipo sin voz propia sale con la de todos los avisos. El catálogo opcional `tipos` (`[{"id", "nombre"}]`) dice qué tipos puede mandar el servidor y cómo se llaman: con él, HAMNA los conoce todos desde la primera revisión y muestra *Clima espacial (espacial)* en vez del puro id. Prenderla, su dirección y cada cuánto se revisa siguen siendo del administrador, en Ajustes; los demás solo ven el nombre del servidor, porque la dirección puede llevar una clave.
- **📄 Cargar .txt** llena el texto con un archivo de tu equipo (UTF-8 o el Windows-1252 del Bloc de notas viejo); un renglón en blanco es una pausa breve. El editor cuenta los caracteres contra el tope.
- **🎙 Voz por anuncio** (Azure): otra voz, estilo, velocidad y tono para cada uno, con ▶ Escuchar; vacío = la de Ajustes → Voz. Si un día esa voz falla, sale con la de Ajustes y queda en la bitácora.
- **⬇ Descargar** el audio de cada anuncio (el WAV de 8 kHz que sale al aire).
- **Topes** en Ajustes → Voz: duración máxima (30–170 s, de fábrica 60) y caracteres máximos (200–4000, de fábrica 2000). Muestra el TOT del nodo (`totime` de rpt.conf) y avisa si un anuncio tan largo lo cortaría; revisa también el TOT de los nodos enlazados.
- Entran en los respaldos.

### Horas de otra zona horaria

Una net «a las 9 pm de Chicago» es a las 9 pm aquí en invierno y a las 8 pm en verano. En lugar de escribir la hora, insértala con **🕗 Hora de otra zona** (junto a las variables): eliges la hora de allá, la zona y cómo decirla. En el texto queda `{hora 21:00 America/Chicago}` y la voz dice la hora correcta de aquí el día que sale: «9 de la noche» ahora, «8 de la noche» cuando EE. UU. cambie al horario de verano, sin tocar el texto.

- **📅 Hora de un evento**: `{hora_evento Red de los martes}` dice la hora de la próxima salida de ese evento, tomada de su programación (con su zona horaria): si cambias la hora del evento, el texto la sigue.

- Formatos: palabras («9 de la noche», el de siempre), `| 24h` («21:00») o `| 12h` («9 pm»).
- En el editor estas horas se resaltan en verde y abajo dice qué dirán hoy; una mal escrita se marca con ⚠ (y no se lee).
- La voz se genera al momento de salir: los anuncios ya lo hacen, y en las secciones que usan estas horas se marca solo «Regenerar justo antes de transmitir».
- El diccionario de pronunciación no se aplica dentro del token (la hora se calcula antes).

### Diccionario de pronunciación

**Ajustes → Voz → Diccionario de pronunciación**: una tabla *Escrito* → *Cómo se dice* (p. ej. `WSPR → uísper`, `ON4KST → o ene cuatro ka ese te`). Se aplica a todo lo que dice la voz (secciones, anuncios y pruebas), con cualquier motor, justo antes de mandar el texto al motor y después de las variables; lo escrito no cambia.

- Solo palabras completas (`FT8` cambia en «(FT8),» pero no dentro de `FT8CALL`); primero los términos más largos (`FT8 DX` antes que `FT8`); una sola pasada.
- Mayúsculas exactas por defecto; marca **Aa** en un término para ignorarlas.
- ▶ en cada renglón oye solo ese término; **Probar un texto** muestra lo que recibe la voz y lo reproduce, aun antes de guardar.
- **Pegar lista** acepta un término por renglón (`WSPR = uísper`, y `| Aa` para ignorar mayúsculas) y muestra qué es nuevo, qué cambia y qué renglones no entendió; **Copiar lista** da el mismo formato para compartirlo.
- Al guardar, las voces ya generadas que usan un término cambiado (secciones TTS y anuncios) se vuelven a generar en segundo plano. Hasta 500 términos; entra en los respaldos.

### Secciones y audios

- **Las secciones son la biblioteca** (en la v1.54 era una pestaña aparte, Programación → Biblioteca; lo que había ahí pasó solo a secciones sin usar). Una sección puede estar en varios eventos o en ninguno.
- **Voz por sección** (secciones de voz, Azure): voz, estilo, velocidad y tono, con ▶ Escuchar; si un día falla al regenerarse, sale con la de Ajustes. **📄 Cargar .txt** en el editor; **📄 Cargar varios .txt** en la vista crea una sección de voz por archivo (hasta 20). En las secciones de audio, **⏺ O grabar aquí** además de subir el archivo.
- **Series** (📦): en Eventos, **📦 Serie** descarga el evento con sus secciones en orden (texto, voz, título, cuáles cuentan, voces por turno) y sus audios en un `.zip`; en Secciones, **📦 Importar serie** recibe ese `.zip` (o un `.json` que escribas tú) y primero muestra qué va a crear y cuáles ya existen con el mismo nombre (usar las de aquí o crear otras). Las secciones de voz que traen su audio no hay que generarlas, así que el otro nodo no necesita Azure; las que no lo traen se generan allá. Sirve para pasar un curso o un boletín de un nodo a otro, o para cargar una serie larga sin agregar sección por sección.
- **🎙 Voces por turno** (vista del evento, Azure): una lista de voces que las secciones de voz del evento toman por turno: la primera sección sin voz propia la voz 1, la segunda la voz 2, y vuelta a empezar. Las de audio no gastan turno y la voz propia de una sección sigue mandando. Al guardar la lista, reordenar, agregar o quitar secciones, se vuelven a generar en segundo plano solo las secciones que cambiaron de voz. Si una sección está en dos eventos con voces por turno, se queda con la del último evento que la acomodó.
- **📡 Transmitir ahora** va por la cola de los anuncios: eliges RF o RF + Net, espera canal libre y nunca corta lo que esté al aire. **📢 Programar como anuncio** abre un anuncio nuevo con una copia del audio (respeta el tope de los anuncios). **⧉ Duplicar**.
- **Vista «Por evento»**: las secciones agrupadas por evento en el orden en que salen al aire; las que no usa ningún evento quedan en «Sin usar», plegadas.
- **«Se renueva en cada emisión» 🔁**: para secciones que cambian cada semana (editorial, DXpeditions, estadísticas…). La revisión previa avisa si alguna sigue con el audio de la emisión anterior.
- **Versión anterior**: al reemplazar un audio se guarda el anterior (`audios/anteriores/`, no va en los respaldos) y se puede regresar a él. Se controla con la opción "Al reemplazar el audio de una sección, guardar el anterior".
- **Descargar ⬇** el audio de una sección: el archivo tal cual si es un formato común; si no, convertido a WAV.
- **Exportar** secciones de un evento a un solo archivo (MP3 o WAV): eliges y ordenas las secciones, el silencio entre ellas y el nivel en LUFS; se arma en segundo plano y se descarga al terminar (44.1 kHz si hay originales, 8 kHz si solo existe la versión del aire).
- Si subes un audio que el nodo no puede leer (p. ej. MP3 en un nodo sin mpg123), la página lo convierte a WAV en el navegador antes de subirlo. Las subidas se rechazan antes de copiarse si no hay espacio.

**Voces** (Ajustes → Voz): Azure, **Google Cloud** (Neural2 / Chirp HD, con clave de API), **ElevenLabs** (clave de API; se ve la cuota), Piper y eSpeak. Los textos largos se parten por frases. Con **respaldo automático** activado, si el motor elegido falla se usan los demás que estén configurados (Azure → Google → ElevenLabs → Piper → eSpeak) y llega un solo aviso por Telegram.

### Cómo sale al aire

| Nodo | Cómo transmite | Usuario del servicio |
|---|---|---|
| ASL3 / HamVOIP | `asterisk -rx "rpt localplay\|playback <nodo> <archivo>"`; app_rpt activa y suelta el PTT. Detener/Pausa/Siguiente cortan con `rpt cmd <nodo> cop 24 0`. | `asterisk` en ASL3, `root` en HamVOIP |
| IRLP | `$BIN/key` → `aplay` → `$BIN/unkey`, con el entorno de `/home/irlp/custom/environment`. En modo **Radio + red** (predeterminado) el mismo audio va además al reflector o nodo conectado. | `repeater` |

**Silencio al inicio y al final** (Ajustes → Tiempos y pausas): cada audio que sale al aire, cada tramo de una sección y cada anuncio, empieza con el **Retardo PTT** (`ptt_on_delay`, 0.5 s) de silencio, para que el transmisor y los repetidores enganchen sin comerse el principio, y termina con el **Silencio al final** (`ptt_off_delay`, 0.5 s), para que no se corte lo último al soltar el PTT. El silencio va dentro del archivo porque app_rpt activa el transmisor al empezar a reproducir. En los anuncios los dos cuentan para la duración máxima: con 60 s, la voz puede durar 59 s.

**Modo de reproducción en ASL** (Ajustes → Nodo):

- `localplay`: solo el transmisor de este nodo.
- `playback`: este nodo **y todos los nodos enlazados**.
- **Este nodo no tiene radio propio**: para un nodo que solo se oye por sus enlaces (un hub o un nodo de estudio). Todo sale con `playback` (eventos, anuncios y «Transmitir ahora»), diga lo que diga el modo o el destino, y ya no se ofrece «solo RF».

**Modo de reproducción en IRLP** (Ajustes → Nodo):

- **Radio + red** (predeterminado): este nodo **y el reflector o nodo conectado**, como `playback` en ASL.
- **Solo el radio**: solo el transmisor de este nodo.

IRLP solo manda a la red lo que entra por el receptor con COS, así que `aplay` por sí solo no llega al reflector. HAMNA usa el mismo `imike` de IRLP en modo archivo, con la identidad del nodo (`SPEAKFREE_CNAME` y `SPEAKFREE_ID`), y un relevo interno que lo reenvía al reflector desde un solo puerto y descarta la despedida RTCP (con ella el reflector olvida al emisor). imike comprime en el formato del canal (UNCOMP, ADPCM o GSM). La IP, el puerto y el formato salen de `local/calledip`, `local/udp_port` y `local/codec`, que IRLP escribe al conectar; en una llamada entrante de otro nodo IRLP no guarda la IP y el audio sale solo por el radio. Si algo de la parte de red falla, el radio sigue transmitiendo y queda anotado en la bitácora. Mientras HAMNA suena, el PTT se reactiva cada 0.3 s, porque IRLP lo suelta cuando alguien termina de hablar en el reflector. Probado con el reflector de eco 9990.

> **Importante (ASL3):** app_rpt solo manda el `playback` a los enlaces si el nodo tiene `duplex` mayor a 0 **o** `linktolink = yes`. En un hub con `duplex = 0`, agrega `linktolink = yes` en su estrofa de `rpt.conf` y reinicia Asterisk con `sudo systemctl restart asterisk` (nunca `rpt restart`). Sin eso, el audio suena en el hub pero los enlazados no lo oyen.

Todo se convierte a WAV 8 kHz, 16 bits, mono y se nivela a **-18 LUFS** medidos en mono, con limitador a -2 dB. Con ffmpeg la sonoridad se mide con el filtro `ebur128` (17 min de audio: ~1 min en una Pi 3); con sox (HamVOIP) se aproxima con ponderación K. La conversión corre con prioridad baja para que Asterisk nunca espere por la CPU.

En **Ajustes → Nivel de audio** se puede desactivar "Guardar los audios originales" para ahorrar espacio: se guarda solo la versión para el aire.

Formatos: con ffmpeg, MP3, WAV, M4A, OGG, FLAC, AAC, OPUS; con sox + mpg123 (HamVOIP), MP3, WAV, OGG, FLAC.

### Pausas automáticas

Cada sección más larga que el "tiempo antes de pausar" se corta en tramos; cada tramo es un solo archivo, así el PTT no se suelta a la mitad:

```
[silencio PTT] + [Continuamos] + audio + [Vamos a pausa]
                           alerta ↑ mezclada N s antes del corte
```

Entre tramos el PTT se suelta durante la pausa, y el tramo siguiente puede empezar unos segundos antes del corte (retroceso).

### Dashboard del nodo

**Pestaña Dashboard** (antes se llamaba Conexiones): un solo lugar para controlar el nodo con tu usuario de HAMNA, sin las claves de AllScan ni de IRLPvCON. En ASL: los nodos enlazados en este momento, con indicativo y ciudad (del directorio de AllStar), modo, dirección, tiempo conectado, IP y quién está hablando; un resumen con los nodos alcanzables en toda la red; botones para **conectar** (transceptor, monitor o monitor local) y **desconectar** uno o **todos**; y tus **favoritos** como mini tarjetas, con el número de nodo a la izquierda y su descripción abajo (conectan en el modo elegido junto al botón Conectar). La primera vez se importan de AllScan; después el administrador los edita en HAMNA (✏️ Editar), porque el archivo de AllScan es de www-data. El bot usa la misma lista. Un **buscador de nodos** consulta el directorio de AllStar por indicativo o número de nodo (por cómo empiezan: `XE` trae todos los nodos XE…, `XE2MBE` tus nodos) o, con 3 letras o más, por descripción o lugar, y conecta cualquier resultado en el modo elegido. Los resultados y los favoritos dicen si cada nodo está en línea: **● En línea** (registrado en AllStar y responde), **● Sin resp.** (prendido y registrado, pero no acepta conexiones de fuera, casi siempre porque falta reenviar el puerto UDP 4569 en su router; él sí puede conectarse a ti) o **○ Apagado** (no está registrado). HAMNA lo revisa con el DNS de AllStar y un POKE de IAX, y lo recuerda un par de minutos. El administrador puede agregar un resultado a los favoritos con **☆ Agregar a favoritos** (o quitarlo con **⭐ En favoritos**). **✏️ Editar** abre los favoritos como lista: cambias el nombre de cada uno ahí mismo, los arrastras (o usas ↑ ↓) para ordenarlos, 🗑 para quitar, y agregas nuevos buscando en el directorio. Los favoritos se pueden organizar en **categorías** (por ejemplo «Nodos XE» o «Nodos Amigos»): cada nodo está en una, el Dashboard las muestra como **pestañas** (Todos + una por categoría, y recuerda la última), cada categoría con su color y, en Todos, en su propio recuadro con cuántos nodos tiene y cuántos están conectados; los favoritos van debajo de los enlaces directos; la tabla de enlaces directos tiene títulos de columna y muestra el grupo de favoritos de cada nodo, el editor tiene una sección por categoría (renombrar, ordenar, borrar, arrastrar nodos entre ellas) y **☆ Agregar a favoritos** pregunta en cuál, o crea una nueva. En el bot de Telegram, 🔗 Conexiones muestra primero las categorías y luego sus nodos. Hasta 120 favoritos en 30 categorías. Si el Asterisk tiene varios nodos, se elige cuál ver. Se actualiza cada 4 s solo con la pestaña abierta.

**Historial de conexiones** (Dashboard, debajo de los enlaces directos): una línea de tiempo de cada enlace del nodo — cuándo se conectó, si fue entrante o saliente, modo, IP y quién lo pidió (Dashboard y usuario, Telegram, el bot del hub o un evento programado); los intentos fallidos (el nodo no respondió o no terminó de conectar); y, al desconectarse, cuánto duró. También registra los enlaces hechos por DTMF o por otros nodos, guarda 90 días y puede mostrar las últimas 24 horas, 7 o 30 días, o solo los fallidos, entrantes o salientes.

**En IRLP** la pestaña muestra a qué nodo o reflector está conectado (de `$LOCAL/active`), con la IP, el puerto y el formato de audio; el estado del radio (COS y PTT) y si HAMNA está transmitiendo, leídos cada 1.5 s; y los **otros nodos del mismo reflector**, según status.irlp.net (esa página se actualiza cada pocos minutos, así que una conexión de unos segundos no alcanza a aparecer).

**Control del nodo IRLP** (pestaña Dashboard; reemplaza a IRLPvCON): conectar a un nodo o reflector escribiendo el número o con un clic en un **favorito**, y desconectar; **habilitar o deshabilitar** el nodo; activar o desactivar la **desconexión por inactividad** (`$LOCAL/timeout`); encender o apagar las salidas **AUX1–3**; ejecutar un **código DTMF** como si llegara por el radio; y ver la **bitácora de IRLP** (`/home/irlp/log/messages`). Los controles son para operador y administrador, solo lectura únicamente los ve, y los favoritos los edita el administrador. La primera vez se importan los favoritos de IRLPvCON. Todo pasa por `bin/hamna-irlp` como el usuario `repeater`, que solo acepta esos comandos con valores validados.

**Apagar IRLPvCON** (**Ajustes → Sistema → IRLPvCON**, administrador, solo en IRLP): un botón apaga la consola vieja o la vuelve a encender. HAMNA cambia su `.htaccess` (en `/var/www/html/irlpvcon/` y `/usr/lib/cgi-bin/irlpvcon/`) por `Require all denied` y guarda el original como `.htaccess.hamna-antes`; al encender lo restaura exacto. No necesita root ni reiniciar Apache.

**Ajustes → Avisos de conexión**: cuando un nodo se conecta o se desconecta, HAMNA puede decirlo con voz en el radio de este nodo (solo local, esperando canal libre; no en un nodo *sin radio propio*) y mandarlo por Telegram. Cada evento tiene su casilla y su frase: ↘ *otro nodo se conectó al mío*, ↗ *mi nodo se conectó a otro* y 🔌 *se desconectó un nodo*. Las frases llevan `{indicativo}`, `{ubicacion}`, `{descripcion}`, `{nodo}`, `{mi_nodo}` y `{duracion}` (de la lista de nodos de AllStar, `astdb.txt`); lo que no se sabe se quita sin dejar comas sueltas y la voz dice los números de nodo dígito por dígito. **▶** hace oír la frase antes de guardar. Se cuelga del historial de conexiones (cada 3 s): no toca rpt.conf, ve las conexiones que no pasan por HAMNA y convive con los avisos de ASLSCAN. El mismo nodo con el mismo evento no se repite antes de 60 s. **El anuncio de ASL** («node 2000 connected to node…») se puede apagar desde ahí: pone `telemdefault = 0` en la sección de tu nodo (antes guarda una copia de rpt.conf) y al encenderlo regresa lo que había. Funciona al reiniciar Asterisk: una franja en todas las pestañas avisa cuando rpt.conf tiene cambios que Asterisk no ha cargado (también si se editó a mano) y **Aplicar ahora** lo reinicia cuando no hay nada al aire, revisando que el nodo vuelva (si no, regresa el rpt.conf anterior).

**Conexiones automáticas de un evento** (Eventos → detalle → abajo): conectar o desconectar enlaces antes de empezar y al terminar.

| Sistema | Conectar | Desconectar |
|---|---|---|
| ASL / HamVOIP | `rpt cmd <nodo> ilink 3` (transceptor), `2` (monitor), `8` (monitor local) o `13` (permanente) | `ilink 1 <nodo>` o `ilink 6` (todos); si un enlace permanente sigue conectado, `ilink 11 <nodo>` |
| IRLP | `$SCRIPT/decode <nodo o reflector>` | `$SCRIPT/end` |

"N min antes" se adelanta solo cuando el evento está programado; si lo lanzas a mano, se hace al iniciar. Las de "al terminar" corren también si detienes el evento.

**Conexiones propias de una programación** (Programación → 🔗 en la tarjeta): una programación puede usar las conexiones **del evento** (como siempre) o **propias**, con el mismo formulario. Así el mismo boletín se enlaza los lunes a un hub y los jueves a otro sin duplicar el evento. *Copiar las del evento* parte de ellas. Las propias solo valen cuando esa programación lanza el evento; a mano, el evento usa las suyas.

**Conexión de un anuncio o de los avisos** (el editor del anuncio → *Dónde*, y Programación → 📣 Avisos → *Cómo se dicen*): 🔗 *Conectar a otro nodo antes de decirlo*. Cuando le toca y el canal está libre, conecta a ese nodo (ASL con su modo, o IRLP), espera unos segundos a que el enlace quede y a que el canal vuelva a estar libre (hasta 2 min), lo dice y, si está marcado *Desconectar al terminar*, desconecta ese nodo. Solo deshace lo que hizo: si el nodo ya estaba conectado a ese (o IRLP estaba conectado a otro), o HAMNA no puede saber qué hay conectado, no conecta ni desconecta nada. Si durante el anuncio un evento o alguien pide ese mismo nodo desde HAMNA (la página o el bot), el anuncio ya no lo desconecta; lo que se pide por DTMF no siempre se puede saber. Si empieza un evento mientras el anuncio está conectando o entre dos tramos, el anuncio le cede el turno y desconecta; si ya está al aire, el evento espera. Si después de varios intentos no puede desconectar, queda en la bitácora, y si HAMNA se reinicia a medio anuncio, desconecta ese enlace al volver (solo si fue hace menos de 15 min, el equipo no se reinició y es el mismo enlace). Aquí no hay *desconectar todo*. Al terminar desconecta ese nodo aunque alguien de allá esté hablando. Solo aplica cuando sale por 🌐 Net; la bitácora dice qué hizo (🔗 conectó a… / ya estaba conectado…).

### Escuchar en vivo

Con la bocina **🔊** de la tarjeta de abajo (junto al contador) se escucha el nodo desde la página, en la computadora o el celular: lo que transmite HAMNA, los reportes de los colegas y los nodos enlazados. Llega con 1 a 2 segundos de retraso, en calidad de radio (8 kHz) y gasta unos 64 kbps por persona. Pueden escuchar hasta 8 personas a la vez; cualquier usuario, incluso de solo lectura.

Para activarlo, agrega esta línea en la sección de tu nodo en `/etc/asterisk/rpt.conf` (ASL3 y HamVOIP) y reinicia Asterisk **cuando no haya emisión** (`sudo systemctl restart asterisk`; en ASL3 nunca uses `rpt restart`):

```
outstreamcmd = /opt/hamna-web/bin/hamna-live
```

app_rpt le pasa el audio del nodo a ese pequeño programa, que lo reenvía a HAMNA Web dentro del mismo equipo (127.0.0.1:8091). Si HAMNA Web está apagado, el audio simplemente se descarta: nunca detiene a Asterisk. HAMNA lo convierte a µ-law solo mientras alguien escucha (≈1 % de CPU en una Raspberry Pi 4) y el navegador lo reproduce sin complementos. En **Ajustes → Sistema** se ve si llega audio y quién está escuchando.

**Con [ASLSCAN](https://github.com/xe2mbe/aslscan) en el mismo nodo** (el Dashboard de HAMNA como programa aparte): `rpt.conf` acepta un solo `outstreamcmd`, y desde la 1.42 `hamna-live` también le manda el audio a ASLSCAN (127.0.0.1:8096), así que una sola línea sirve para los dos (el `aslscan-live` de ASLSCAN hace lo mismo al revés). En IRLP, ASLSCAN usa el mismo derivador. Un hub con HAMNA también acepta los respaldos automáticos y los reportes del panel de nodos de los nodos con ASLSCAN.

**En IRLP** se enciende desde la página: **Ajustes → Sistema → Audio en vivo** (administrador). HAMNA agrega un bloque marcado en `/home/irlp/.asoundrc` que deriva lo que IRLP reproduce hacia `bin/hamna-live-irlp` y lee el receptor con `arecord` (dsnoop), sin quitarle la tarjeta de sonido a IRLP. Al encender prueba la salida y el receptor y, si algo falla, deja todo como estaba. Viene apagado; también se maneja con `/opt/hamna-web/bin/hamna-irlp-envivo on|off|status`, y el desinstalador quita el bloque.

### Grabaciones

Graba lo que se escucha en el nodo (lo que recibe y lo que transmite), por ejemplo la **toma de reportes** después del boletín. Usa el mismo audio de [Escuchar en vivo](#escuchar-en-vivo), así que necesita `outstreamcmd` (ASL) o el audio en vivo encendido (IRLP).

- Se inicia a mano, desde el bot (`/grabar`) o sola al terminar o al iniciar un evento (Ajustes). Mientras graba, la barra de abajo muestra **REC**.
- Los silencios largos no se graban (se dejan pausas de hasta 1 s), así la grabación queda corrida. Termina sola tras N minutos sin actividad (5 por omisión) o al llegar al tope (180 min), y se recorta el final.
- Se guarda en MP3 si el nodo puede (si no, WAV) con un título como «Boletín Dominical 46 · Toma de reportes», en la pestaña **Grabaciones**. Se borran solas después de 30 días (ajustable).
- Opcional: avisos de Telegram al empezar y terminar, y el audio mandado al grupo de avisos.

### Sincronizar eventos entre nodos

Sirve para que otro nodo retransmita un evento sin que nadie le pase los audios. Ejemplo: el nodo de Tijuana retransmite el Boletín Dominical que se arma en el hub.

**En el nodo que comparte** (evento → **Compartir con otros nodos**): un administrador crea un **código de acceso** y se lo pasa al otro nodo junto con la dirección de su HAMNA. El código es de **solo lectura**, sirve **solo para ese evento** (no permite entrar a la página) y se puede revocar; ahí mismo se ve cuándo y desde qué IP se usó.

**En el nodo que recibe** (su evento, por ejemplo "Retransmisión" → **Sincronización desde otro nodo**):

1. Dirección del HAMNA de origen (p. ej. `https://299081.nodes.allstarlink.org/hamna/`) y el código. **Probar conexión** muestra el evento, cuántas secciones tiene y su tamaño.
2. **Cuándo sincronizar**: días y hora, y/o "N horas antes de cada programación de este evento". Siempre está el botón **Sincronizar ahora**.

Al sincronizar:

- se copia el orden de las secciones, sus nombres, textos y el número de edición (`{numero}`);
- **solo se descargan los audios que cambiaron** (se comparan por su huella sha256);
- las secciones de voz (Entrada, Salida) se copian una vez y quedan como **📌 locales**: este nodo puede poner su propio texto y la sincronización no las toca. Cualquier sección se puede marcar o desmarcar como local;
- las secciones que se quitan en el origen se quitan aquí;
- si el origen no responde o el código fue revocado, **se conserva lo de la vez anterior**;
- con HTTPS y certificado propio (el de fábrica de ASL3), la primera vez se guarda la huella del certificado y después se comprueba en cada conexión.

El nodo que recibe necesita llegar al puerto 443 (o 80) del nodo que comparte.

### Panel de nodos

Cada HAMNA puede reportarse a un **hub** (el nodo central del club) cada 60 s; en la pestaña **Nodos** del hub aparece una tarjeta por nodo con:

- estación, número, tipo (ASL3/ASL/HamVOIP/IRLP) y versión (verde si está al día, naranja si hay que actualizar);
- qué está al aire o el próximo evento, si está grabando, la salud del equipo, CPU/RAM/disco/temperatura y el último respaldo recibido;
- **Editar** (administrador): la dirección del dashboard del nodo en la red local y en internet. Clic en el nombre lo abre: la local si entraste al hub desde la red local, la de internet si no. Solo se usan las direcciones guardadas en el hub, nunca las que mande el nodo.

Para reportar, en el nodo: **Ajustes → Nodo → Panel de nodos**, marcar "Reportar el estado de este nodo a un hub" y poner la dirección y el código del hub (si se dejan vacíos, se usan los del respaldo a otro nodo). Cada nodo ve en su propia pestaña solo su tarjeta y las de quienes le reportan; el panel completo está en el hub. Si un nodo deja de reportar más de 10 min (ajustable), el hub manda aviso por Telegram y otro cuando vuelve. "🗑 Quitar del panel" borra la tarjeta.

**Controlar otros nodos desde el bot del hub.** Basta un bot para todos: en cada nodo, **Ajustes → Nodo → Panel de nodos**, marca también "Permitir que el hub controle este nodo". El nodo le pregunta al hub todo el tiempo si hay órdenes (siempre llama él, así funciona detrás de cualquier router). En el bot del hub, **🗺 Nodos** muestra los nodos que puedes usar; toca uno para 🩺 estado y salud, 🔗 conexiones (conectar con tus favoritos o por número, cambiar el modo, desconectar), 📢 anuncios (transmitir ya por RF o RF + Net, pausar), 🌤 clima y alertas (ASLSCAN) y 📡 emisiones (HAMNA: transmitir un evento, detener, grabar). Los permisos son por nodo: en el hub, **Nodos → 🎛 Bot** en cada tarjeta — los administradores controlan todo; a cada usuario se le da "Ver" o "Controlar" nodo por nodo. Cada nodo queda ligado al código de acceso con que se presentó, así otro código no puede hacerse pasar por él.

### Avisos por Telegram

En **Ajustes → Avisos** (administradores) HAMNA puede mandarte un mensaje de Telegram cuando algo falla:

- ❌ un evento no pudo iniciar o terminó con error;
- ⚠ la **revisión 30 minutos antes** de cada evento programado encontró un problema: secciones sin audio, el nodo no responde, falta la clave de Azure para las voces que se regeneran, poco disco, o la última sincronización falló;
- ❌ falló una sincronización automática desde otro nodo o un respaldo automático;
- opcional, apagado de fábrica: 📢 un anuncio se saltó (el canal siguió ocupado) o falló (la voz, el audio o el texto desde una dirección);
- ⚠ la salud del equipo empeoró (ver [Salud del equipo](#salud-del-equipo-y-diagnóstico)), un nodo del panel dejó de reportar, o un motor de voz falló;
- opcional: N minutos antes de cada evento programado (uno o varios avisos), resumen al iniciar y al terminar, cada sección que empieza, grabaciones, y cuando un colaborador sube su audio.

**Probar avisos** manda un mensaje simple o un ejemplo de cada tipo con datos de un evento real.

Para configurarlo: crea un bot con **@BotFather** (`/newbot`), pega su token, escríbele algo al bot (o agrégalo a un grupo) y usa **Buscar mi chat**; guarda y prueba con **Enviar prueba**. Para que los avisos lleguen con el logo de HAMNA, en @BotFather usa `/setuserpic` y mándale [`hamna/static/icon-512.png`](hamna/static/icon-512.png). Cada mensaje dice de qué estación y nodo viene; el mismo aviso no se repite en 15 minutos, y los envíos van en segundo plano (nunca detienen una transmisión).

### Bot de Telegram

Con **"El bot responde comandos"** activado (Ajustes → Avisos) (solo en un nodo por bot), el mismo bot también responde. Cada usuario lo **vincula** desde Mi perfil con un código de 6 dígitos, y el bot le ofrece lo que su rol permite:

- **Menú con botones** (📋 Menú, `/menu`): estado, próximo evento, salud, historial, nodos, transmitir un evento y grabar, con confirmación antes de actuar.
- Comandos: `/estado`, `/proximo`, `/salud`, `/historial`, `/nodos` (en el hub), `/grabar [título]`, `/ayuda`.
- Botones en los avisos: "siguiente sección" y "detalles" al iniciar; "transmitir ya" y "saltar esta vez" en el aviso del próximo evento.
- **Colaboradores**: mandan su audio o nota de voz (hasta 20 MB) y eligen la sección; reciben recordatorio días antes si no lo han subido y un mensaje cuando su sección salió al aire. Los administradores pueden cambiar así cualquier sección.
- **🤝 Colaboración** (en el menú): los eventos, primero los que salen pronto, y en cada uno sus secciones en orden, con duración y si ya se actualizaron. Al tocar una sección se puede mandar el audio nuevo, cambiar el texto de una de texto a voz (o generar la voz otra vez), escucharla o regresar a la versión anterior. El colaborador ve los eventos donde sale y edita solo sus secciones. El operador y el administrador editan cualquiera, pueden **agregar una sección nueva** al final del evento (de audio o de texto a voz), **cambiarla de lugar** (↕ Mover de lugar: subir, bajar, al inicio o al final) y **borrarla** (quitarla solo de ese evento o borrarla por completo con su audio).
- El menú ☰ de Telegram solo trae `/menu` y `/start`; todo lo demás está en los botones del menú (los comandos siguen funcionando si se escriben).
- **🔗 Conexiones** (en Nodos): los enlaces del nodo con su modo y tiempo conectado; conectar como transceptor, monitor o monitor local eligiendo de tus **favoritos** o escribiendo el número; cambiar el modo, desconectar uno o todos. En IRLP: conectar a un nodo o reflector (con tus favoritos de IRLP), desconectar, y habilitar o deshabilitar el nodo.
- **Respaldo por Telegram**: el respaldo automático (sin audios, hasta 49 MB) les llega en privado a los administradores vinculados.

### Usuarios y seguridad

| Rol | Puede |
|---|---|
| Administrador | Todo: Ajustes, Cron, logo, usuarios, respaldos, compartir y configurar sincronizaciones |
| Operador | Transmitir, programar, editar eventos y secciones, conectar y desconectar nodos, sincronizar a mano, grabar, ver el cron |
| Solo lectura | Ver estado, programación, eventos, secciones y conexiones; escuchar en vivo |
| Colaborador | Solo su página **Mis secciones**: subir el audio de las secciones que le asignan (desde la página o por Telegram), ver las tarjetas y detalles de los eventos donde salen, y escuchar la sección o el evento completo |

- El servidor revisa el rol en cada acción; la página además esconde lo que el rol no puede usar.
- La bitácora y el historial de transmisiones registran quién hizo cada cosa y desde qué IP (detrás de Apache se usa la IP real del visitante).
- 5 contraseñas malas para un usuario desde una IP, 20 desde una IP, o 30 para un usuario desde cualquier IP, bloquean 15 minutos. En el bot, 5 códigos de vinculación equivocados bloquean esa cuenta de Telegram 15 minutos. Un administrador puede desbloquear en Ajustes → Usuarios; reiniciar el servicio también limpia los bloqueos.
- Las sesiones duran 30 días desde el último uso (tope 90) y con https la cookie va marcada como `Secure`. Las abiertas se ven en **Mi perfil** (las propias) y **Ajustes → Usuarios** (todas) y se pueden cerrar. Cambiar la contraseña o desactivar a un usuario lo saca al instante. De cada sesión solo se guarda la huella de su código.
- No se puede borrar, desactivar ni quitar el rol al último administrador activo.
- La página no se deja meter en un iframe de otro sitio, y sin sesión no acepta archivos.
- Con Apache, la página solo se abre por `https://…/hamna/` (la contraseña viaja cifrada) y el 8090 escucha solo dentro del nodo. Para entrar al 8090 desde fuera del nodo (no recomendado), instala con `--listen-all`, o usa un túnel SSH: `ssh -L 8090:127.0.0.1:8090 usuario@nodo`.


**Lista para quien instala**

1. Instala con `--no-cron` si nadie necesita editar el cron desde la página (la pestaña Cron corre comandos como root).
2. Contraseñas largas y únicas para los administradores; usuarios **operador** para el día a día.
3. Siempre por https (el Apache del nodo) o por túnel SSH; nunca reenvíes el 8090 en el router. Con `--listen-all` o en IRLP el instalador abre el 8090 solo a la red local (10.x, 172.16–31.x, 192.168.x), y la página avisa si entras por http sin cifrar.
4. Trata cada respaldo como secreto: lleva todas las claves. O hazlo **🔑 sin claves** (Ajustes → Respaldo: una casilla en la descarga y una por destino del respaldo automático, marcada de fábrica para la nube y Telegram): no lleva las claves de los servicios ni el acceso a la nube, y al restaurarlo el nodo conserva las suyas. La `secret_key` del nodo nunca va en un respaldo.
5. Baja la etiqueta del release, revisa su SHA-256 (en las notas del release) y lee `install.sh` en lugar de `curl | sudo bash`.
6. El **AMI de Asterisk (puerto 5038)** no debe verse desde internet: **Salud** avisa si escucha fuera de 127.0.0.1.

### Acceso desde el celular (QSO One, DVSwitch Mobile, iaxRpt, Zoiper)

**Ajustes → Celulares** (nodos AllStar, solo administradores) maneja a las personas que entran al nodo con una aplicación por IAX2. No son los usuarios de la página.

- **Radio** (contexto `iaxrpt`): aplicaciones con botón de PTT — QSO One (*Networks → IAX Direct*), DVSwitch Mobile (modo IAXRpt), iaxRpt. **Teléfono** (contexto `iax-client`): Zoiper y DVSwitch Mobile en modo teléfono; aparecen como `INDICATIVO-P`. Al cambiar el tipo se conserva la contraseña.
- Cada persona tiene su indicativo (el que se ve en el Dashboard), su usuario (distingue mayúsculas) y su contraseña. **📱** muestra sus datos de conexión, listos para copiar y mandar por un medio privado.
- **Dirección del nodo**: la dirección y el puerto UDP que cada quien pone en su aplicación. El router debe mandar ese puerto al de Asterisk (`bindport` en iax.conf, normalmente UDP 4569).
- En ASL3 se guardan en `custom/iax/iaxrpt-users.conf` e `iaxclient-users.conf`; en nodos sin esas plantillas (HamVOIP, ASL2), al final de `iax.conf`. Solo cambia la sección de ese usuario. Antes se guarda una copia en la carpeta de datos (`iax/`, las últimas 10 de cada archivo) y se aplica con `iax2 reload`, que no reinicia Asterisk ni corta a nadie. Si Asterisk no lo carga, se regresan los archivos anteriores.
- Estos usuarios pueden transmitir por tu nodo y no pasan por las listas de permitidos y bloqueados: da acceso solo a radioaficionados con licencia. Si borras a alguien que está conectado, sigue hasta que se desconecte. Asterisk guarda estas contraseñas sin cifrar, y no van en los respaldos de la página.

### Cron

La pestaña **Cron** muestra y edita las tareas programadas del nodo: el crontab de asterisk (y de otros usuarios que tengan uno), y en IRLP `custom/custom.crons` (el crontab de repeater se vuelve a armar solo cada día a las 3:00 con `irlp.crons` + `custom.crons`). El crontab de **root**, `/etc/crontab` y `/etc/cron.d` se muestran en solo lectura: el de root se edita en el nodo con `crontab -e`.

Cada cambio se valida, se rechaza si la tabla cambió mientras la editabas y guarda antes la versión anterior en `/var/backups/hamna-cron/`. Para esto el instalador crea `/etc/sudoers.d/hamna-web`, limitado a los ayudantes `/opt/hamna-web/bin/hamna-cron` y `hamna-irlp`. Un administrador de la página puede programar comandos como esos usuarios (p. ej. asterisk): dale ese rol solo a quien corresponda y usa contraseñas fuertes. Los operadores ven el cron pero no lo editan. Para no dar ese permiso, instala con `--no-cron`.

### Respaldos

**Ajustes → Respaldo** (administradores), en tres pestañas:

- **Descargar y restaurar**: un `.tar.gz` con eventos, secciones, programación, usuarios, ajustes (con las claves), logo, fotos y audios de pausa; los audios de las secciones son opcionales. Se arma mientras se descarga, sin ocupar espacio en la SD. **Restaurar** valida el archivo y la base de datos, mueve lo actual a `/var/lib/hamna/antes-de-restaurar-<fecha>/` (guarda los 2 últimos), puede **conservar los datos propios del nodo** (número, tipo, logo, conexión con Asterisk/IRLP) y reinicia el servicio solo.
- **Automático**: cada día a la hora elegida (espera si hay algo al aire), **a otro nodo HAMNA**, **a la nube** (Google Drive u OneDrive, con rclone; se pega el token de `rclone authorize`) y/o **por Telegram**. Los audios de las secciones solo se mandan cuando cambiaron desde el último respaldo con audios. **Respaldar ahora**, estado del último respaldo y aviso si falla.
- **Recibir de otros nodos**: el nodo que guarda crea un código de acceso para cada nodo que le respalda. Conserva varios respaldos sin audios y 2 con audios por nodo (en `/var/lib/hamna/respaldos/<nodo>/`) y los ofrece para descargar. La conexión comprueba la huella del certificado.

### Salud del equipo y diagnóstico

- **Salud del equipo** (cada minuto, sin root): errores de la tarjeta SD (dmesg y ext4), disco en solo lectura, una prueba de escritura cada 10 min, **bajo voltaje**, temperatura, disco y memoria. Si algo empeora llega un aviso por Telegram con qué hacer, un recordatorio cada 12 h y otro cuando se normaliza; la barra lateral muestra la insignia **Revisar**. Un apagado sin cerrar (corte de luz) queda solo como nota.
- **Revisar este nodo** (Ajustes → Sistema): nodo, audio en vivo (`outstreamcmd`, con los comandos para copiar), audios de pausa y de secciones legibles, voces (si la clave de Azure da 401 busca la región correcta y ofrece cambiarla; clave, voz y cuota de ElevenLabs), Telegram, respaldo automático, salud, hora y versión, cada cosa con cómo arreglarla.

### API para scripts

La página usa una API JSON en `https://<nodo>/hamna/api/` que también puede usar un script:

1. Entra una vez y guarda la cookie: `curl -sc c.txt -H "Content-Type: application/json" -d '{"usuario":"USUARIO","password":"CLAVE"}' https://<nodo>/hamna/api/login`
2. Manda la cookie en cada petición (`-b c.txt`) y, en todo lo que no es GET, la cabecera **`X-HAMNA: 1`** (la defensa CSRF: sin ella la petición se rechaza con 403).
3. Las subidas van como `multipart/form-data`: los campos, o un campo **`datos`** con JSON, más **`archivo`** con el audio.

```
# Una sección de voz (texto_tts) o de audio (archivo); tipo: TTS | Audio | Sonido
curl -sb c.txt -H "X-HAMNA: 1" -F nombre="Episodio 1" -F tipo=Audio -F archivo=@ep1.wav \
     -F descripcion="Notas" https://NODE/hamna/api/secciones
# Un anuncio programado: datos es JSON (los mismos campos del editor), archivo si tipo=audio
curl -sb c.txt -H "X-HAMNA: 1" -F 'datos={"nombre":"Net","tipo":"tts","texto":"{saludo}…","modo":"horas","horas":[{"h":"21:00","red":true}],"dias":"0123456"}' \
     https://NODE/hamna/api/anuncios
```

Usa un usuario con el rol adecuado (operador o administrador) y, desde fuera del nodo, siempre https. Las duraciones vienen en segundos con 2 decimales.

### Archivos

| Ruta | Qué hay |
|---|---|
| `/opt/hamna-web/` | El programa, `install.sh`, `update.sh` y `uninstall.sh` |
| `/var/lib/hamna/hamna.db` | Base de datos: secciones, eventos, programación, usuarios, sincronizaciones |
| `/var/lib/hamna/settings.json` | Ajustes (incluida la clave de Azure) |
| `/var/lib/hamna/audios/` | Audios de las secciones (`anteriores/`: versiones anteriores); `sonidos/` los de la pausa; `cache/` las versiones para el aire |
| `/var/lib/hamna/grabaciones/` | Grabaciones |
| `/var/lib/hamna/respaldos/` | Respaldos recibidos de otros nodos |
| `/var/lib/hamna/fotos/` | Fotos de perfil |
| `/var/lib/hamna/hamna.log` | Bitácora |
| `/var/backups/hamna/` | Respaldos que hace el instalador antes de cada actualización (los últimos 5) |
| `/var/backups/hamna-cron/` | Versiones anteriores de las tablas del cron |
| `/etc/apache2/conf-available/hamna-web.conf` | Publicación en `/hamna/` (HamVOIP: `/etc/httpd/conf/extra/hamna-web.conf`) |
| `/etc/sudoers.d/hamna-web` | Permisos limitados para cron e IRLP |

### Problemas comunes

| Síntoma | Qué revisar |
|---|---|
| El `playback` suena en el hub pero no en los nodos enlazados | `duplex = 0` sin `linktolink = yes` en `rpt.conf` (ver [Cómo sale al aire](#cómo-sale-al-aire)) |
| "PREPARANDO" por varios minutos | Se están nivelando audios largos que no se habían preparado; desde la 1.6 se preparan al agregarlos, así que pasa solo la primera vez |
| Olvidaste la contraseña | `sudo hamna-web-passwd TU_USUARIO` en la terminal del nodo |
| "Demasiados intentos" al entrar | Espera 15 min, pide a un administrador que desbloquee, o `sudo systemctl restart hamna-web` |
| `hamna-web-passwd admin` decía "al menos 6 caracteres" | Versiones anteriores a la 1.6.8 tomaban esa palabra como contraseña; actualiza |
| El actualizador dice "is on air" o "preparing audio" | Espera a que termine; no se instala a media transmisión (o usa `--force`) |
| Apache muestra `AH00558: Could not reliably determine the server's fully qualified domain name` | Es solo un aviso; se quita con `ServerName mi-nodo` en la configuración de Apache |
| La sincronización dice que el certificado cambió | El nodo de origen renovó su certificado: en la configuración de la sincronización vuelve a "Probar conexión" y guarda |

### Diferencias con HAMNA Desktop

- Mismo esquema de base de datos y mismas variables de voz, más `{fecha_larga}`, `{saludo}`, `{despedida}`, `{numero}`, `{emision}`, `{emision_anio}`, `{anio}` y `{nodo}`.
- Voces: Azure (igual que Desktop), Google Cloud, ElevenLabs, Piper (`asl3-tts`, voz neuronal local en ASL3) y eSpeak NG. No hay SAPI5. En HamVOIP no hay voces locales.
- El intervalo entre secciones es un ajuste aparte (en Desktop era la misma duración que la pausa).
- No se pueden programar dos eventos a la vez en el mismo minuto: el segundo detiene al primero.

### Desarrollo

Sin dependencias: el servidor web está hecho con la librería estándar (`hamna/web.py`) y el código es compatible con Python 3.5 a 3.14. La página es HTML, CSS y JavaScript sin bibliotecas externas; los textos están en español en el código y `hamna/static/i18n.js` los traduce al inglés en el navegador (si agregas textos, agrégalos también a su diccionario).

```bash
set HAMNA_DATA=%TEMP%\hamna
python -m hamna --init backend=simulado
python -m hamna --set-password prueba123 --user admin
python -m hamna --port 8090
```

El modo `simulado` no transmite nada, solo respeta los tiempos.

**Publicar una versión** (lo que ven los nodos como actualización):

```bash
# 1. subir VERSION en hamna/__init__.py y los ?v= de hamna/static/index.html
git commit -am "Release v1.8.0"
git tag v1.8.0
git push origin main v1.8.0
```

Lo que se sube a `main` sin etiqueta no se ofrece a los nodos. Para convertir audio necesita `ffmpeg` en el PATH; para las zonas horarias en Windows, el paquete `tzdata` de Python.

| Módulo | Qué hace |
|---|---|
| `app.py` | Rutas de la API |
| `web.py` | Servidor HTTP, sesiones y roles |
| `engine.py` | Programador y transmisión |
| `backends.py` | ASL / IRLP / simulado |
| `irlpnet.py` | IRLP: el audio también al reflector o nodo conectado (imike + relevo) |
| `audio.py` | Conversión y nivelación |
| `tts.py` | Voces |
| `auth.py` | Usuarios, sesiones y bloqueos |
| `tz.py` | Zonas horarias |
| `sessions.py` | Pestaña Dashboard (`rpt xnode`; IRLP con status.irlp.net) |
| `links.py` | Conexiones automáticas |
| `conexaviso.py` | Avisos de conexión (voz, Telegram, el anuncio de ASL) |
| `rptconf.py` | Cambios a rpt.conf, cambios sin aplicar, reiniciar Asterisk |
| `share.py` / `sync.py` | Compartir y sincronizar eventos entre nodos |
| `numeracion.py` | Numeración automática de emisiones |
| `export.py` | Exportar secciones a un archivo |
| `sysmon.py` / `health.py` | Monitor y salud del equipo |
| `diagnose.py` | Revisar este nodo |
| `updates.py` | Aviso de actualizaciones |
| `notify.py` / `bot.py` | Avisos y bot de Telegram |
| `live.py` | Audio en vivo (recibe de `bin/hamna-live` y `bin/hamna-live-irlp`) |
| `grabar.py` | Grabaciones |
| `hub.py` | Panel de nodos (latidos) |
| `backup.py` / `autobackup.py` | Respaldo, restauración y respaldo automático |
| `cron.py` | Pestaña Cron |

## Licencia

HAMNA es software libre: puedes redistribuirlo y modificarlo bajo los términos de la
[Licencia Pública General de GNU, versión 3](LICENSE) (GPL-3.0) publicada por la Free Software Foundation.

Copyright © 2026 Helliud Bueno Moreno, XE2MBE, y colaboradores.

Las contribuciones (*pull requests*) se aceptan bajo la misma licencia.
