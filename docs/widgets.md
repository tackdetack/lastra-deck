# Deck widgets

Use **Page builder → Widget package** to preview [versioned widget packages and supported iCUE replacements](widget-packages.md). The editor shows the provider requirements and omitted features before you add a copy.

Open the profile editor and choose **Page widgets** or **Bar widgets**. Use **Search widgets** to find a type by name or provider. Select it to see its requirements, settings, and a preview with sample data. For an empty slot, choose its column, row, width and height, then select **Add widget**. The persistent bar has six columns and stays visible in Deck Keys, Dashboard, and Stats.

Choose **Stack with** to put a widget in the same slot as an existing widget. Each tab has its own settings and can have a custom label. Use the arrows on the deck to switch tabs and see the selected tab. Providers run for the visible tab while that part of the deck is on screen. Choose **Own slot** to move a widget out of its stack or move the whole stack with **Edit draft layout** in Live preview.

Select the **Persistent bar** tab in the profile editor to add global keys alongside widgets. Bar keys use the same gestures, confirmation, clipboard and action settings as page keys. A hotkey in the bar can set **Allowed foreground apps** to restrict its destination. The Home, microphone and output controls are always available at the top of the display.

Select a widget under **Placed widgets** to edit, move, resize or remove it. A page widget can also be selected from the page layout. Widget edits participate in **Undo** and **Redo**. Select **Save profile** to apply them on the deck. Create several instances of the same type to show different readings or to use different sizes.

## Expand a widget and show live status

Enable **Show expand button** on a widget. Its side button opens the same live controls across the panel. **Back to layout** returns in one tap. The toolbar also offers the available Home, Pages and Tools controls. Other mounted widgets release their subscriptions while covered. Switching away from a focused tile closes it.

Set **Status banner while visible** to monitor all microphones muted, OBS streaming or OBS recording. This is off by default. The strip stays visible only while the widget and the reported status are active. Tap the strip to dismiss it for that state. An expired microphone reading or disconnected OBS source clears the corresponding indication.

## Conditional visibility

In the editor choose **Show widget**. The default is **Always**. Conditions can use the current app name shown on the deck, unacknowledged alerts, availability of service checks, a confirmed outage, active production timers, Gaming, view-only mode, orientation or minimum window width in CSS pixels. App names match in full and ignore case. Lastra keeps the most recent foreground app during a brief switch to the panel. Use these conditions for presentation only.

Choose **Preview when condition is false** to check the empty state. Hidden cards stop receiving readings. Stacks only show matching tabs and disappear if no tab matches. The slot stays reserved by default. Enable **Move matching tiles into the empty slot** on all the hidden tabs to let later widgets of the same size move forward on that surface. Keys stay in place. The original positions return when the condition matches.

## Included widgets

