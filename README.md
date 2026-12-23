# Lastra

## About this custom fork

This is an independently maintained Windows-focused fork of [FabioRM/lastra-deck](https://github.com/FabioRM/lastra-deck), tailored to turn the CORSAIR XENEON EDGE into a personal productivity and information command center. It builds on the original Lastra project while adding finer control over page layouts, background application controls, and customizable dashboards.

### Custom additions

**Deck layout and navigation**
- **Fixed grid positioning:** Place buttons and widgets in exact cells, preserve empty spaces, and prevent automatic rearrangement. Fixed-grid pages also omit the automatically inserted editing shortcuts.
- **Drag-and-drop widgets:** Move widgets directly in the graphical profile editor while preserving their size and configuration.
- **Custom sidebar:** Replace the default CPU, memory and GPU readings with a configurable 4 × 2 widget grid. Start with 1 × 1 tiles and explicitly expand widgets across multiple cells.
- **More usable touch space:** Move the clock and date into the compact toolbar, remove the sidebar microphone slider and push-to-talk tile, and retain the speaker volume slider, mixer access and global mute controls.
- **Simplified navigation:** Hide optional views and pets without deleting their settings, and access World Monitor from a dedicated navigation button.
- **Dashboard builder:** Create editable fixed-grid dashboards from nine starter layouts. Additional independent activity profiles include Focus, Markets, Music, Development, Presentation and Personal.

**Productivity and application integrations**
- **Microsoft Teams:** Native meeting microphone and camera controls, plus audio-only answer, decline and leave-call actions designed to target Teams even while another application is in the foreground. Teams meeting mute is separate from Windows microphone mute.
- **Spotify:** Redesigned media widget with a responsive layout that adapts to the selected tile dimensions.
- **Outlook / Microsoft 365 calendar:** Connect a calendar using read-only delegated access. View and scroll through today's remaining meetings, join directly from each eligible event, and keep in-progress meetings visible until they end. See [Outlook setup](docs/app-views.md#outlook-calendar-on-deck-keys-and-dashboard).
- **Regional display preferences:** Explicit 12-hour or 24-hour clock selection, profile-locale formatting, and Fahrenheit or Celsius weather units.

**World Monitor and live information**
- **Dedicated dashboard:** A configurable view inspired by [World Monitor](https://github.com/tackdetack/worldmonitor), bringing stocks, sports scores, news and live television together.
- **Market watch:** Up to 24 stock symbols and six separate currency pairs, sortable by watchlist order, company name, ticker or percentage performance. Inline sparklines show available price history, and tapping a ticker opens a Google stock search. Optional price alerts use received quotes, which may be delayed.
- **Sports scores:** Configurable NFL, NBA, MLB and NHL scoreboards.
- **News feeds:** Combine multiple RSS and Atom feeds into one chronological stream, with the source agency appended to each headline and links to the original articles.
- **Live TV:** Bloomberg and configurable YouTube channels, with touch-friendly channel selection, inline playback where permitted, and a browser fallback. Live TV can also be placed and resized as a normal deck widget.
- **Standalone widgets:** Add stock watchlists, sports scores, world news and Live TV directly to custom pages or compatible sidebar layouts.
- **Integration settings:** Dedicated World Monitor, market data and weather, custom data source, and integration setup sections. Configure up to 12 read-only JSON/RSS sources through a graphical editor. See the [command center guide](docs/command-center.md).

### In development

- [AmbientHQ-inspired sports scoreboard](https://github.com/tackdetack/lastra-deck/pull/14): Expanded league coverage, team logos, live/upcoming/final game states, favorites, alerts, and alternating scores and sports news. This redesign is pending merge and is not yet included in the main branch.

### Install this fork on Windows

Use the [Build Windows fork installer](https://github.com/tackdetack/lastra-deck/actions/workflows/fork-windows.yml) workflow in this repository. Select **Run workflow** on the `main` branch, then download the installer artifact and SHA-256 checksum from the completed run. The installer is unsigned, uses a fork-specific version, and points its update feed to this fork.

The original project, its documentation and MIT license are retained below. The upstream installer links in the original documentation do not include these fork-specific additions. Live services depend on provider availability, and some native Windows integrations may require additional configuration or device testing.

---

Lastra turns the **CORSAIR XENEON EDGE** into a touchscreen macro deck for Windows 10 and 11. It follows the foreground app, runs shortcuts and macros, and puts the Windows mixer, media controls, and system telemetry within reach. It runs on Electron and works while iCUE is closed.

The Deck and automatic shortcut profiles also have an experimental Linux mode for X11, GNOME, KDE Plasma, and Hyprland. Linux x86-64 builds ship as a `.deb` and AppImage. [Linux setup](docs/linux-deck.md)

![Deck Keys toolbar with Tools, Emoji, Deck pet, and page lock icons](docs/preview-toolbar.png)

![Landscape Deck Keys with the icon toolbar aligned to the key grid](docs/preview-states.png)

## New in 3.0.0

- **Studio rehearsal** links a cue timer, a shot preview and audio controls on one page. Try the included sample profile before connecting OBS.
- **Desktop pin** keeps a live copy of one visible key or widget on your main monitor. Clicks pass through to the app underneath.
- **Agent access** lets you review requests from Claude Code and Codex on the deck. Connect a client with a separate grant and choose which controls it can use.
- **Connected devices** add room controls for Home Assistant, local lights, paired phones and optional flight and racing instruments.
- **Touch and graphics** add optional cursor return after a Windows panel touch, adjustable antialiasing and anisotropic filtering. Watch fish steer around obstacles and land animals plant their feet through turns.

[See the new screens](https://fabiorm.github.io/lastra-deck/#new-in-300) · [Studio rehearsal profile](profiles/rehearsal.json) · [Compare wildlife motion](https://fabiorm.github.io/lastra-deck/habitat-studies/steps.html)

## Power saving and performance

- **[Power saving](docs/idle-screen.md#automatic-game-saver)** limits the habitats and Deck pet to 20 fps. On Windows, switch it on automatically for fullscreen apps or listed games, with exceptions for individual apps.
- **[Stats → Session](docs/telemetry.md#diagnostic-sessions)** records readings for up to an hour and exports CSV. With local history enabled, view energy use and estimated cost from available power sensors.
- **[Habitat gallery](https://fabiorm.github.io/lastra-deck/#habitats)** shows the new shoreline, rainforest, vivarium, terrarium and alien wildlife.

## Shortcuts for the active app

![Deck Keys switches from Claude Desktop to Codex, Chrome, File Explorer, and Photoshop, then loops back to Claude Desktop.](docs/preview-app-focus.gif)

[Project website](https://fabiorm.github.io/lastra-deck/) · [Getting started](#getting-started) · [Deck pet](#deck-pet) · [Aquarium](#aquarium) · [Tools and Pomodoro](#tools-and-pomodoro) · [Deck views](#deck-views) · [Profile editor](#profile-editor) · [Local MCP integration](#local-mcp-integration) · [License](#license)

<details>
<summary>Animated demo and more deck previews</summary>

![Lastra demo showing the Emoji grid, Dashboard, Stats, and Feeds](docs/preview-demo.gif)

The loop opens **Emoji** from **Home**, then shows **Dashboard**, **Stats**, and **Feeds** full screen. Media, telemetry, and Feeds use sample data.

![Chrome shortcut pages with a custom Navigation page on Deck Keys](docs/preview-shortcuts.png)

[Watch the deck switch between custom shortcut pages](docs/preview-shortcuts.gif).

![Deck Keys changes through ten combinations of theme and quick look](docs/preview-themes.gif)

The deck comes with 14 themes and five quick looks. [Deck look](docs/deck-look.md)

<a href="docs/preview-portrait.png"><img src="docs/preview-portrait.png" alt="Deck Keys in portrait with the mixer above the macro grid" width="225"></a>

</details>

## Getting started

Download Lastra 3.0.0 for your system. [Windows x64 installer](https://github.com/FabioRM/lastra-deck/releases/download/v3.0.0/Lastra-Setup-3.0.0.exe) · [Linux .deb](https://github.com/FabioRM/lastra-deck/releases/download/v3.0.0/Lastra-3.0.0-linux-amd64.deb) · [Linux AppImage](https://github.com/FabioRM/lastra-deck/releases/download/v3.0.0/Lastra-3.0.0-linux-x86_64.AppImage) · [Checksums and reviewed source](https://github.com/FabioRM/lastra-deck/releases/tag/v3.0.0)

Set the XENEON EDGE to **Extend these displays** in Windows Display settings. The panel runs at 2560 × 720 in landscape and 720 × 2560 in portrait.

**Install the app.** Run `Lastra-Setup-3.0.0.exe` on Windows x64. It installs for the current user in `%LOCALAPPDATA%\Programs\Lastra` and adds Start menu and desktop shortcuts. The Windows installer is unsigned. Settings and profiles live in `%APPDATA%\Lastra` and survive updates and uninstalls. [Linux setup](docs/linux-deck.md) · [Windows update behavior](docs/releasing.md#update-behavior)

**Run from source.** Install **Node.js 22.12.0 or later**, as required by the Electron installer, then run these commands from the project directory. Source runs never check for updates. To build the installer yourself, see [Releasing](docs/releasing.md).

```powershell
npm ci
npm start
```

Lastra looks for the XENEON EDGE among the displays detected by Windows. The deck opens in a borderless, always-on-top window with activation disabled. In **Settings → Display → Deck display**, choose a monitor to remember it across restarts. `npm start -- --display=<id>` overrides the choice at startup. `npm run dev` opens a diagnostics window even when the Edge is absent.

Click the Lastra icon in the Windows notification area to open desktop Settings. It opens on the **Control center**, which shows whether the XENEON EDGE is connected, switches the deck to Deck Keys, Dashboard, Stats, Feeds, a habitat or the pet, changes the activity profile and links to the settings you use most. Press **Ctrl+F** there to search for an option by name and jump to its section. In **Settings → General** you can set the interface language, export your configuration, and enable **Start with Windows**. When the Edge is disconnected, Lastra waits in the notification area with deck rendering and hardware polling stopped. Settings remain available, including a local preview in Habitats. Reconnecting the Edge restores the deck automatically.

When Windows changes the display layout, rotates the screen, or wakes from sleep, Lastra rechecks the display after a short delay and puts the deck back without taking focus. A brief interruption while Windows detects the Edge can recover in the same window.

Lastra opens **Dashboard** on first launch. The switch in the top-right corner cycles through **Deck Keys → Dashboard → Stats → Feeds**. Dashboard, Stats, and Feeds keep the clock and date in the top-left corner. Deck Keys leaves that corner to the page title. Later launches restore the last manually opened view, selected deck page, and page lock.

The **Speakers** and **Windows microphones** icons stay next to the view switch on **Dashboard** and **Deck keys**. Use them to mute the default Windows output or mute and restore the Windows inputs as a group. They reflect changes made in Windows.

### Mapping touch to the XENEON EDGE

In **Lastra → Settings → System → Diagnostics**, **Touch diagnostics** shows which monitor receives touch events, with physical coordinates and DPI. **Configure Windows touch** opens **Tablet PC Settings**. You can also open it through Control Panel or with `control.exe /name Microsoft.TabletPCSettings`.

1. Select **Setup**. If Windows asks for the input type, choose **Touch input**.
2. Press **Enter** to skip the other monitors.
3. When the white prompt appears on the XENEON EDGE, tap the display once with one finger. If setup continues on another monitor, press **Enter** to skip it.
4. Return to Lastra and try changing pages with a touch. The layout also adapts when you rotate the display to portrait.

Use **Export diagnostics…** under **Settings → System → Diagnostics** to save a JSON report for troubleshooting. It includes display geometry and touch mapping, audio mute and volume status, sensor availability, and integration status. Service health appears as totals. The report omits device names and IDs, file paths, URLs, credentials, media titles, and profile contents. Export reads the current state without starting providers or sending the report anywhere.

## Deck pet

From **Deck Keys**, tap the paw immediately before the page lock. The pet's 3D habitat opens in the shortcut area. Tap the paw again to return to your keys.

Tap your pet to cuddle or wake it: stroke its head for a nuzzle or touch its tail to set it chasing its tail. Tap the ground to move it, and tap one of the three interactive objects in each habitat to explore it. Tap the sun, moon, or planet to draw its attention upward. All six care bars are at their best at 100%. Playing uses energy, naps end when energy is full, and medicine restores health lost when basic needs stay low.

Use the expand button in the habitat’s upper-right corner for an edge-to-edge view with a large clock, the date, and current weather readings. Tap the red **×** to return. Both habitat sizes follow the weather location configured in **Settings → Feeds**, and the 3D scene pauses when you hide it.

Your pet turns before it sets off, walks around stations on a curved path with stepping paws, blinks at irregular intervals and glances at critters that wander past. It scratches, rolls over, chases its tail, sneezes at flowers, keeps a lookout and now and then runs a lap of the island. It shelters from the rain, jumps at thunder, shivers in the snow, sunbathes on clear days and howls or stargazes at night. Butterflies, moths, birds and drones settle on its head while it keeps still, it stalks the little animals on the ground, and its paws leave prints in sand and snow that fade away. The robot dog steps, the rover drives its treads, the penguin waddles and the drone leans into its flight.

Under **Settings → Deck pet**, pick one of nine pets and eleven habitats from their pictures, give your pet a name and choose whether the scene animates. **Surface textures** add fur, plumage, skin and brushed metal to the pet and relief to every surface of its habitat. **Ambient occlusion**, **Cast shadows** and **Environment reflections**, on by default, darken the creases where things meet the ground, let the sun and moon cast soft shadows that lengthen at dawn and dusk, and give eyes, metal, wet skin and rain-soaked ground a reflection of the sky. **Glow at night**, on by default, darkens the scene after dusk and lets the pet, crystals and leaves glow softly. **Show on the deck** opens the pet on the XENEON EDGE. Rivet the survey robot joins K-9 the robot dog and Bip the companion drone. Habitats include Lantern Grove, Aurora Peak and the Clockwork Workshop. Progress stays on your computer and time spent napping counts while Lastra is closed.

See the compact and full-screen views and watch the new play and care animations, captured on a 2560 × 720 XENEON EDGE with sample weather. [Watch the deck pet demo](https://fabiorm.github.io/lastra-deck/#deck-pet)

![Mochi in full-screen Lantern Grove with six care indicators, a large clock, and a weather panel](docs/preview-pet-full.webp)

## Aquarium

Choose **Aquarium** in the deck’s view switcher for a full-screen 3D tank with the time, date, and the four corner controls. Tap the water to drop food and watch the fish swim toward it.

In **Settings → Habitats**, start with a reef, kelp forest, sunken wreck, or one of four other habitats. Set the tank depth, water, current, lighting, and the number of each of the 54 animal species. Choose the types and densities of swaying algae, corals, and sponges, place decorations on the tank map, and adjust bubble intensity and turtle visits.

Press **Generate new scenery** for a random starting point: Lastra draws the layout, plants, rocks, decorations and animals for the current environment, keeps its lighting and graphics, and never mixes freshwater with marine species in an aquarium. Adjust any species, plant or decoration by hand afterwards, then **Save**. **Saved habitats** keeps a habitat under a name, with its environment, scenery, decorations, animals and light, and recalls it from the same list, from the deck's quick tools under **Habitats**, or from **Habitats** in the menu of the Lastra icon in the taskbar. Recalling one leaves graphics, schedule and behaviour as they are.

Choose **Settings → Habitats → Environment** to display an aquarium, terrarium, vivarium, paludarium, alien planet or rainforest in the same deck view. Each habitat remembers its own animals, plants and decorations. Changes appear live on the XENEON EDGE. Use **Day** and **Night** to check light and shadow. Touch the scene to attract land-habitat animals or feed the aquarium. A splash startles nearby fish before they return to the food, and a sudden touch next to a small, nervous animal sends it running while curious animals come to look.

Resting land animals behave like their real counterparts: agamas bob their heads, frogs inflate their vocal sacs, rodents sit up to sniff, snakes raise their heads, mantises sway like a leaf, birds turn their heads, butterflies open and close their wings and tortoises draw their heads in, without ever holding up their movement. Feet leave prints in sand, soil and mud, snakes draw grooves, sidewinders leave diagonal marks and hoppers land in a puff of dust. **Rain and misting** brings occasional or frequent showers to the vivarium, paludarium and rainforest: the leaves and ground get wet, drops ripple the paludarium water, most animals look for cover and the frogs come out to call.

Animals seek shelter, bask and visit the scenery even with **Smart animal behaviour** off. Enable it for more frequent route and neighbour checks. Switch textures per environment, choose shadow detail and ambient occlusion, or adjust the shared gamma control. **Follow the sun** uses the configured weather location and date, or you can set your own sunrise and sunset. [What's new in 3.0.0](https://fabiorm.github.io/lastra-deck/changelog.html#v3-0-0)

Animation pauses when you switch views or the idle cover appears. [Watch the aquarium and feeding demos](https://fabiorm.github.io/lastra-deck/#aquarium)

Open **Settings → Habitats** to edit the environment live on the XENEON EDGE. When the panel is disconnected, the editor shows an interactive local preview. Choose **Save** or press **Ctrl+S** to keep the current setup, or **Discard changes** to return to it. Every animal casts a soft contact shadow on the ground, and with **Cast shadows** set to **Scenery and animals** it also casts a full shadow from the sun.

The Aquarium settings include snapshots of the habitats and visual examples beside the sliders. Drag a decoration on the overhead map or in the 3D preview. Both views update as you move it. Drag the water to orbit the tank, scroll or use **−** and **+** to zoom, and choose **Reset view** to return to the front.

Under **Circadian lighting**, **Night bioluminescence** lights the markings of the aquarium species, the leaf veins, corals and sponges. Nearby rocks and sand catch their colours, and plankton flashes when you tap to feed. The effect starts enabled. Switch it off for a moonlit tank and switch it back on to restore your chosen intensity. The land habitats glow the same way at night, on leaves, rock, wood, soil and animals. **Light style** switches every environment between this **Vivid glow** and **Realistic light**, where only living lights glow, they light what is around them, and the night away from them turns to blue, colourless moonlight. [Compare the lighting modes](https://fabiorm.github.io/lastra-deck/#night-aquarium)

Adjust **Night brightness** and **Glow intensity** independently. **Day** and **Night** change the desktop preview and the XENEON EDGE together. Moving either night slider switches both previews to **Night**. Choose **Live cycle** to preview the schedule. Leaving the habitat settings ends the preview. Choose **Save configuration** to keep your changes.

![A green sea turtle crosses the coral reef on a CORSAIR XENEON EDGE](docs/preview-aquarium-reef.webp)

## PowerPoint on Windows

Open **Deck Keys → Tools → PowerPoint** while a single desktop slide show is running. The remote shows the slide index, the presentation’s slide count and [elapsed show time](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.slideshowview.presentationelapsedtime). Previous and Next follow the show’s own steps, including animations. The controls stop at the first and last slide. Select **Black screen** to blank the projected slide and **Resume show** to restore it. The remote waits when no show is running, more than one show is open, or PowerPoint reports an unsupported [show state](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.ppslideshowstate).

**Show speaker notes** reads up to 3,000 characters from the body placeholder on the current slide’s [notes page](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.slide.notespage). This switch starts off each time. Closing the remote or locking the session clears its notes. The remote sends no keyboard shortcuts and never opens a presentation. If Office is busy, wait for a fresh reading before trying again.

For edit mode see [PowerPoint zoom on a fader or encoder](docs/widgets.md#powerpoint-zoom).

## Tools and Pomodoro

Tap the wrench icon in **Deck Keys** to open **Tools** full screen. Choose **Time**, **Habitats**, **Soundboard**, or **Deck controls** using the icon buttons. Long lists have page arrows. Under **Time**, the gears open dialogs for a custom countdown, the Pomodoro durations, and the Quick decision pick list. Tap the red **×** in the mode switch position to return to Deck Keys.

![Tools in landscape with touch controls and a red close button](docs/preview-tools.png)

**Start focus** in Tools or Dashboard fills the XENEON EDGE with the countdown. Pause or resume the timer, stop and reset the round, or use the speaker and microphone mute buttons at the top right. The red **×** returns to the deck and keeps the timer running or paused. Breaks also open full screen. [Pomodoro guide](docs/pomodoro.md)

In **Tools → Habitats**, choose an environment under **World** and tap **Open world**. Under **Deck pet**, choose the character and habitat, then open the pet in the deck or full screen.

![Pomodoro break countdown filling the XENEON EDGE with a red close button in the top-right corner](docs/preview-pomodoro-break.png)

<details>
<summary>Watch a Pomodoro break start and close</summary>

![Animation opening Tools, starting a full-screen break, and returning to Tools while the break continues](docs/preview-tools.gif)

</details>

## Deck views

- **Deck Keys** combines configurable app shortcut pages, a persistent widget bar, and Windows audio controls. The navigation row has large Tools, Emoji, Deck pet, and Lock buttons. The default **Home** fits 15 shortcuts and five editing keys on one screen in either orientation. [Shortcut packs](docs/shortcut-packs.md) · [Macros](docs/macros.md) · [Widgets](docs/widgets.md)
- **Tools** also opens **Apps** from Deck Keys. [Tools and Pomodoro](#tools-and-pomodoro)
- **Dashboard** shows a clock, calendar, Pomodoro timer, and Now Playing for the default Windows media session. Use **Previous**, **Play or Pause**, and **Next**, or drag the progress bar to seek when supported. [Now Playing](docs/now-playing.md) · [Pomodoro](docs/pomodoro.md)
- **Feeds** shows the weather for a saved place, stock quotes, and currency rates. The sky follows local sunrise and sunset, and the card includes the moon phase plus today's low and high. Where reported, Feeds shows the market cap for each ticker and totals the displayed tickers by denomination. [Yahoo Finance market data](https://finance.yahoo.com/)
- **Stats** shows current readings and charts for the processor, graphics, memory, displays, app frame performance, storage, and cooling. Configure Overview card order and width, and place up to four readings on one graph with separate scales by unit. [Telemetry guide](docs/telemetry.md)
- **OBS** shows live recording and streaming status and provides controls for scenes and sources. [OBS setup](docs/obs.md)
- **Apps** offers searchable, pinnable views for Spotify, Docker and Compose, Kubernetes, GitHub Checks, WSL, Windows Terminal, and custom apps. **Action history** shows up to 100 completed command attempts from the current session. [App views](docs/app-views.md) · [Browser tabs](docs/browser-tabs.md) · [Windows notifications](docs/windows-notifications.md) · [Voice tools](docs/voice-tools.md) · [Submixes](docs/submixes.md) · [Kubernetes](docs/kubernetes.md) · [GitHub Checks](docs/github-checks.md) · [Local AI](docs/local-ai.md) · [Home Assistant](docs/home-assistant.md) · [Homelab and monitoring](docs/prometheus.md)
- **Emoji** puts frequently used emoji at the top of one vertically scrollable grid. Swipe up or down, use the mouse wheel, or search with the touch keyboard. Tap an emoji to insert it into the active text field. The Emoji button stays selected while the view is open. Tap it again, or press Escape, to return to Deck Keys. **OBS** works the same way with its button, and **Apps** with the Tools button it opens from.

![Lastra Stats overview with sample CPU, GPU, memory, display, frame rate, disk, and temperature readings](docs/preview-stats.png)

Under **Settings → Dashboard**, **Dashboard calendar** lets you choose what opens when you tap the calendar. Choose Google Calendar, Outlook.com Calendar, or Microsoft 365 Calendar to open it in your default browser. **Do nothing** is the default.

In **Apps**, open **Service health** to track the HTTP, TCP, DNS, and ping checks you configure. Use **Lastra resources** to see CPU and memory usage for Lastra and its managed helpers, or **Web embeds** to open approved HTTPS pages and official Spotify embeds. [Service health](docs/service-health.md) · [Resource monitoring](docs/resources.md) · [Web embeds](docs/web-embeds.md)

Open **Battery and power** in **Apps** to check Windows battery charge and runtime or add a local UPS status source. [Battery and power guide](docs/power.md)

Open **Monitoring watchlist** in **Apps** to keep selected hardware, app, and service readings together. [Monitoring watchlist guide](docs/watchlist.md)

## Pages and keys

- Swipe horizontally, scroll sideways on a trackpad, or turn the mouse wheel over Deck Keys to change pages. With more than one screen, the count beside the page name reads **1 / 2**. A swipe cancels the key where it started. **Home** returns to the first page. The default profile starts on **Home**. VS Code and each browser open their own automatic shortcut pack when they take focus.
- Deck opens a configured page for the foreground Windows app when one exists. Otherwise, it uses a matching built-in shortcut pack or a temporary **Auto** page with common shortcuts. Use a page's **Windows app IDs** for an exact Store app or installed web app match. Browser packs cover ordinary browser tabs. [Engineering shortcut packs](docs/engineering-shortcuts.md) · [All shortcut packs](docs/shortcut-packs.md)
- A page's **Context rules** can match a project or document within an assigned executable or Windows app ID. Lastra takes the highest **Rule priority**, then the most specific match. At equal priority, exact titles beat prefixes and partial titles, and Windows app IDs beat executable names for otherwise equal rules. Page order resolves a tie. Tap the page count or **Auto** to see why the page opened.
- Use **Home** from an **Auto** page to return to a configured page. A manual selection holds until the foreground app changes. **Lock page** keeps the displayed page until you unlock it. If an automatic page is locked when Lastra closes, the configured fallback opens locked next time.
- In Lastra Settings, open **Deck behavior → Navigation and input → After an app page** to choose **Home** or **Last manually selected page**. The deck uses this choice when the foreground stops matching an app page. It keeps the last manual page for each activity. The default is **Last manually selected page**.
- To see the desktop behind the deck, select **Reveal desktop** in Tools or in **Deck behavior**. **Restore deck** returns to the previous view, page, and lock setting. Display settings also offer an optional swipe up from the bottom edge of Deck Keys.
- Tap the current page name in Deck Keys to jump to a saved page. Set favorites in **Settings → Deck behavior → Deck organization**. Each activity keeps its own favorites and six most recently opened pages.
- In the editor, set a page’s **Folder path** to group its keys, for example `Work / Editing`. Deck Keys shows the current folder below the page name. **Pages** opens that folder and lets you tap a parent, **All pages**, or **Home**.
- Switch between **Main**, **Work**, **Meeting**, **Gaming**, and **Streaming** from Deck Keys or **Settings → Deck behavior → Activity profile**. Each stores its own pages, backups, and navigation. An open editor continues to save to the activity shown in its title. [Automatic activities and event actions](docs/activity-rules.md) covers opt-in calendar, game, call and OBS rules, audio presets and bar keys at sign-in, timer completion or scene changes.
- A contextual page binds to the foreground window that it represents. Switching windows cancels pending gestures and queued work for the previous deck revision. A locked contextual page stays visible and reads **Target inactive** until its window returns. Lastra rechecks the window before each keyboard step in a contextual macro.
- The **Apps** catalog opens separately. Its **Follow foreground** setting is optional.
- A circle marks a **long press** of 550 ms. A dash marks a **double tap**. For double-tap keys, Lastra waits up to 320 ms before running the single-tap action.
- A square marks a key that requires confirmation. **Lock PC** uses **Hold to confirm** on the default Home page. Browser packs also require confirmation to close a tab. Release early or move off the key to cancel a hold.
- A red X on a key opens the details of a failed action. In **Tools**, open a running macro to see its progress or stop it. **Action history** in Apps shows completed commands.

In the profile editor, expand **Profile settings** to change gesture timing or cancellation distance. Select **Apply gesture settings**, then save the profile to apply the changes to the deck.

Use a key's **Confirmation** setting for actions that need an extra check. **Hold to confirm** uses the profile's duration unless you override it on that key. **Ask before running** opens a dialog with **Run action** and **Cancel**. Escape also dismisses the dialog. If the page or foreground window changes, open the confirmation again before running the action.

Use **Wait for state**, **If / else**, and per-step failure handling to coordinate sequences with Windows or OBS. [Conditional macros](docs/macros.md)

Each key's **While running** setting controls what happens when you use it again before its action finishes. **Ignore extra presses** is the default. **Queue one press** saves the first extra gesture and discards further presses while it waits. The queued action is dropped if the page or profile changes, the deck closes or reloads, or a different window is active when it would start.

## Audio and system indicators

The sliders at the bottom right of Deck Keys adjust the default speaker volume and the selected microphone level through Windows Core Audio. Tap the microphone icon beside its slider to choose an input. Choose **All microphones** to adjust every active input together. A reading prefixed with ≈ shows the average when the inputs have different levels.

Tap the speaker icon beside its slider to open **App mixer** and adjust individual Windows apps. It fills the space below the clock and leaves the shared mute icons available. A row controls all listed audio sessions for that app, including sessions routed to different speaker outputs. A volume prefixed with ≈ indicates an average across different session levels. Lastra refreshes the mixer every second while it is open. Use **Deck organization → Pinned mixer apps** in Lastra Settings to keep a fader at the top, even after its audio session closes. Offline controls are disabled and become available again when the same app opens a session. **Unpin** also works offline.

The top-right speaker and microphone buttons toggle mute. Hold the speaker button to choose the Windows playback device. With the button focused, press **Down Arrow** or **Shift+F10** to open the same picker. The list refreshes while open, marks the default output, and shows disconnected or disabled devices reported by Windows. Selecting an available device sets the default output for ordinary Windows audio. The microphone button and the **Windows mic** key mute every active input, including inputs selected directly by another app. Tap again to restore the inputs Lastra muted. If every input was already muted, Lastra unmutes the default communications microphone. The Teams and Meet shortcuts apply to the respective app in the foreground.

Speaker and microphone keys show the latest Windows mute state, including **Partly muted** for a mixed microphone group. Spotify playback keys show the state of the current desktop media session. The standard icons and labels adapt to the current state, while custom icons, images, and labels stay visible. These indicators follow changes made outside Lastra and are available on pages and the persistent bar.

The editor's **Key value** setting controls the small readout on a key. Audio and Spotify keys show volume or time remaining by default. A key can also show CPU, GPU, or RAM usage, or a CPU or GPU temperature when a sensor is available. Use **Off** to hide the numerical value.

Dashboard shows the **Signal** card alongside the top-right controls. In Deck Keys, each channel shows its live peak in dBFS directly beneath the volume percentage. The speaker bar follows the current Windows playback device. The microphone bar follows the loudest unmuted input automatically. Choose an individual microphone in Deck Keys to meter only that input. The bars distinguish silence, mute, and unavailable readings.

Open **Apps → Audio presets** to save the current Windows speaker and default microphone levels for an activity. The preset displays the current and saved values side by side. **Apply shown levels** verifies that the same devices and levels are still present, then checks Windows readback for each change. Use **Refresh levels** after changing a volume or device in Windows. Presets affect volume only.

Open **Lastra → Settings → Display** to choose from 14 themes, including **Graphite**, **Ocean**, **Plum**, and **Sand**, and four plain ones, **Minimal** and **Contrast** in dark and light. **System** follows the desktop appearance. Choose a custom **Accent color** or use the theme accent. High contrast takes precedence over custom colors. The settings apply to the deck, profile editor, and preview.

In **Settings → Display → Telemetry**, choose **Number** or **Gauge** independently for CPU, RAM, and GPU in the deck side panel. You can also show or hide percent signs and clock seconds. Percent signs are on by default and clock seconds are off. Readings that reach 100% display **MAX** in red.

Select a muted input and hold the square **Push to talk** button to open that microphone. **Talking** confirms that Windows has unmuted the input. [Push-to-talk guide](docs/push-to-talk.md)

CPU and RAM update automatically. For GPU and temperature readings, install the portable version of LibreHardwareMonitor with WinGet.

```powershell
winget install --id LibreHardwareMonitor.LibreHardwareMonitor --exact --scope user --skip-dependencies
```

Lastra loads the official library in a background process and samples sensors every two seconds. The process starts only while the Edge is connected and exits with Lastra. For a manually installed portable copy, set `LASTRA_LHM_DIR` to the folder containing the .NET Framework build of `LibreHardwareMonitorLib.dll`. Some temperature readings require access to the sensor driver. If you run an independent LibreHardwareMonitor instance, Lastra can still read `http://127.0.0.1:8085/data.json`. [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)

The Deck side panel shows the current CPU, RAM, and GPU readings. Add a **System metric** graph widget when you want to see a history chart. [Telemetry guide](docs/telemetry.md)

## Storage

Open **Settings → General → Storage map** for a read-only folder map, a review of old temporary files and pip cache entries, and a Docker, WSL and model storage inventory. See [cleanup limits and confirmations](docs/storage.md).

## First launch and updates

The installed app opens a setup card on a new installation. Check the detected displays, choose how you plan to use the deck, then review the suggested template. Copy individual pages or a complete layout into the editor draft and save when ready. The recommended display uses automatic detection unless you explicitly select a different screen. The short tour runs only when requested.

After an upgrade Lastra shows highlights from the bundled changelog once per version. Revisit **About → Getting started** for setup, the tour or version notes. Development copies and isolated previews skip automatic prompts. **Settings → System → Updates** provides recovery steps when the updater reports a connection, storage, permissions or verification problem.

## Interface language

Use **Settings → General → Interface language** to choose **System language**, **Italiano**, or **English**. Lastra defaults to the first supported language in Windows preferences and falls back to English. Changing the interface language keeps the current draft and undo history. Key and page names, the Office shortcut language, and the profile's date and time format are stored in the profile. The integration inspector, update guidance and touch diagnostics use the same catalog. External messages and missing translations retain their original text.

Use **Ctrl+,** to open Settings and focus search. Search by section and setting name, or use **Jump to…** in the sidebar to go straight to a control. The **About** tab includes the installed version, project links, and shortcuts to diagnostics and configuration backup.

### Phones and tablets

In **Settings → Deck behavior**, choose **Manage devices** to pair a phone or tablet over HTTPS. Each device has its own layout, page and allowed media or timer commands. The server starts off. See [pairing and revocation](docs/companion.md) and [automatic night dimming](docs/idle-screen.md#windows-session-and-night-dimming).

### Widget packages

Use **Page builder → Widget package** to inspect and preview a local package. The [widget SDK guide](docs/widget-packages.md) includes a sample, command-line tools, supported capabilities and the limited iCUE manifest conversion.

### Steam games and game captures

On Windows, open **Page builder → Steam game keys** in the editor. Select up to 72 installed titles, preview the pages and apply them to the draft. Local cached art is embedded when available. Missing art uses a gamepad icon. Lastra reads Steam's installed manifests on demand. Set `LASTRA_STEAM_DIR` to a local Steam installation directory before starting Lastra if the registry and default location do not find it. Review the selected titles because Steam may also list installed tools.

The key keeps its numeric Steam App ID. A press checks installation again and tries to focus a window running from the game folder. Otherwise it asks Steam to launch that ID using the [Steam client URL](https://partner.steamgames.com/doc/api/steam_api#SteamAPI_RestartAppIfNecessary). Launchers running outside the game folder may need Steam to bring the game forward.

Use **Apps → Game captures** with a game in the foreground. Refresh after changing the active window. **Screenshot** uses the [Game Bar screenshot shortcut](https://support.microsoft.com/en-us/accessibility/windows/use-a-screen-reader-to-record-your-screen-with-xbox-game-bar). **Save recent clip** uses [Win+Alt+G](https://news.xbox.com/en-us/2015/07/30/windows-for-the-record-a-game-bar-howto/). Enable background recording in Windows for clips. Lastra leaves those settings alone. The view looks for a single new PNG or MP4 with stable size and modification time in **Videos → Captures** for up to eight seconds. Moved folders, slow writes or multiple new files can leave a save unconfirmed. Refresh to see the last twelve files and reveal one in Explorer.

### Agent activity and Codex

Open **Apps → Agent activity** for reported runs, requests and progress alongside Claude and Codex sessions. Use **Apps → Codex** to configure [local status and session shortcuts](docs/mcp-run-activity.md#codex-and-claude-sessions).

### Windows & files

Select **Apps → Windows & files** on Windows. The window list refreshes every three seconds while visible. Star up to twelve apps on this PC. A solid dot marks a running app. Tap its name to focus it, or launch the saved executable if the app is closed. After an executable changes, unpin the old entry and star the updated app. **Close window** requires confirmation and checks the title, process and window again. Lastra skips protected processes and sends a [normal window close request](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-close) so the app can ask to save edits. The [critical process check](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-isprocesscritical) must succeed.

**Find files** queries the local [Windows Search index](https://learn.microsoft.com/en-us/windows/win32/search/using-sql-and-aqs-to-query-the-index) when you tap Search. Combine a name fragment, extension, last modification period and size. Tap a filter chip to clear it. Up to 40 recent matches appear. Open supported documents, pictures and media with their default app. Scripts, programs, shortcuts and unrecognised formats offer **Show in folder** only. Search again after five minutes. Files outside indexed locations may be missing.

### Moving to another PC

Use **Settings → Configuration backup** to save one JSON file outside Lastra's settings directory (up to 16 MiB). It includes saved activity profiles, deck preferences, favourite pages, workspaces, watchlists, snippets, presets and service checks. Protected credentials, pinned clipboard contents and recent pages stay on the original PC. If an HTTP check has a query string, the entire service checks file is omitted. Review the list of connections to set up again.

Keep the archive private. It can contain personal text, addresses and actions that run programs. Only restore trusted files. Choose **Restore configuration**, review the changes and service targets, then restart Lastra after a successful transfer. Cancelling during the transfer or encountering a write failure rolls back the files already changed.

## Profile editor

Deck Keys adapts to panel and tablet proportions in landscape and portrait. Rotating or resizing the window reuses the saved actions, including linked keys, and keeps the fixed editing controls. The native XENEON EDGE layout remains 2560×720.

In a key’s appearance panel, expand **Key style and presets**. Choose **Custom style** for a solid or gradient background, add a cropped image behind the icon and adjust label position and size. The inspector checks foreground contrast across the fill and adds a solid backing for mixed gradients or images. High contrast and forced colours take precedence. Pending or failed actions can pulse or blink briefly when the OS permits motion.

**Copy key style** and **Paste key style** transfer presentation only. **Apply style to page** updates populated keys on this page as a single undoable change. Save up to 16 named presets per profile. Keys receive a copy, so removing a preset leaves styled keys intact.

With Deck Keys visible on the XENEON EDGE, choose **Edit current Deck Keys** in the editor to open the active page in your draft. For an automatic shortcut page, Lastra copies the visible screen into a new editable page and keeps the shortcut guards. **Preview on XENEON** shows the draft on the physical display and updates as you edit. Tap **Close preview** on the panel, or close it in the editor. Save the profile to apply the changes to the live deck.

Select **Editor** in the desktop Lastra window or run `npm run edit`. Use **Find a page** to filter pages by name or folder, then select a slot to edit its **Actions**, **Style**, or **Placement**. The grid is drawn on the deck's own backdrop, and a window at least 1,500 pixels wide also shows an outline of the deck's side panel. The key name and the three tabs stay in view while you scroll its settings. Use the arrow keys to move around the grid, **F2** or **Edit selection** to move to the slot settings, and drag a key to reposition it. Expand **Page settings** to set the apps that activate the page. The toolbar shows whether the profile has unsaved changes. **Save profile** updates the deck immediately. Find profile import, export, and backups under **More**.

Open **App shortcuts**, select an app, and expand **Configure app shortcut pages**. Create, name, and reorder several pages. Select a command in the catalog and choose **Add to shortcut page**. Hide a command to keep it in your configuration for later, or remove it from the page. You can also turn off an app's automatic pages for the current activity. Choose **Save profile** to apply your changes. Swipe on the deck to switch pages while the app is in the foreground. [Configure app shortcut pages](docs/shortcut-packs.md#configure-app-shortcut-pages)

Open **Settings → Display** to set the display theme, text size, contrast, clock, idle screen, and dimming. Under **Deck look**, choose a quick look or set the key style, backdrop, key shape, and icon weight yourself. **Classic** keeps the look of earlier versions, and the **Minimal** and **Contrast** themes, each dark or light, keep the deck plain. [Deck look](docs/deck-look.md) Enable **Large Deck Keys** for bigger, more widely spaced touch targets. Swipe to reach additional keys, and find Cut, Copy, Paste, Undo, and Redo at the end of each screen. The page layout shows how many screens each orientation needs. These global settings apply when changed.

Open **Settings → Deck keys → Global keyboard shortcuts** to assign shortcuts for navigating or revealing the deck. Type a combination or select **Record** and press the keys, then select **Apply** to save it. Each row shows the registration status. The page lock pauses page shortcuts. View-only mode and Windows lock pause every shortcut.

On a key, select **Choose icon or image** to search Lucide, browse Start menu apps, or select an image or Windows executable. The crop controls preview the square image before applying it to the draft. Undo and Redo include this change. Save embeds the crop as a PNG in the profile.

Choose **Templates** to preview Work, VS Code, Meetings, Streaming, Video and image editing, or Sim racing. Adding a template creates independent pages in the current draft and assigns unused app matches. Existing pages keep their matches. Use Undo to remove the addition, or save the profile to make the pages available on the deck. [Driving templates and pack updates](docs/driving.md) covers individual pages, version comparisons and optional installation in Apps.

Select **Browse actions** beside an action’s **Type** field to search by name, category, or example. Choose a result to open its settings. You can also use the **Type** picker directly.

Use **Page widgets** or **Bar widgets** to add Now Playing, system readings, and timers. The catalog previews each widget and checks its placement before you save. [Widget guide](docs/widgets.md) · [Timers](docs/timers.md) · [Soundboard](docs/soundboard.md)

Copy keys and pages to the Windows clipboard and paste them into other profiles. Use **Duplicate** to reuse actions in the current profile. Added pages have new IDs and can be associated with executables for automatic switching.

Use **Undo** and **Redo** in the toolbar or press **Ctrl+Z**, **Ctrl+Y**, or **Ctrl+Shift+Z**. Typing in one field is grouped into short edits. Saving keeps the undo history and marks the saved version as clean. Reloading from disk starts a new history.

Expand **Live preview** above the page layout to see the current page and persistent widget bar as you edit. Switch between the native 2560 × 720 landscape and 720 × 2560 portrait aspect ratios. The preview updates before you save, uses sample readings, and disables deck actions.

On first launch, Lastra copies `profiles/default.json` to `%APPDATA%\Lastra\profile.json`. Open it from **Settings → System → Profile files** to edit it directly. If the profile is missing or invalid, Lastra keeps using the last valid configuration when available. Each save backs up the previous valid profile as `profile.json.bak`. When you repair a malformed file, the editor keeps the malformed version as `profile.json.invalid`. If another app changes the file while you are editing, reload it in the editor before saving or restoring.

**Backups** in the profile editor lists earlier versions and can restore one to the deck. Lastra keeps up to ten distinct recent versions, including the active one, in `profile.json.history`. This includes valid external edits that Lastra loads. An existing backup from before the English upgrade is also available. Restore asks for confirmation before replacing the active profile or discarding unsaved edits.

Profiles from 0.1 with top-level `keys` open as a **Home** page. The editor saves them in the page-based format. To try a 0.2 profile alongside an existing installation, pass a separate copy with `npm start -- --profile=C:\path\profile.json`.

Stock profiles ship with English labels. The unchanged original stock profile upgrades to that version and is backed up as `profile.json.before-english.bak`. Custom profiles retain their labels and locale. The `locale` field controls date and time formatting.

At startup, Lastra retires untouched copies of the original VS Code and Browser pages from the Main activity. It keeps customised pages and saves a copy of the original profile in `profile.json.before-automatic-pages.bak`. If the saved selection referred to a retired page, Lastra falls back to the first page and keeps the existing lock setting.

An untouched older **Home** in the Main activity is compacted to the single-screen layout. The original profile is available in **Backups** and in `profile.json.before-compact-home.bak`.

Activity profiles with the old system volume buttons in **Home** use the audio sliders. Lastra removes the two buttons on startup and saves the previous profile in **Backups**.

### JSON format

```json
{
  "name": "Main",
  "locale": "en-GB",
  "grid": { "cols": 8, "rows": 3 },
  "pages": [
    {
      "id": "home",
      "name": "Home",
      "keys": [
        {
          "id": "explorer",
          "label": "File Explorer",
          "icon": "folder",
          "category": "app",
          "action": { "type": "launch", "target": "explorer.exe" },
          "hold": { "type": "open", "target": "%USERPROFILE%\\Downloads" }
        },
        null
      ]
    },
    {
      "id": "browser",
      "name": "Browser",
      "apps": ["chrome.exe", "msedge.exe"],
      "keys": [
        {
          "id": "tab",
          "label": "New / reopen tab",
          "icon": "square-plus",
          "action": { "type": "hotkey", "keys": "ctrl+t" },
          "double": { "type": "hotkey", "keys": "ctrl+shift+t" }
        }
      ]
    }
  ]
}
```

Pages inherit the profile grid. Set a page's own `"grid": { "cols": 5, "rows": 2 }` to override it. The editor provides these controls under **Page grid**. A key can cover several cells from its anchor, for example with `"span": { "cols": 2, "rows": 1 }`. Leave the covered array entries as `null`. Widgets fit in the remaining cells. Use **Width in cells** and **Height in cells** to set a key's size in the editor.

Under **Page settings → Page grid → Layout behavior**, select **Fixed grid positions** to keep buttons, empty cells and widgets in their authored positions. Fixed pages use the full authored grid, ignore Large Keys reflow, and omit the five automatically injected editing buttons. Other pages retain automatic arrangement. In JSON, set `"fixedGrid": true` on the page.

`hold` and `double` are optional actions. Set `"confirm": { "mode": "prompt" }` for a confirmation dialog or `"confirm": { "mode": "hold", "holdMs": 850 }` for a key-specific hold of 250 to 3000 ms. Omit `holdMs` to use the profile duration. Existing `"confirm": true` keys also use the profile duration. A confirmed key cannot have `hold` or `double` actions. The optional `onBusy` field accepts `ignore` or `queue-one`. Use `icon` for a Lucide icon name or `image` for the path to a PNG, JPG, SVG, or WebP up to 2 MB. Available categories are `app`, `media`, `system`, and `meeting`. Add `"color": "#5b9df9"` to give a key its own color. [Lucide icon catalog](https://lucide.dev/icons)

### Action fields

| Action | Fields |
|---|---|
| `launch` | `target` executable, optional `args` list, optional `cwd` directory, optional `reuseWindow` boolean |
| `open` | `target` URL, Windows URI scheme, or path |
| `workspace` | `workspace` set to the ID of a configured workspace |
| `hotkey` | `keys` combination such as `ctrl+shift+m` |
| `media` | `key` chosen from `playpause`, `next`, `prev`, `stop`, `mute`, `volup`, `voldown` |
| `text` | Unicode `text` to type |
| `delay` | `ms` from 0 to 10000 |
| `wait-for` | `condition`, `expected`, and optional `timeoutMs` |
| `if` | `condition`, `expected`, `then` action, and optional `else` action |
| `sequence` | `steps` containing 1 to 20 actions, up to three levels deep |
| `random` | stable `id`, `pool` of 2 to 10 actions, optional `avoidRepeat` boolean |
| `audio` | `device` set to `output` or `microphone` to toggle mute |
| `timer` | stable `id`, `label`, `durationMs` for a countdown or `kind` set to `stopwatch`, optional `command` |
| `sound` | stable `id`, `file` path of a local audio clip, optional `volume`, `again`, and `output`, or `command` set to `stop-all` |
| `obs-scene` | `scene` name and `bus` set to `program` or `preview` |
| `spotify-playback` | Uses the Spotify desktop media session |

Lastra expands environment variables in a `launch` program path and working directory when the result is a local path, for example `%LOCALAPPDATA%` or your own `%Apps%`. In `launch` arguments, `open` file paths and network paths, only the standard Windows folder variables expand, such as `%USERPROFILE%`, `%APPDATA%`, `%LOCALAPPDATA%`, `%ProgramFiles%`, `%TEMP%` and `%OneDrive%`. URLs are never expanded, so a shared profile cannot send a token from your environment to a website. Use a Windows executable for `launch`. `open` refuses scripts and installers (such as `.bat`, `.vbs`, `.ps1` and `.msi`) and handlers known for running code (`file:`, `search-ms:`, `ms-msdt:` and similar). Key images must be local files or embedded PNGs; network paths are not loaded. Key names include `ctrl`, `shift`, `alt`, `win`, letters, numbers, `f1`–`f24`, arrow keys, `enter`, `esc`, `tab`, `space`, `backspace`, `delete`, `home`, `end`, `pageup`, and `pagedown`. Character shortcuts such as `Ctrl+/` and `Alt+=` use the target window's keyboard layout. [Shortcut notation](docs/shortcut-packs.md#keyboard-notation)

Enable **Switch to an existing window first** in a **Launch program** action, or set `reuseWindow` to `true` in JSON. Lastra first looks for a visible window from the executable. If it finds one, it restores the window when minimized and asks Windows to bring it forward. Use a full path to distinguish installations that share an executable name. Arguments and working directory apply when Lastra starts a new process. An app that runs in the background without a window can still be started after the brief startup grace period.

On an app-linked page, Lastra checks the active executable before sending a shortcut or typing text. An action can set its own `targetApps` list through **Allowed foreground apps** in the editor. Each keyboard step checks focus again, including after delays in a sequence.

## Local MCP integration

Enable **Agent access** under **Settings → System** and grant an MCP client access to the active activity. Clients can inspect layouts and provider state, simulate gestures, and draft profile changes. Live actions such as running a saved key or changing Windows app volume have separate grants and require approval in Lastra. The stdio bridge also supports validating and previewing profiles offline. [Agent setup](docs/agent-access.md) · [MCP verification](docs/mcp-verification.md)

## Development and verification

```powershell
npm run dev
npm test
npm run preview
npm run preview:states
npm start -- --preview=preview-portrait.png --preview-portrait
npm start -- --preview=preview-stats.png --preview-stats
npm start -- --preview=preview-tools.png --preview-tools
npm start -- --preview=preview-pomodoro-break.png --preview-break
```

The PNG preview commands render the deck offscreen with sample readings and save the captures in the current directory. They work without the XENEON EDGE connected.

Run `node scripts/refresh-previews.js` with FFmpeg on `PATH` to regenerate the screenshots and animated demos offscreen. The generator checks toolbar alignment and captures the Tools and full-screen break flow, with a full-screen check in both orientations. It writes the PNGs to `docs/` and the repository root and the GIFs to `docs/`.

Use `--verify-deck-swipe` with a preview profile that has two pages and starts with a wide key to verify that a swipe changes the page without running that key. Add `--preview-portrait` to run the gesture in portrait.

The main process manages displays, profiles, and actions. The deck receives a view of the keys over IPC and sends back the key ID, gesture, and page revision. The editor opens in a separate window with access to the configuration document. On Windows, `SendInput` sends shortcuts to the active window and respects Windows integrity levels. To verify touch mapping, try a shortcut while an app is active on the primary monitor.

See the [changelog](CHANGELOG.md) for completed work.

## License

The original Lastra code, documentation, and assets are released under the MIT License. Third-party components and material in shortcut reference catalogs remain subject to their upstream terms. Check the redistribution status of catalog data before using it in a release. [MIT License](LICENSE) · [Usage and warranty notice](https://fabiorm.github.io/lastra-deck/usage-notice.html) · [Third-party notices and catalog sources](THIRD_PARTY_NOTICES.md)

Lastra was inspired by Tessera Deck.
