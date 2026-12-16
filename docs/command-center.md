# Personal command center

Open Settings → Dashboard builder, or use the Control center shortcut. The new dashboard starter layouts append an editable fixed-grid page to the **profile currently open in the editor**. Review the page, move or resize widgets, and select Save profile. No existing pages are replaced. The blank dashboard provides an empty fixed grid. Existing page navigation/favorites let you access any of these pages on the deck.

## Activity profiles

The activity picker and Settings → Deck behavior now include Focus, Markets, Music, Development, Presentation and Personal alongside Main, Work, Meeting, Gaming and Streaming. These are independent profiles, and configuration backup includes their saved profile files. New activities are created from the included stock layout when first selected. Existing context and audio preset configuration is unchanged. Switching activities alone does not turn on a camera, start a meeting, or send a command to an application.

## Dashboard widgets and sources

Stock watchlist, Sports scores and World news are available in the normal widget catalog, including the right-side panel. Stock rows use the configured quote provider and may be delayed. Sort and row count are independently configurable per widget. Scores and news respect the enabled World Monitor cards. The dedicated World Monitor view remains available from its globe shortcut.

Settings → Custom data sources is a graphical editor for up to twelve numbered JSON/RSS slots. Enter a source name, HTTPS address and JSON field path or RSS headline filter. The editor preserves other existing source configuration (including camera/media slots), refuses stale writes and validates before saving. In a dashboard add a JSON value or Feed headlines widget with the matching slot. These read-only sources do not send authentication headers; do not put API credentials in URLs. Private/authenticated services require an appropriate configured connector. Advanced file editing remains available for media, cameras and advanced connector commands.

The integrations inspector includes existing GitHub public-repository workflow monitoring and Home Assistant setup. These require configuration; GitHub checks do not support private repositories, and Home Assistant requires a locally configured token. Existing PowerPoint, notification, service health, calendar, audio presets, OBS, macros and other Apps views are retained. Use the control center shortcuts to find them.

## World Monitor

Settings → World Monitor is separate from Market data and weather. Configure additional YouTube channel presets (up to six) and select them from the Live TV card. Bloomberg remains available. A channel selection lasts for the app session; the saved default is used on the next launch. Playback still depends on publisher embedding permission.

Market price alerts are optional user-defined thresholds in the format `SYMBOL | above | 100` or `SYMBOL | below | 100`. Use the actual quote currency. Up to 24 rules can be saved, and the monitored ticker must be on the watchlist. Rules are evaluated when a newly received, recent quote is available; an active alert appears in Apps → Alerts and can be acknowledged there. Rules recover when the threshold is no longer met and retire when deleted or the ticker is removed. This is best-effort monitoring using potentially delayed data, not a trading execution or real-time market alert service.
