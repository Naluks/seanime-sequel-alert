# Sequel Alert

A Seanime plugin that warns you about the direct sequel or prequel of an anime you finished.

## Anime page
- A **Sequel / Prequel** button is always on the anime page (next to the Download button).
- It **flashes** only when you have **completed** that anime and its direct sequel or prequel is not watched yet. Releasing and not-yet-released ones count.
- It stops flashing when you watch that season, or when you open the button and click **Stop button flashing for this anime**. Use **Flash again for this anime** to undo it.
- Click the button to see the related anime and open any of them. Only direct sequels and prequels are checked (use AniList Watch Order for the full tree).

## Search page: Missed sequels
- A **Missed sequels** toggle sits right after the Adult toggle.
- When on, the results show the sequels of anime you watched that are not on your list yet (Seanime's own missed sequels list, cached for a while by Seanime).
- Pairs well with **Exclude Anime on List**: the toggle only replaces the results area while it is on and puts everything back when off.

## Install
Add the manifest URL in Seanime > Extensions:
`https://raw.githubusercontent.com/Naluks/seanime-sequel-alert/main/sequel-alert.json`
Then reload the page (Ctrl+R) and grant the permissions.

## Permissions
- storage: remembers which anime you muted
- anilist: reads your list and the relations of each anime
- network (127.0.0.1 / localhost only): asks your own Seanime for the missed sequels

## Changelog

- 1.0.1: The button shows "Checking..." until AniList answers, retries faster, and no longer stays blank.
- 1.1.0: Clicks are handled inside the page, so the Sequel button and the Missed sequels toggle react on the first click (needs the script permission, re-grant after updating). Missed sequels looks like the Adult switch and sits in the same row; it notices "Only my list" from Exclude Anime on List.
- 1.2.0: Missed sequels now lists every sequel of anime you watched that you have not watched yet, released or not, even if it is on your list. It follows the native Search filters and the Exclude Anime on List buttons. The switch is a copy of the Adult switch, in the same row. No AniList request is made (it uses the collection Seanime already has).
