# Sequel Alert

> Never forget to watch the next season.

Sequel Alert watches the direct sequels and prequels of what you finish. A button on every anime page flashes when a sequel is waiting, and a **Missed sequels** switch on the Search page lists every sequel you have not watched yet.

| | |
| --- | --- |
| **ID** | `sequel-alert` |
| **Author** | Naluks |
| **Language** | Multi-language, written in JavaScript |
| **Manifest URL** | `https://raw.githubusercontent.com/Naluks/seanime-sequel-alert/main/sequel-alert.json` |
| **Website** | https://github.com/Naluks/seanime-sequel-alert |

## Features

### On the anime page
- A **Sequel / Prequel** button sits next to the Download button. It shows *Checking...* while AniList answers, then *Sequel*, *Prequel*, *Sequel / Prequel* or *No sequel*.
- It **flashes** when you **completed** the anime and its direct sequel or prequel is not watched yet. Airing and not-yet-released seasons count.
- Click it to see the related anime and open any of them. Use **Stop button flashing for this anime** (and **Flash again**) to mute one anime.
- It stops flashing by itself once you watch that season.

### Settings (the Sequel Alert icon in the tray)
- **Two separate buttons, Sequel and Prequel, instead of one Sequel / Prequel button.** When it is on, each button opens its own menu (only sequels, or only prequels) and flashes by itself.
- With it on, two more switches let you **hide the Sequel button or the Prequel button**, and one puts the **Prequel button first**. With separate buttons the Prequel button also flashes while the anime is Watching, Planning, Paused or Rewatching and its prequel is unwatched.
- **Never flash** turns the flashing off for every anime (also in the button menu). The same menu has *Switch the buttons*.

### On the Search page: Missed sequels
- A **Missed sequels** switch appears next to the Adult switch, in the same style.
- When it is on, the results show **every sequel of an anime you watched that you have not watched yourself**: released or not, on your list or not.
- It follows Seanime's own filters (title, genres, format, season, year, status, score, sort, Adult).
- It works with **Exclude Anime on List**: *Exclude my list* shows only the ones not on your list, *Only my list* shows the ones already on your list (for example in Planning).
- A **Refresh** button recomputes the list. No extra AniList request is needed: it uses the list Seanime already holds.

## Requirements

- **Seanime 3.x** with plugin support (developed and tested on 3.10).
- An **AniList account** logged in to Seanime.

## Recommended companions

- [Exclude Anime on List](https://github.com/Naluks/Remove-anime-already-on-list): its *Show all / Exclude my list / Only my list* buttons control which missed sequels are shown.
- [Hover Redesign](https://github.com/Naluks/seanime-hover-redesign) for nicer hover cards.

## Installation

1. In Seanime, open **Extensions**.
2. Click **Add extension** and paste this manifest URL:

   ```
   https://raw.githubusercontent.com/Naluks/seanime-sequel-alert/main/sequel-alert.json
   ```

3. Click **Find**, then **Install**.
4. Open the plugin's permission prompt and **grant every permission** it lists (see [Permissions](#permissions) for why each one is needed).
5. Reload the page (**Ctrl+R**) so the plugin starts.

**Updating:** Seanime may not update plugins that use the script permission by itself. If a new version is not picked up, remove the plugin and add it again with the same URL, then reload and grant the permissions again.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage` | Remembers which anime you muted and your button settings. |
| `anilist` | Reads your list and the relations (sequels, prequels) of each anime. |
| `dom-script-manipulation` (unsafe flag) | Runs a small script inside Seanime's page. This is how the plugin adds buttons and handles clicks instantly. Seanime shows a warning for this flag and turns off auto-update for the plugin. |

## How to use it

1. Open an anime page and look at the **Sequel** button.
2. Open **Search**, scroll to the bottom of the filters and switch **Missed sequels** on.
3. Change any filter, or use the Exclude Anime on List buttons, and the results follow.

## Good to know

- Only **direct** sequels and prequels are checked. For a full watch order use a tool such as AniList Watch Order.
- The tags filter of the Search page is not applied to missed sequels, and *Trending* / *Most popular* sort by release date.
- The first computation can take a moment on a very large list.

## Changelog

- **1.5.1** - Internal: the drawing of the missed-sequels panel on the search page no longer uses `try / finally` inside async code (a possible cause of the plugin-engine crash "index out of range"). Nothing changes in how it looks.
- **1.5.0** - With two separate buttons, the Prequel button now also flashes when the anime is Watching, Planning, Paused or Rewatching and its prequel is not watched (not when it is Completed or Dropped). New: **Prequel button first, then Sequel** (tray switch, or *Switch the buttons* in the button menu) and **Never flash** (tray switch, or in the button menu) to turn the flashing off for every anime.
- **1.4.1** - The Sequel / Prequel menus no longer close by themselves: when the button is redrawn (your list changed, the page refreshed) the open menu is put back. Only an outside click or choosing something closes it.
- **1.4.0** - New tray with a setting to split the Sequel / Prequel button into two buttons, with switches to hide either one. Opening one menu closes the other. Small internal change to avoid a rare engine error.
- **1.3.3** - Missed sequels now follows the Tags filter (it reads the tags of your missed sequels from AniList the first time a tag is selected).
- **1.3.2** - Missed sequels now shows up when "Exclude my list" or "Only my list" is selected (the Exclude plugin was hiding it). The cards work with Hover Redesign. Manga and novels are no longer listed.
- **1.3.1** - Fixed Missed sequels showing nothing with no filters (the adult flag was being read wrongly, so every entry looked adult). The switch now matches the Adult switch's size and position.
- **1.3.0** - Fixed Missed sequels showing nothing with no filters: the filters and the Exclude buttons are now read straight from the page, and the panel tells you which filters it read. The switch is aligned exactly with the Adult switch. The plugin heals itself if it stops responding.
- **1.2.0** - Missed sequels lists every unwatched sequel (released or not, listed or not), follows the native filters and Exclude Anime on List. Adult-style switch.
- **1.1.0** - Clicks are handled inside the page so everything reacts on the first click.
- **1.0.1** - "Checking..." state and faster retries.
- **1.0.0** - First release.

## More plugins by Naluks

| Plugin | What it does |
| --- | --- |
| [Entry Page Tools](https://github.com/Naluks/seanime-entry-page-tools) | Watch/Continue button, AniList editor, episode tools and skip buttons on every anime page |
| [Planning Watch](https://github.com/Naluks/seanime-planning-watch) | A page that reminds you what to start and what to resume |
| [Studio Follow](https://github.com/Naluks/seanime-studio-follow) | Follow studios and staff, browse everything they made |
| [For You](https://github.com/Naluks/seanime-for-you) | Personal recommendations from your highest rated anime |
| [Check Watched Episodes](https://github.com/Naluks/check-watched-episodes) | Green "Watched" marks on the episodes you finished |
| [Exclude Anime on List](https://github.com/Naluks/Remove-anime-already-on-list) | Hide anime you already have from Home carousels |
| [Recently Watched](https://github.com/Naluks/Recently-watched-seanime) | A "Recently watched" row on your Home screen |
| [Hover Redesign](https://github.com/Naluks/seanime-hover-redesign) | A cleaner hover card on every poster |

---
Made by [Naluks](https://github.com/Naluks). Found a bug or have an idea? [Open an issue](https://github.com/Naluks/seanime-sequel-alert/issues).