| Widget | Settings and requirements |
| --- | --- |
| **Weather** and **Forecast** | Both use the location and provider in **Settings → Feeds**. Choose one to three days for [Open-Meteo](https://open-meteo.com/en/docs). OpenWeather supplies only the current range. |
| **World clock** | Select local time, UTC or a city and choose the 12-hour or 24-hour clock. |
| **Live TV** | Plays configured World Monitor channels inside a normal page tile. Select a channel, tap Play, or choose muted autoplay in the widget settings. Use a larger tile (3 columns × 2 rows recommended). Only one live stream plays on the deck; playback stops when its widget is hidden. |
| **Next event** | Uses the Dashboard calendar. Scroll through today's unfinished events with their start/end times, countdowns, and individual Join buttons where supported. Enable **Time and title** to include the event name. |
| **Air quality** | Choose European or US AQI. When visible, the widget sends your Open-Meteo weather coordinates to the [Open-Meteo air quality service](https://open-meteo.com/en/docs/air-quality-api). Values are model estimates from CAMS via Open-Meteo. The time shows the last successful retrieval. |
| **Feed headlines** and **JSON value** | Select a local source slot. Tap a headline to open its HTTPS link in your browser. |
| **Now Playing** | Compact or expanded. Shows the default track reported by Windows with previous, play or pause, and next controls as available. The card uses more space for cover art in expanded mode. The persistent bar shows a compact strip. Open **Dashboard** for the full timeline. |
| **System metric** | CPU or GPU load, RAM usage, CPU or GPU temperature, or an individual device reading from LibreHardwareMonitor. Search for a sensor in the widget editor to bind its reading. Choose a stat, gauge for percentages or temperatures, or a short history graph. |
| **Audio fader** | Speakers or the default communications microphone. Set a horizontal or vertical layout and a reset percentage. The fader shows its level and updates Windows as you move it. **Reset** applies the saved percentage. |
| **Audio encoder** | Adjust the speakers or default communications microphone with relative steps. Set the normal step and reset level. **Fine** switches to a one-percentage-point step. |
| **Virtual dial** | Rotate from the inner ring for one-point steps or the outer ring for the configured fast step. Tap the dial to reset. |
| **Timers** | Lists countdowns and stopwatches with pause, resume, and remove controls. Starts a quick countdown of 1 to 180 minutes or a stopwatch. [Timers](timers.md) |
| **Quick decision** | Flip a coin, roll a six-sided die, or pick one option from a list. The built-in card lives in **Deck Keys → Tools**. Set its pick list in **Tools settings** in the desktop editor. Each list accepts two to eight distinct options, one per line. |

The editor preview starts with sample data. Turn on **Live readings** to use the deck's existing audio, telemetry, and cached media readings, or choose **Active Deck Keys** to inspect the current layout. Use **Edit draft layout** to move tiles and resize them from the bottom-right corner. You can also focus a move or resize control and use the arrow keys. Draft layout edits use the editor's Undo, Redo, and Save. The preview's deck controls are read-only.

Visible Now Playing cards and **Dashboard** share the Windows default player feed. Telemetry cards share the existing deck readings. Media and hardware readings can show availability or stale state as their source changes.

Choose **Composition** in the widget library to arrange text, icons, gauges, and graphs in a single tile. Give the composition a name, set its inner grid, and choose a position and size for each part. The builder shows a sample and reports selected readings that the PC does not currently provide. Use **Save as preset** to reuse the composition and tile size from **Saved compositions** in the same profile. Each placement has its own settings. Open **Live preview** to check the placed tile at either display orientation.

Open **Apps → Notes and checklists** for a compact reading view. Choose **Edit notes** or **Edit checklists** to add, update, or remove entries and mark tasks done. Tap a text field for the touch keyboard. **Save changes** writes the entries to the local Lastra data folder in `notes.json`. **Cancel edits** reloads the saved entries.

Checklists put high-priority items first and show completed tasks in a separate section. Tap a circle to mark a task done or reopen it immediately. When editing, cycle the priority and recurrence controls. Use the day buttons for a custom interval of 1–365 days. The next reset is at local midnight after that many calendar days, including when Lastra was closed.

In **Game counters**, choose **Edit counters → New counter** to name each round, stint, resource or attempt. Save and use the +1 and −1 controls alongside each stopwatch. Pause before resetting both the count and the elapsed time. Running stopwatches include time spent away from the view, including sleep. Lastra saves only changes, with a single timer updating the visible clocks.

## Widget sources

Choose **Edit widget sources** in **Feed headlines** or **JSON value**. Save the following structure in `widget-sources.json` with your own trusted HTTPS addresses. The profile stores a slot number from 1 to 12. Anyone loading a profile on this PC can display values from these slots. Keep sensitive data and credentials out of the sources.

```json
{
  "version": 1,
  "sources": [
    { "slot": 1, "kind": "rss", "label": "Releases", "url": "https://example.org/news.atom", "filter": "release" },
    { "slot": 2, "kind": "json", "label": "CPU", "url": "https://example.org/status.json", "field": "nodes.0.load", "format": "percent" }
  ]
}
```

RSS and Atom use feed order and an optional case-insensitive title filter. Choose one to five entries and scroll short cards. JSON fields use dots for nested values and zero-based array positions. Formats include `text`, `number` (up to two decimals), `bytes` (MiB), and `percent` (0.25 displays as 25.0%). Responses must be at most 512 KiB. Redirects and XML documents with a DTD are rejected.

Visible cards check the local configuration each minute and share each fetch for ten minutes. If a refresh fails, the last result stays visible with a stale warning for up to one hour. Links are disabled while stale. Source errors appear on the card. An invalid configuration affects all slots.

## Runtime and web embeds

Media and telemetry cards subscribe when they are visible and release their subscriptions when the last visible card leaves. Lastra keeps each web embed in a memory-only session, clears its site data between opens, and closes it when the deck hides, minimizes, or the embed stays idle for five minutes. Media playback keeps a visible embed open.

Each embed can make up to 240 HTTPS or secure WebSocket requests per minute. **Resources** shows the active usage, blocked requests, and the last embed's totals after it closes. The app's process totals include the embed renderer.

## Connectors and markets

Open **Apps → Connectors & markets → Edit connection**. The deck reads the same `widget-sources.json` file as the JSON and RSS widgets. The page shows the current mapped value or first matching headline. Add optional `commands` and `markets` arrays beside `sources`. The following example uses a fictitious quote feed and local services. Replace these with endpoints you control. Keep credentials and sensitive content out of this file and out of responses.

```json
{
  "version": 1,
  "sources": [
    { "slot": 1, "kind": "json", "label": "Sample feed", "url": "https://example.org/quotes", "field": "eur.price", "format": "number" }
  ],
  "markets": [
    { "slot": 1, "kind": "fx", "symbol": "EUR/USD", "currency": "USD", "price": "eur.price", "change": "eur.pct", "history": "eur.last", "time": "eur.time", "threshold": 2, "delayed": true }
  ],
  "commands": [
    { "id": "cue", "label": "Start cue", "kind": "osc", "address": "/cue", "args": [1, 0.5], "port": 9000 },
    { "id": "room", "label": "Read room", "kind": "mqtt", "topic": "studio/request", "payload": "status", "port": 1883 },
    { "id": "desk", "label": "Desk status", "kind": "http", "url": "http://127.0.0.1:8080/status", "payload": "{}" }
  ]
}
```

Choose up to 24 instruments. Each uses an existing JSON slot. Set `kind` to `stock`, `index`, `crypto` or `fx`. Map numeric price, daily percentage change (2 means 2%), an array of at least two historical prices in chronological order and a timestamp in epoch milliseconds or ISO 8601 with time zone. The chart uses the latest 90 prices. Set `delayed` for delayed feeds. A failed refresh or a timestamp older than 30 minutes marks the quote stale. The optional positive threshold opens an inbox alert at or above the absolute percentage and recovers when the change falls below it. Stale or missing quotes leave the last alert alone.

Keep the view visible to monitor quotes. Refresh rereads the file and uses the shared ten-minute cache. It never submits a command. Choose a command and confirm within 12 seconds to send once. Up to 16 commands are supported.

- HTTP posts a fixed JSON body (up to 4 KiB) to HTTPS or local HTTP on 127.0.0.1. No redirects, query strings or automatic credentials. The deck limits response bodies to 16 KiB and displays a short plain-text excerpt.
- [MQTT 3.1.1](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html) uses a local broker on 127.0.0.1 with a clean session and one non-retained QoS 1 publish. PUBACK confirms broker receipt. Check the device separately.
- [OSC 1.0](https://opensoundcontrol.stanford.edu/spec-1_0.html) uses a local UDP service on 127.0.0.1. Send up to eight integers, floats or printable ASCII strings. Replies must be a single message from that port within 1.2 seconds. A service can execute a command silently. Check its state before retrying.

## Matches and standings

In **Apps → Connectors & markets**, a sports card shows one live match, the next kickoff and the latest result when available. Choose **Standings** to see positions, games played and points. The selected club is highlighted. Dates use the PC time zone. The source supplies scores and standings, including any tiebreakers.

Add a JSON source and a `sports` entry in `widget-sources.json`. Replace the example address with your own HTTPS feed. Club names and competitions are exact matches. Omit `club` to follow the whole competition.

```json
{
  "version": 1,
  "sources": [
    { "slot": 3, "kind": "json", "url": "https://example.org/cup.json", "label": "Cup", "field": "season" }
  ],
  "sports": [
    { "slot": 3, "competition": "Cup", "club": "Moon" }
  ]
}
```

The example expects a feed shaped like this. Use `scheduled`, `live` or `final` for the phase. Scheduled matches need no score. Supply an explicit time zone for each kickoff.

```json
{
  "season": "2026",
  "fixtures": [
    { "competition": "Cup", "home": "Moon", "away": "Sun", "kickoff": "2026-12-14T19:00:00Z", "phase": "live", "homeScore": 2, "awayScore": 1 }
  ],
  "standings": [
    { "competition": "Cup", "rank": 1, "team": "Moon", "played": 3, "points": 9 }
  ]
}
```

The source must also provide the configured display field. Sports refreshes use the existing shared cache, at most once per minute for each slot while this page is visible. The last valid reading is marked stale on a failed refresh and expires after an hour.

## Local media and camera snapshots

Add a **Media frame** or **Camera snapshot** widget, choose **Edit widget sources** and add `frames` or `cameras` beside `sources` in the same file. Each group has its own slots 1–12. The following Windows example uses sample paths and a placeholder address.

```json
{
  "version": 1,
  "sources": [],
  "frames": [
    { "slot": 1, "folder": "C:\\Pictures\\Deck", "idle": true, "fit": "fit", "interval": 45 },
    { "slot": 2, "file": "C:\\Pictures\\Intro.webm" }
  ],
  "cameras": [
    { "slot": 1, "url": "https://camera.example.org/current.jpg" }
  ]
}
```

Select the matching slot in the widget. **Fill** crops the edges. **Fit** shows the entire frame. Choose a folder interval between 5 and 3600 seconds. A single slot can also use `idle: true` to play behind the idle clock when enabled in Appearance. Its file settings control sizing and interval there. The widget uses its own settings.

Use an absolute local path. Still images and GIFs allow up to 8 MiB each (PNG, JPEG, WebP or GIF). MP4 and WebM files up to 32 MiB play muted and loop when the installed runtime supports their codecs. Folder slideshows read only pictures in the top level, sorted by filename, with up to 4096 directory entries. Hiding a widget stops playback and releases the media. Files and paths stay on the configured PC.

For cameras, use a trusted HTTPS endpoint or loopback HTTP on 127.0.0.1 returning a PNG or JPEG up to 8 MiB. Redirects, credentials in URLs and query strings are disabled. Press **Snapshot** for a fresh image. A failed refresh leaves the previous image and a warning until you leave the view. The camera has no automatic polling or idle display. Anyone using the deck with controls enabled can request a configured snapshot.

## Touch shortcuts and multitouch input

Add **Touch modifier** to a key page or its persistent bar. Pick **Long press** or **Double tap** and assign the corresponding secondary actions in the key editor. Hold the modifier with one finger. The available keys show their label and alternate action type. Tap a highlighted key with a second finger and release it first. Releasing the modifier first cancels the chord. Other keys stay inactive until you let go. Use separate modifier widgets to expose both sets of actions.

**Radial quick menu** shows up to six available tap actions in current page order, starting at **First available key**. Tap the widget and then a label, or drag to a label and release. The wheel shifts away from screen edges. Drag back to its centre or outside, press Escape, or tap Cancel to dismiss. Both shortcuts exclude fixed editing keys, repeat, confirmation and press/release actions. Target and page checks still apply.

**Held key** (Windows) presses one configured letter, arrow, Space or F13–F24 in the foreground app until you lift your finger. For a game's push-to-talk, bind the same key in the game. For Windows microphone mute, use the separate push-to-talk button in Audio. To send two different momentary commands, assign **Actions → Add release** to an ordinary key. Leaving the key or losing its pointer runs the configured release.

**Trackpad** (Windows) uses a separate primary monitor. Slide on **Move** to position the pointer, starting at the centre. Set pointer speed between 25% and 500%. Tap a click button, or hold it with one finger while moving with another. Slide vertically on **Scroll** to turn the wheel. The surface accepts touch or pen and keeps its contacts separate from page swipes. If Windows blocks input to a privileged app, the control reports that input is unavailable.

Both widgets are optional. Hiding them, cancelling a touch, locking the session or losing the panel releases the held input. The main process also releases after one second without a heartbeat or 30 seconds of continuous contact. No polling runs when all inputs have been released.

**Multitouch pad** is a local input prototype. Move A and B independently and touch the XY area with another finger. Each area captures its own contact until release or cancellation. The widget emits a bubbling `lastra:pad` event with the widget ID, control, phase (`start`, `move`, `end` or `cancel`) and `a`, `b`, `x`, `y` values between 0 and 1. Up and right increase the values. The prototype displays the readings locally without sending commands to external devices.

## Profile JSON

Place a `widgets` array on a page or under the root `bar` object. Put global keys in `bar.keys`, using the same array format as page keys. Use a `null` for a free slot. The same widget format is used for app view configuration where supported. Use zero-based `column` and `row` values and positive cell counts for `cols` and `rows`. IDs must be unique within a layout. Each layout accepts up to twelve widgets or as many as fit in its grid.

```json
{
  "id": "gpu-load",
  "type": "system-metric",
  "settings": { "metric": "gpu", "shape": "graph" },
  "layout": { "column": 2, "row": 1, "cols": 2, "rows": 1 }
}
```

Set `type` to `now-playing` and use an `appearance` of `compact` or `expanded` for a media widget. For `system-metric`, valid metrics are `cpu`, `ram`, `gpu`, `cpuTemp`, and `gpuTemp`. Valid shapes are `stat`, `gauge`, and `graph`. Missing settings use the catalog defaults. If you omit layout in a page or bar, Lastra looks for the first opening that fits the widget’s default size.

For `decision`, set `settings.options` to an array of two to eight distinct strings of up to 32 characters each.

The System metric widget saves an individual device reading under `settings.sensorId`. Widgets use the existing LibreHardwareMonitor feed and show **Unavailable** if the selected sensor is missing. In the editor's deck preview, enable **Live readings** to view a bound device sensor.

For `audio-fader`, set `device` to `output` or `microphone`, `orientation` to `horizontal` or `vertical`, and `defaultLevel` to an integer from 0 to 100. The default reset level is 50.

For `audio-encoder`, set the same `device` and `defaultLevel`, and set `step` to an integer from 2 to 20. Lastra constrains both controls to 0–100%. Faders show the requested level while dragging and the latest Windows reading as soon as the gesture ends. Lastra limits writes while you drag. Cancelled gestures discard unsent changes. Switching or disconnecting the audio device cancels the pending gesture.

Set **Control mode → Quick selector** on an Audio fader or Audio encoder to share the widget with other connected controls. The selector offers the configured Windows endpoint, the current seekable Windows media track, OBS source volume, and panel brightness when those controls are available. Each widget starts with its configured Windows audio endpoint.

**Brightness** appears after Lastra reads the XENEON EDGE over DDC/CI. The fader and virtual dial apply on release, and the encoder applies each step against the verified display reading. If the display or its brightness changes during the adjustment, check the refreshed value before trying again. [Hardware backlight](idle-screen.md#hardware-backlight)

Media scrub shows the current position, sends a seek when you release the fader, and checks the result against the same session and track. The encoder steps through the seek range and **Start** returns to its beginning. OBS volume shows the current scene and source and uses the same provider confirmation as the OBS panel. Switching modes discards queued changes, and unavailable selections require a fresh reading before they can accept input again. Panel brightness requires a verified display reading.

### PowerPoint zoom

When a PowerPoint editing window is in the foreground on Windows, the quick selector can also offer **PowerPoint zoom**. The fader maps to 20–220% in two-point steps. Reset returns to 100%. The helper checks the active Office window again before changing its [view zoom](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.view.zoom) and reads the result from that view. It never uses a generic keyboard or wheel gesture. An active slide show disables this mode. The helper is shared by visible controls and exits after a few seconds without requests.

The **Virtual dial** starts on its configured audio device and also supports the Quick selector. The ring where you first touch the dial sets the step for that gesture. Tap to reset the selected level or return to the start of the media seek range. Arrow keys move one point, Page Up and Page Down use the fast step, and Enter or Space performs the tap action. Canceling a turn discards changes that are still queued.

For a preview profile with a horizontal speaker fader and a vertical microphone fader on its first page, pass `--verify-audio-faders` to exercise both drags and the reset controls with sample endpoints.
