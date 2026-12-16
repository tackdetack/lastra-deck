# World Monitor
On your Lastra deck, cycle the view button to the globe, or use **Settings > Control Center > World Monitor**.

In **Settings > Integrations**, the Quotes watchlist is shared by Feeds and World Monitor. Select the World Monitor cards independently, choose NFL, NBA, MLB and NHL leagues, optionally filter by team abbreviations, enter up to eight public HTTPS RSS/Atom feeds (one `Name | URL` per line), and choose Bloomberg Television or a YouTube video/live link. Save World Monitor after making changes.

Scores use ESPN's public scoreboard endpoint (not an officially supported API); sports are refreshed at most every minute and RSS every five minutes while the dashboard is open. Quotes use the existing selected provider and may be delayed. Failed feeds retain their last successful reading for up to an hour. Headlines open in the default browser. No API key is needed for the sports, RSS or public video sources.

Bloomberg uses World Monitor's public resolved live-video directory when available, with a fallback video ID and an official-channel browser button. YouTube playback starts muted and can be stopped from the deck. Playback depends on the publisher's embedding permissions and availability; use **Open in browser** if an embedded stream doesn't load. The isolated video view closes on leaving the dashboard or when the deck is suspended.

In **Settings > Deck views**, disable optional views without deleting their saved configuration. Deck Keys is always available. If the current view is disabled, Lastra returns to Deck Keys.
