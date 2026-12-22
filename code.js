/// <reference path="./plugin.d.ts" />
/// <reference path="./app.d.ts" />
/// <reference path="./core.d.ts" />

// Sequel Alert for Seanime
// A Sequel / Prequel button on the anime page that flashes when you finish an anime and have not watched
// its direct sequel or prequel, plus a "Missed sequels" switch on the Search page.

function init() {
    $ui.register((ctx) => {
        const ROW = "[data-anime-meta-section-buttons-row]"
        const BAR = "[data-sa-bar]"
        const OPTIONS = "[data-advanced-search-options-content]"
        const LIST = "[data-search-page-list]"

        // ------------------------------------------------------------------ storage
        function load(key, fallback) {
            try {
                const v = $storage.get(key)
                return v === undefined || v === null ? fallback : JSON.parse(JSON.stringify(v))
            }
            catch (e) {
                return fallback
            }
        }
        const muted = load("muted", {}) // mediaId -> true: "stop flashing for this anime"
        function saveMuted() {
            $storage.set("muted", muted)
        }

        // Settings (tray): one button for both, or two separate buttons
        const settings = Object.assign({ split: false, showSequel: true, showPrequel: true, swap: false, noFlash: false }, load("settings", {}))
        function saveSettings() {
            $storage.set("settings", settings)
        }

        function esc(text) {
            return String(text === undefined || text === null ? "" : text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
        }

        // A page request can wait forever when the page is busy or reloading: never wait more than a few seconds for one
        const TIMEOUT = { timeout: true }
        function within(promise, ms) {
            return new Promise((resolve) => {
                let done = false
                ctx.setTimeout(() => { if (!done) { done = true; resolve(TIMEOUT) } }, ms)
                Promise.resolve(promise).then((v) => { if (!done) { done = true; resolve(v) } }, () => { if (!done) { done = true; resolve(null) } })
            })
        }

        // ------------------------------------------------------------------ your list
        function listEntry(id) {
            try {
                const collection = $anilist.getAnimeCollection(false)
                const lists = (collection && collection.MediaListCollection && collection.MediaListCollection.lists) || []
                for (let i = 0; i < lists.length; i++) {
                    const entries = lists[i].entries || []
                    for (let j = 0; j < entries.length; j++) {
                        if (entries[j].media && entries[j].media.id === id) return entries[j]
                    }
                }
            }
            catch (e) {
                console.error("sequel-alert: could not read your list", e)
            }
            return null
        }

        // "Watched" means you started it at some point
        function watched(entry) {
            if (!entry) return false
            const status = String(entry.status || "")
            return (Number(entry.progress) || 0) > 0 || status === "COMPLETED" || status === "CURRENT" || status === "REPEATING"
        }

        const STATUS_TEXT = { RELEASING: "Releasing", NOT_YET_RELEASED: "Not yet released", FINISHED: "Finished", CANCELLED: "Cancelled", HIATUS: "On hiatus" }
        const FORMAT_TEXT = { TV: "TV", TV_SHORT: "TV Short", MOVIE: "Movie", SPECIAL: "Special", OVA: "OVA", ONA: "ONA" }
        const LIST_TEXT = { CURRENT: "Watching", PLANNING: "Planning", COMPLETED: "Completed", DROPPED: "Dropped", PAUSED: "Paused", REPEATING: "Rewatching" }

        // ------------------------------------------------------------------ direct sequels and prequels
        const relCache = {} // id -> { at, items }
        const relFailed = {}

        function relations(id) {
            const hit = relCache[id]
            if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.items
            if (relFailed[id] && Date.now() - relFailed[id] < 45 * 1000) return hit ? hit.items : []
            try {
                const details = $anilist.getAnimeDetails(id)
                const edges = (details && details.relations && details.relations.edges) || []
                const items = []
                edges.forEach((edge) => {
                    const kind = String(edge.relationType || "")
                    const node = edge.node
                    if ((kind === "SEQUEL" || kind === "PREQUEL") && node && node.id && ["MUSIC", "MANGA", "NOVEL", "ONE_SHOT"].indexOf(String(node.format || "")) < 0) {
                        items.push({
                            id: node.id,
                            kind: kind === "SEQUEL" ? "Sequel" : "Prequel",
                            title: String((node.title && (node.title.romaji || node.title.userPreferred || node.title.english)) || "Anime " + node.id),
                            status: String(node.status || ""),
                            format: String(node.format || ""),
                            year: node.seasonYear || (node.startDate && node.startDate.year) || 0,
                        })
                    }
                })
                relCache[id] = { at: Date.now(), items: items }
                return items
            }
            catch (e) {
                relFailed[id] = Date.now()
                console.warn("sequel-alert: could not read the relations", e)
                return hit ? hit.items : []
            }
        }

        const page = ctx.state({ pathname: "/", id: 0 })
        function currentId() {
            const p = page.get()
            return p.pathname === "/entry" ? p.id : 0
        }

        // ------------------------------------------------------------------ the button on the anime page
        let lastSig = ""
        let rendering = false
        let renderStarted = 0
        let renderAgain = false
        let rowTries = 0

        const ICON_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>'

        const CSS = "<style>"
            + "[data-sa-bar]{display:inline-flex;gap:.5rem;align-items:center}[data-sa-grp]{position:relative;display:inline-flex}[data-sa-grp] .sa-menu{display:none}[data-sa-grp][data-open] .sa-menu{display:block}"
            + ".sa-btn{display:inline-flex;align-items:center;gap:.45rem;height:2.5rem;padding:0 .9rem;border-radius:.5rem;cursor:pointer;user-select:none;font-weight:600;font-size:.9rem;color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.12)}"
            + ".sa-btn:hover{background:rgba(255,255,255,.2)}"
            + ".sa-btn.sa-dim{color:rgba(255,255,255,.5)}"
            + "@keyframes sa-flash{0%,100%{background:rgba(245,158,11,.25);border-color:#f59e0b;box-shadow:0 0 0 0 rgba(245,158,11,.7)}50%{background:rgba(245,158,11,.85);border-color:#fbbf24;box-shadow:0 0 0 7px rgba(245,158,11,0)}}"
            + ".sa-btn.sa-flash{animation:sa-flash 1.1s ease-in-out infinite;color:#fff}"
            + ".sa-menu{position:absolute;bottom:2.9rem;left:0;z-index:60;width:23rem;max-width:90vw;padding:.4rem;border-radius:.75rem;background:#0c0c10;border:1px solid rgba(255,255,255,.14);box-shadow:0 12px 40px rgba(0,0,0,.6)}"
            + ".sa-row{display:flex;gap:.6rem;align-items:center;justify-content:space-between;padding:.55rem .6rem;border-radius:.5rem;cursor:pointer}"
            + ".sa-row:hover{background:rgba(255,255,255,.08)}"
            + ".sa-t{font-weight:600;font-size:.9rem;color:#fff;line-height:1.25}"
            + ".sa-s{font-size:.75rem;color:rgba(255,255,255,.6);margin-top:.15rem}"
            + ".sa-tag{flex:none;font-size:.7rem;font-weight:700;padding:.15rem .5rem;border-radius:9999px;background:rgba(97,82,223,.35);color:#c4b9ff}"
            + ".sa-tag.sa-p{background:rgba(56,189,248,.25);color:#7dd3fc}"
            + ".sa-sep{height:1px;background:rgba(255,255,255,.1);margin:.3rem 0}"
            + ".sa-stop{padding:.5rem .6rem;border-radius:.5rem;cursor:pointer;font-size:.8rem;color:rgba(255,255,255,.75)}.sa-stop:hover{background:rgba(255,255,255,.08);color:#fff}"
            + "</style>"

        function snapshot(id) {
            const entry = listEntry(id)
            const items = relations(id)
            // No answer from AniList yet (still loading or failed): say so instead of "No sequel", and try again soon
            const pending = !relCache[id]
            const status = entry ? String(entry.status || "") : "NONE"
            const rows = items.map((r) => {
                const e = listEntry(r.id)
                return Object.assign({}, r, {
                    onList: !!e,
                    listText: e ? (LIST_TEXT[String(e.status)] || String(e.status)) + (Number(e.progress) ? " " + e.progress + (e.media && e.media.episodes ? "/" + e.media.episodes : "") : "") : "",
                    seen: watched(e),
                })
            })
            // Flash when you finished this one and have not watched a direct sequel or prequel yet
            const flash = status === "COMPLETED" && !muted[id] && rows.some((r) => !r.seen)
            // The Prequel button (when the buttons are separate) also flashes while you are still going through this anime
            // (Watching, Planning, Paused, Rewatching) and its prequel is not watched; not when it is Completed or Dropped
            const flashPrequel = ["CURRENT", "PLANNING", "PAUSED", "REPEATING"].indexOf(status) > -1 && !muted[id] && rows.some((r) => r.kind === "Prequel" && !r.seen)
            return { id: id, status: status, rows: rows, flash: flash, flashPrequel: flashPrequel, muted: !!muted[id], pending: pending }
        }

        function rowHtml(r) {
            const meta = [FORMAT_TEXT[r.format] || r.format, r.year ? String(r.year) : "", STATUS_TEXT[r.status] || r.status].filter(Boolean).join(" | ")
            return "<div class=\"sa-row\" data-sa-act=\"go\" data-sa-arg=\"" + r.id + "\"><div><div class=\"sa-t\">" + esc(r.title) + "</div><div class=\"sa-s\">" + esc(meta)
                + (r.onList ? " | On your list: " + esc(r.listText) : " | Not on your list") + "</div></div>"
                + "<span class=\"sa-tag" + (r.kind === "Prequel" ? " sa-p" : "") + "\">" + r.kind + "</span></div>"
        }

        // One button with its own menu. kind: "all", "Sequel" or "Prequel"
        function groupHtml(s, kind) {
            const mine = kind === "all" ? s.rows : s.rows.filter((r) => r.kind === kind)
            const hasSequel = mine.some((r) => r.kind === "Sequel")
            const hasPrequel = mine.some((r) => r.kind === "Prequel")
            const none = kind === "all" ? "No sequel" : "No " + kind.toLowerCase()
            const text = s.pending ? "Checking..." : kind !== "all" ? (mine.length ? kind : none) : hasSequel && hasPrequel ? "Sequel / Prequel" : hasSequel ? "Sequel" : hasPrequel ? "Prequel" : none
            const empty = mine.length === 0
            const flash = !settings.noFlash && (kind === "Prequel" ? (s.flash || s.flashPrequel) : s.flash) && mine.some((r) => !r.seen)
            const emptyText = s.pending ? "Still asking AniList..." : kind === "all" ? "This anime has no direct sequel or prequel on AniList." : "This anime has no direct " + kind.toLowerCase() + " on AniList."
            const menu = "<div class=\"sa-menu\">"
                + (mine.length ? mine.map(rowHtml).join("") : "<div class=\"sa-s\" style=\"padding:.6rem\">" + emptyText + "</div>")
                + "<div class=\"sa-sep\"></div>"
                + "<div class=\"sa-stop\" data-sa-act=\"mute\" data-sa-arg=\"" + s.id + "\">" + (s.muted ? "Flash again for this anime" : "Stop button flashing for this anime") + "</div>"
                + (settings.split ? "<div class=\"sa-stop\" data-sa-act=\"swap\" data-sa-arg=\"0\">Switch the buttons (" + (settings.swap ? "Sequel first" : "Prequel first") + ")</div>" : "")
                + "<div class=\"sa-stop\" data-sa-act=\"noflash\" data-sa-arg=\"0\">" + (settings.noFlash ? "Turn flashing back on" : "Never flash (all anime)") + "</div>"
                + "</div>"
            const title = kind === "all" ? "Direct sequels and prequels" : kind === "Sequel" ? "Direct sequels" : "Direct prequels"
            return "<div data-sa-grp=\"" + kind + "\"><div class=\"sa-btn" + (flash ? " sa-flash" : "") + (empty ? " sa-dim" : "") + "\" data-sa-act=\"menu\" title=\"" + title + "\">" + ICON_BELL + "<span>" + text + "</span></div>" + menu + "</div>"
        }

        function barHtml(s) {
            const kinds = !settings.split ? ["all"] : (settings.swap ? [settings.showPrequel ? "Prequel" : "", settings.showSequel ? "Sequel" : ""] : [settings.showSequel ? "Sequel" : "", settings.showPrequel ? "Prequel" : ""]).filter(Boolean)
            return CSS + kinds.map((k) => groupHtml(s, k)).join("")
        }

        async function drawBarInner(force) {
            const id = currentId()
            if (!id) return
            const row = await within(ctx.dom.queryOne(ROW), 3000)
            if (row === TIMEOUT) return
            if (!row) {
                // The page is still being built: look again shortly
                if (rowTries < 25) {
                    rowTries++
                    ctx.setTimeout(() => scheduleBar(0, false), 600)
                }
                return
            }
            rowTries = 0
            const s = snapshot(id)
            const sig = JSON.stringify([s, settings.split, settings.showSequel, settings.showPrequel, settings.swap, settings.noFlash])
            let bar = await within(ctx.dom.queryOne(BAR), 3000)
            if (bar === TIMEOUT) return
            if (bar && !force && sig === lastSig) return
            lastSig = sig
            if (!bar) {
                bar = await ctx.dom.createElement("div")
                bar.setAttribute("data-sa-bar", "")
                row.append(bar)
            }
            bar.setInnerHTML(barHtml(s))
            // Still waiting for AniList: ask again in a little while
            if (s.pending) ctx.setTimeout(() => scheduleBar(0, false), 5000)
        }

        function drawBarDone() {
            rendering = false
            if (renderAgain) {
                renderAgain = false
                ctx.setTimeout(() => drawBar(false), 150)
            }
        }

        function drawBar(force) {
            if (!currentId()) return
            // A lost page request must never block later updates
            if (rendering && Date.now() - renderStarted > 5000) rendering = false
            if (rendering) {
                renderAgain = true
                return
            }
            rendering = true
            renderStarted = Date.now()
            drawBarInner(force).then(drawBarDone, (e) => {
                console.warn("sequel-alert: could not draw the button", e)
                drawBarDone()
            })
        }

        let barTimer = null
        function scheduleBar(delay, force) {
            if (barTimer) return
            barTimer = ctx.setTimeout(() => {
                barTimer = null
                drawBar(!!force)
            }, delay)
        }

        // ------------------------------------------------------------------ missed sequels on the Search page
        let missedOn = false
        let missed = null // null = not computed yet
        let missedError = ""
        let missedAt = 0
        let listMode = "all" // the mode of the "Exclude Anime on List" plugin
        let params = null // the filters of the Search page
        const tagCache = {} // id -> [tag names], asked from AniList only when a tag filter is on
        let tagState = "" // "", "loading", "error"
        let tagVersion = 0
        function missingTags() { return (missed || []).filter((m) => !tagCache[m.id]) }
        function loadTags() {
            if (tagState === "loading" || !missed) return
            const todo = missingTags().map((m) => m.id)
            if (!todo.length) return
            tagState = "loading"
            ctx.setTimeout(() => {
                try {
                    for (let i = 0; i < todo.length; i += 25) {
                        const ids = todo.slice(i, i + 25)
                        const q = "query{" + ids.map((id, k) => "m" + k + ":Media(id:" + id + "){id tags{name}}").join(" ") + "}"
                        const res = $anilist.customQuery({ query: q, variables: {} }, "")
                        if (res && res.errors && res.errors.length) throw new Error(String(res.errors[0].message))
                        const data = (res && res.data) || res || {}
                        ids.forEach((id, k) => {
                            const o = data["m" + k]
                            tagCache[id] = o && o.tags ? o.tags.map((t) => String(t.name)) : []
                        })
                        tagVersion++
                    }
                    tagState = ""
                }
                catch (e) {
                    tagState = "error"
                    console.warn("sequel-alert: could not read the tags", e)
                }
                tagVersion++
                drawSearch(true)
            }, 20)
        }

        const WATCHED_STATUS = { COMPLETED: 1, CURRENT: 1, REPEATING: 1 }

        // A yes/no from the app may arrive as a special object (an object is always "true" for !!): read its real value
        function isTrue(v) {
            if (v === true) return true
            if (v === false || v === null || v === undefined) return false
            try {
                if (typeof v.valueOf === "function" && v.valueOf() === true) return true
                return String(v) === "true"
            }
            catch (e) { return false }
        }

        // Every sequel of an anime you watched that you have not watched yourself, released or not, on your list or not
        function computeMissed() {
            const col = $anilist.getAnimeCollectionWithRelations()
            const lists = (col && col.MediaListCollection && col.MediaListCollection.lists) || []
            const entries = []
            const info = {}
            lists.forEach((l) => ((l && l.entries) || []).forEach((e) => {
                if (e && e.media) {
                    entries.push(e)
                    info[Number(e.media.id)] = { st: String(e.status || ""), pr: Number(e.progress) || 0 }
                }
            }))
            const NOT_ANIME = { MANGA: 1, NOVEL: 1, ONE_SHOT: 1, MUSIC: 1 }
            const isWatched = (i) => !!i && (i.pr > 0 || !!WATCHED_STATUS[i.st])
            const out = {}
            entries.forEach((e) => {
                if (!isWatched(info[Number(e.media.id)])) return
                const edges = (e.media.relations && e.media.relations.edges) || []
                edges.forEach((edge) => {
                    const n = edge && edge.node
                    if (!n || String(edge.relationType || "") !== "SEQUEL" || !n.id) return
                    const id = Number(n.id)
                    if (out[id] || NOT_ANIME[String(n.format || "")]) return
                    const mine = info[id]
                    if (isWatched(mine)) return
                    const t = n.title || {}
                    out[id] = {
                        id: id,
                        title: String(t.userPreferred || t.romaji || t.english || "Anime " + id),
                        cover: String((n.coverImage && (n.coverImage.large || n.coverImage.medium)) || ""),
                        format: String(n.format || ""),
                        status: String(n.status || ""),
                        season: String(n.season || ""),
                        year: Number(n.seasonYear || (n.startDate && n.startDate.year) || 0),
                        date: n.startDate && n.startDate.year ? Number(n.startDate.year) * 10000 + (Number(n.startDate.month) || 0) * 100 + (Number(n.startDate.day) || 0) : 0,
                        genres: (n.genres || []).map(String),
                        score: Number(n.meanScore) || 0,
                        episodes: Number(n.episodes) || 0,
                        adult: isTrue(n.isAdult),
                        mine: mine ? mine.st : "",
                        minePr: mine ? mine.pr : 0,
                    }
                })
            })
            return Object.keys(out).map((k) => out[k])
        }

        function loadMissed(force) {
            if (!force && missed && Date.now() - missedAt < 5 * 60 * 1000) return
            missedError = ""
            try {
                if (force) { try { $anilist.refreshAnimeCollection() } catch (e) {} }
                missed = computeMissed()
                missedAt = Date.now()
            }
            catch (err) {
                missedError = String(err && err.message ? err.message : err)
                console.warn("sequel-alert: could not work out the missed sequels", err)
            }
        }

        // ---- the filters of Search page (read from the page, like the Exclude Anime on List plugin does)
        const GENRES = ["Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror", "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance", "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller"]
        const SORT_LABELS = { "Trending": "date", "Release date": "date", "Highest score": "score", "Most popular": "date", "Number of episodes": "eps" }
        const STATUS_LABELS = { "Finished": "FINISHED", "Releasing": "RELEASING", "Upcoming": "NOT_YET_RELEASED", "Hiatus": "HIATUS", "Cancelled": "CANCELLED" }
        const FORMAT_LABELS = { "TV": "TV", "Movie": "MOVIE", "ONA": "ONA", "OVA": "OVA", "TV Short": "TV_SHORT", "Special": "SPECIAL" }
        const SEASON_LABELS = { "Winter": "WINTER", "Spring": "SPRING", "Summer": "SUMMER", "Fall": "FALL" }

        // The page script reads the filters straight from the page and keeps them in the bridge (see readUi in the page script)
        function readUi() {
            return within(ctx.dom.queryOne("[data-sa-bridge]"), 3000).then((b) => {
                if (!b || b === TIMEOUT) return null
                return within(b.getAttribute("data-ui"), 3000).then((raw) => {
                    if (!raw || raw === TIMEOUT) return null
                    try { return JSON.parse(String(raw)) } catch (e) { return null }
                })
            })
        }

        function parseParams(ui) {
            const p = { sort: "score", status: [], genres: [], tags: [], format: null, season: null, year: null, score: null, title: "", adult: false }
            if (!ui) return p
            p.tags = (ui.tags || []).map(String)
            ;(ui.texts || []).forEach((t) => {
                t = String(t).trim()
                if (SORT_LABELS[t]) p.sort = SORT_LABELS[t]
                else if (STATUS_LABELS[t]) p.status.push(STATUS_LABELS[t])
                else if (FORMAT_LABELS[t]) p.format = FORMAT_LABELS[t]
                else if (SEASON_LABELS[t]) p.season = SEASON_LABELS[t]
                else if (/^\d{4}$/.test(t)) p.year = Number(t)
                else if (/^[1-9]$/.test(t)) p.score = Number(t) * 10
                else if (GENRES.indexOf(t) > -1 && p.genres.indexOf(t) < 0) p.genres.push(t)
            })
            p.title = String(ui.title || "").trim().toLowerCase()
            p.adult = !!ui.adult
            return p
        }

        function filterText(p, mode) {
            const parts = []
            if (mode !== "all") parts.push(mode === "only" ? "only my list" : "excluding my list")
            if (p.title) parts.push("title \"" + p.title + "\"")
            if (p.status.length) parts.push("status " + p.status.join("/"))
            if (p.format) parts.push("format " + p.format)
            if (p.season) parts.push("season " + p.season)
            if (p.year) parts.push("year " + p.year)
            if (p.score) parts.push("score " + p.score + "+")
            if (p.genres.length) parts.push("genres " + p.genres.join("/"))
            if (p.tags.length) parts.push("tags " + p.tags.join("/"))
            if (p.adult) parts.push("adult only")
            return parts.length ? parts.join(", ") : "none"
        }

        function visibleMissed() {
            const p = params || { sort: "score", status: [], genres: [], tags: [], format: null, season: null, year: null, score: null, title: "", adult: false }
            const list = (missed || []).filter((m) => {
                if (listMode === "exclude" && m.mine) return false
                if (listMode === "only" && !m.mine) return false
                if (p.title && m.title.toLowerCase().indexOf(p.title) < 0) return false
                if (p.status.length && p.status.indexOf(m.status) < 0) return false
                if (p.format && m.format !== p.format) return false
                if (p.season && m.season !== p.season) return false
                if (p.year && m.year !== p.year) return false
                if (p.score && m.score < p.score) return false
                if (p.genres.length && !p.genres.some((g) => m.genres.indexOf(g) > -1)) return false
                if (p.tags && p.tags.length && !(tagCache[m.id] || []).some((t) => p.tags.indexOf(t) > -1)) return false
                if (p.adult !== m.adult) return false
                return true
            })
            if (p.sort === "score") list.sort((a, b) => b.score - a.score)
            else if (p.sort === "eps") list.sort((a, b) => b.episodes - a.episodes)
            else list.sort((a, b) => b.date - a.date)
            return list
        }

        function capitalize(s) {
            s = String(s || "").toLowerCase()
            return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""
        }

        function panelHtml() {
            const list = visibleMissed()
            let body
            if (missedError) body = "<p class=\"sa-note\">Could not work them out: " + esc(missedError) + "</p>"
            else if (!missed) body = "<p class=\"sa-note\">Looking for the sequels you missed...</p>"
            else if (missed.length === 0) body = "<p class=\"sa-note\">No missed sequels: you watched every sequel of what you watched.</p>"
            else if (params && params.tags.length && missingTags().length && tagState !== "error") body = "<p class=\"sa-note\">Reading the tags of your missed sequels from AniList...</p>"
            else if (params && params.tags.length && tagState === "error") body = "<p class=\"sa-note\">Could not read the tags from AniList, try Refresh.</p>"
            else if (list.length === 0) body = "<p class=\"sa-note\">None of your " + missed.length + " missed sequels match the filters above.<br><span class=\"sa-small\">Filters I read: " + esc(filterText(params || parseParams(null), listMode)) + " (" + missed.filter((x) => x.adult).length + " of " + missed.length + " are adult)</span></p>"
            else {
                body = "<div class=\"sa-grid\">" + list.map((m) => {
                    const meta = [capitalize(m.season) + (m.year ? " " + m.year : ""), FORMAT_TEXT[m.format] || m.format].filter((x) => x && String(x).trim()).join(" | ")
                    const cover = m.cover ? "<img src=\"" + esc(m.cover) + "\" alt=\"" + esc(m.title) + "\" loading=\"lazy\">" : ""
                    const listData = m.mine ? " data-list-data=\"" + esc(JSON.stringify({ status: m.mine, progress: m.minePr || 0, score: 0 })) + "\"" : ""
                    return "<div class=\"sa-card\" data-media-entry-card-container data-media-type=\"anime\" data-media-id=\"" + m.id + "\"" + listData + " data-sa-act=\"open\" data-sa-arg=\"" + m.id + "\"><div class=\"sa-cv\" data-media-entry-card-body>" + cover
                        + (m.status === "RELEASING" || m.status === "NOT_YET_RELEASED" ? "<span class=\"sa-pill\">" + (STATUS_TEXT[m.status] || m.status) + "</span>" : "")
                        + (m.mine ? "<span class=\"sa-mine\">" + esc(LIST_TEXT[m.mine] || m.mine) + "</span>" : "")
                        + (m.score ? "<span class=\"sa-sc\">" + m.score + "%</span>" : "")
                        + "</div><div class=\"sa-ct\">" + esc(m.title) + "</div><div class=\"sa-cs\">" + esc(meta) + "</div></div>"
                }).join("") + "</div>"
            }
            return "<style>"
                + LIST + ">*:not([data-sa-panel]){display:none!important}"
                + LIST + "[data-rw-search-on]>[data-sa-panel][data-sa-panel]{position:static!important;left:auto!important;top:auto!important;width:auto!important;height:auto!important;overflow:visible!important;opacity:1!important;pointer-events:auto!important;display:block!important}"
                + ".sa-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem}"
                + ".sa-head h3{font-size:1.25rem;font-weight:700}"
                + ".sa-small{font-size:.8rem;color:rgba(255,255,255,.6)}"
                + ".sa-refresh{padding:.35rem .75rem;border-radius:.5rem;cursor:pointer;font-size:.8rem;background:rgba(255,255,255,.1)}.sa-refresh:hover{background:rgba(255,255,255,.2)}"
                + ".sa-note{color:rgba(255,255,255,.7);padding:2rem 0}"
                + ".sa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr));gap:1rem}"
                + ".sa-card{cursor:pointer;position:relative}.sa-cv{position:relative;aspect-ratio:6/8;border-radius:.5rem;overflow:hidden;background:#161616}.sa-cv img{width:100%;height:100%;object-fit:cover;transition:transform .25s}.sa-card:hover img{transform:scale(1.07)}"
                + ".sa-pill{position:absolute;left:.4rem;top:.4rem;font-size:.7rem;font-weight:700;padding:.15rem .45rem;border-radius:.4rem;background:rgba(97,82,223,.9);color:#fff}"
                + ".sa-mine{position:absolute;left:0;right:0;bottom:0;text-align:center;font-size:.7rem;font-weight:700;padding:.2rem;background:rgba(22,163,74,.92);color:#fff}"
                + ".sa-sc{position:absolute;right:.4rem;top:.4rem;font-size:.7rem;font-weight:700;padding:.1rem .4rem;border-radius:.4rem;background:rgba(0,0,0,.7);color:#fff}"
                + ".sa-ct{margin-top:.5rem;font-size:.9rem;font-weight:600;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#fff}"
                + ".sa-cs{font-size:.75rem;color:rgba(255,255,255,.6);margin-top:.1rem}"
                + "</style>"
                + "<div class=\"sa-head\"><h3>Missed sequels" + (missed ? " <span class=\"sa-small\">" + list.length + (list.length !== missed.length ? " of " + missed.length : "") + "</span>" : "") + "</h3>"
                + "<div class=\"sa-refresh\" data-sa-act=\"refresh\">Refresh</div></div>" + body
        }

        let searchRendering = false
        let searchAgain = false
        let searchStarted = 0
        let panelSig = ""

        async function setMissedFlag() {
            try {
                const bridge = await ctx.dom.queryOne("[data-sa-bridge]")
                if (bridge) bridge.setAttribute("data-missed", missedOn ? "1" : "")
            }
            catch (e) {}
        }

        // The drawing itself is kept apart so no try / finally sits inside async code (it has crashed the plugin engine before):
        // drawSearch() runs it as a promise and does the clean-up afterwards, whatever happened.
        function drawSearch(force) {
            if (page.get().pathname !== "/search") return Promise.resolve()
            if (searchRendering && Date.now() - searchStarted > 5000) searchRendering = false
            if (searchRendering) { searchAgain = true; return Promise.resolve() }
            searchRendering = true
            searchAgain = false
            searchStarted = Date.now()
            return drawSearchNow(force).then(() => {}, () => {}).then(() => {
                searchRendering = false
                if (searchAgain) { searchAgain = false; scheduleSearch(50) }
            })
        }
        async function drawSearchNow(force) {
            try {
                const list = await within(ctx.dom.queryOne(LIST), 3000)
                let panel = await within(ctx.dom.queryOne("[data-sa-panel]"), 3000)
                if (list === TIMEOUT || panel === TIMEOUT) return
                if (missedOn && list) {
                    if (!missed && !missedError) loadMissed(false)
                    const ui = await readUi()
                    listMode = ui && (ui.mode === "only" || ui.mode === "exclude") ? ui.mode : "all"
                    params = parseParams(ui)
                    if (params.tags.length && missed && missingTags().length && tagState === "") { tagState = ""; loadTags() }
                    const psig = JSON.stringify([missed ? missed.length : -1, missedError, listMode, params, tagVersion, tagState])
                    if (!panel) {
                        panel = await ctx.dom.createElement("div")
                        panel.setAttribute("data-sa-panel", "")
                        list.append(panel)
                        panelSig = ""
                    }
                    if (force || psig !== panelSig) {
                        panelSig = psig
                        panel.setInnerHTML(panelHtml())
                    }
                }
                else if (panel) {
                    panel.remove()
                    panelSig = ""
                }
            }
            catch (e) {
                console.warn("sequel-alert: could not draw the missed sequels", e)
            }
        }

        let searchTimer = null
        function scheduleSearch(delay) {
            if (searchTimer) return
            searchTimer = ctx.setTimeout(() => {
                searchTimer = null
                drawSearch(false)
            }, delay)
        }

        // ------------------------------------------------------------------ the page script
        // This function runs inside the page: clicks are handled right there (instant) and only the result is sent to the plugin
        function saClient() {
            var VERSION = "10"
            if (window.__saClient === VERSION) return
            if (typeof window.__saDispose === "function") { try { window.__saDispose() } catch (e) {} }
            window.__saClient = VERSION
            var counter = 0
            function send(act, arg) {
                var b = document.querySelector("[data-sa-bridge]")
                if (!b) return
                counter++
                b.setAttribute("data-act", act)
                b.setAttribute("data-arg", String(arg || ""))
                b.setAttribute("data-seq", String(Date.now()) + "-" + counter)
                b.click()
            }
            // The button is redrawn when your list changes: the open menu is remembered here and put back on the new copy
            var openKind = null
            function reopen() {
                if (openKind === null) return
                var g = document.querySelector("[data-sa-grp=\"" + openKind + "\"]")
                if (g && !g.hasAttribute("data-open")) g.setAttribute("data-open", "")
            }
            var watcher = new MutationObserver(function () { reopen() })
            watcher.observe(document.body, { childList: true, subtree: true })
            function closeMenus() {
                openKind = null
                Array.prototype.forEach.call(document.querySelectorAll("[data-sa-grp][data-open]"), function (e) { e.removeAttribute("data-open") })
            }
            function setChecked(c, on) {
                var st = on ? "checked" : "unchecked"
                Array.prototype.forEach.call(c.querySelectorAll("[data-state]"), function (e) { e.setAttribute("data-state", st) })
                var btn = c.querySelector("button")
                if (btn) btn.setAttribute("aria-checked", on ? "true" : "false")
                c.setAttribute("data-sa-on", on ? "1" : "")
            }
            function onClick(e) {
                if (e.target && e.target.closest && e.target.closest(".hr-over")) return // Hover Redesign's own buttons
                if (e.target && e.target.closest && e.target.closest("[data-sa-bridge]")) return // the plugin's own messages
                var t = e.target && e.target.closest ? e.target.closest("[data-sa-act]") : null
                if (!t) {
                    if (!(e.target && e.target.closest && e.target.closest("[data-sa-bar]"))) closeMenus()
                    return
                }
                e.preventDefault()
                e.stopPropagation()
                var act = t.getAttribute("data-sa-act")
                var arg = t.getAttribute("data-sa-arg") || ""
                if (act === "menu") {
                    var grp = t.closest("[data-sa-grp]")
                    if (grp) {
                        var was = grp.hasAttribute("data-open")
                        closeMenus()
                        if (!was) { grp.setAttribute("data-open", ""); openKind = grp.getAttribute("data-sa-grp") }
                    }
                    return
                }
                if (act === "go") closeMenus()
                if (act === "missed") setChecked(t, !t.getAttribute("data-sa-on"))
                send(act, arg)
            }
            document.addEventListener("click", onClick, true)

            // The "Missed sequels" switch is a copy of the Adult switch, placed in the same row
            function place() {
                try {
                    var box = document.querySelector("[data-advanced-search-options-content]")
                    if (!box) return
                    var bridge = document.querySelector("[data-sa-bridge]")
                    var on = !!(bridge && bridge.getAttribute("data-missed"))
                    var mine = box.querySelector("[data-sa-switch]")
                    if (mine) { if (!!mine.getAttribute("data-sa-on") !== on) setChecked(mine, on); return }
                    var sw = box.querySelector("[role=switch]")
                    var cell, copy
                    if (!sw) {
                        // No Adult switch (adult content is off): build the same switch by hand, in its own cell
                        cell = document.createElement("div")
                        cell.setAttribute("data-sa-cell", "")
                        box.appendChild(cell)
                        cell.innerHTML = "<div class=\"UI-Switch__container inline-flex gap-2 items-center\"><button type=\"button\" class=\"UI-Switch__root peer inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors data-[state=unchecked]:bg-gray-900 data-[state=checked]:bg-brand h-[1.3rem] w-9\" data-state=\"unchecked\"><span class=\"UI-Switch__thumb pointer-events-none block rounded-full data-[state=checked]:bg-white shadow-lg ring-0 transition-transform data-[state=unchecked]:translate-x-[0.15rem] data-[state=unchecked]:bg-white/50 h-4 w-4 data-[state=checked]:translate-x-[1.05rem]\" data-state=\"unchecked\"></span></button><div class=\"flex items-center gap-1\"><label class=\"UI-Switch__label relative font-normal text-sm cursor-pointer select-none\">Missed sequels</label></div></div>"
                        copy = cell.firstChild
                    }
                    else {
                        cell = sw
                        while (cell.parentElement && cell.parentElement !== box) cell = cell.parentElement
                        copy = (sw.closest(".UI-Switch__container") || sw.parentElement).cloneNode(true)
                    }
                    copy.setAttribute("data-sa-switch", "")
                    copy.setAttribute("data-sa-act", "missed")
                    copy.setAttribute("title", "Every sequel of the anime you watched that you have not watched yet, released or not")
                    Array.prototype.forEach.call(copy.querySelectorAll("[id]"), function (e) { e.removeAttribute("id") })
                    Array.prototype.forEach.call(copy.querySelectorAll("[for]"), function (e) { e.removeAttribute("for") })
                    Array.prototype.forEach.call(copy.querySelectorAll("input,[role]"), function (e) { if (e.tagName === "INPUT") e.remove(); else e.removeAttribute("role") })
                    var label = copy.querySelector("label")
                    if (label) label.textContent = "Missed sequels"
                    if (cell.hasAttribute("data-sa-cell")) { /* already inside */ }
                    else {
                        cell.style.display = "flex"
                        cell.style.alignItems = "center"
                        cell.style.flexWrap = "nowrap"
                        cell.style.columnGap = "1rem"
                        cell.style.width = "fit-content"
                        cell.appendChild(copy)
                    }
                    setChecked(copy, on)
                } catch (e) {}
            }
            // What the plugin needs to know about the filters, read from the real page and handed over through the bridge
            function readUi() {
                try {
                    var box = document.querySelector("[data-advanced-search-options-container]")
                    var bridge = document.querySelector("[data-sa-bridge]")
                    if (!box || !bridge) return
                    var texts = []
                    var w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null)
                    var n
                    while ((n = w.nextNode())) {
                        var pe = n.parentElement
                        if (pe && pe.closest("[data-sa-switch],[data-sa-cell],script,style,[data-advanced-search-options-tags]")) continue
                        var t = String(n.nodeValue || "").trim()
                        if (t) texts.push(t)
                    }
                    var tags = []
                    var tbox = document.querySelector("[data-advanced-search-options-tags]")
                    if (tbox) {
                        var tw = document.createTreeWalker(tbox, NodeFilter.SHOW_TEXT, null)
                        var tn
                        while ((tn = tw.nextNode())) {
                            var tt = String(tn.nodeValue || "").trim()
                            if (tt && tt !== "All tags") tags.push(tt)
                        }
                    }
                    var inp = box.querySelector("input[placeholder=\"Title\"]")
                    var sw = box.querySelector("[role=switch]")
                    var mode = "all"
                    var btns = document.querySelectorAll("[data-rw-search-control] button")
                    if (btns.length >= 3) {
                        var act = function (b) { return /97,\s*82,\s*223/.test(getComputedStyle(b).backgroundColor) }
                        if (act(btns[2])) mode = "only"
                        else if (act(btns[1])) mode = "exclude"
                    }
                    var json = JSON.stringify({ texts: texts, tags: tags, title: inp ? inp.value : "", adult: !!(sw && sw.getAttribute("aria-checked") === "true"), mode: mode })
                    if (bridge.getAttribute("data-ui") !== json) bridge.setAttribute("data-ui", json)
                } catch (e) {}
            }
            // The copy sits exactly level with the Adult switch (same centre line for the switch and for the text)
            function align() {
                try {
                    var box = document.querySelector("[data-advanced-search-options-content]")
                    var mine = box && box.querySelector("[data-sa-switch]")
                    var sw = box && box.querySelector("[role=switch]")
                    if (!mine || !sw) return
                    var mb = mine.querySelector("button"), ml = mine.querySelector("label")
                    var oc = sw.closest(".UI-Switch__container") || sw.parentElement
                    var ol = oc && oc.querySelector("label")
                    var a = sw.getBoundingClientRect(), b = mb.getBoundingClientRect()
                    if (!a.height || !b.height) return
                    // same size as the Adult switch (a tiny difference in size looks like a shift)
                    if (Math.abs(a.width - b.width) > 0.5 || Math.abs(a.height - b.height) > 0.5) {
                        mb.style.width = a.width + "px"
                        mb.style.height = a.height + "px"
                        mb.style.minWidth = a.width + "px"
                        mb.style.minHeight = a.height + "px"
                        mb.style.flex = "none"
                        b = mb.getBoundingClientRect()
                    }
                    var oth = sw.querySelector(".UI-Switch__thumb"), mth = mb.querySelector(".UI-Switch__thumb")
                    if (oth && mth) {
                        var ot = oth.getBoundingClientRect(), mt = mth.getBoundingClientRect()
                        if (Math.abs(ot.width - mt.width) > 0.5 || Math.abs(ot.height - mt.height) > 0.5) {
                            mth.style.width = ot.width + "px"
                            mth.style.height = ot.height + "px"
                        }
                    }
                    var dy = (a.top + a.height / 2) - (b.top + b.height / 2)
                    if (Math.abs(dy) > 0.4) {
                        var cur = parseFloat(mine.getAttribute("data-sa-dy") || "0") || 0
                        cur += dy
                        mine.setAttribute("data-sa-dy", String(cur))
                        mine.style.position = "relative"
                        mine.style.top = cur + "px"
                    }
                    if (ol && ml) {
                        var o = ol.getBoundingClientRect(), m = ml.getBoundingClientRect()
                        var dl = (a.top + a.height / 2 - (o.top + o.height / 2)) - (b.top + b.height / 2 - (m.top + m.height / 2))
                        if (Math.abs(dl) > 0.4) {
                            var cl = parseFloat(ml.getAttribute("data-sa-dl") || "0") || 0
                            cl += -dl
                            ml.setAttribute("data-sa-dl", String(cl))
                            ml.style.position = "relative"
                            ml.style.top = cl + "px"
                        }
                    }
                } catch (e) {}
            }
            function tick() { place(); align(); readUi() }
            var placeTimer = setInterval(tick, 400)
            window.__saDispose = function () { clearInterval(placeTimer); watcher.disconnect(); document.removeEventListener("click", onClick, true); window.__saClient = null }
        }

        let setupRunning = false
        let setupStarted = 0
        async function setup() {
            if (setupRunning && Date.now() - setupStarted > 10000) setupRunning = false
            if (setupRunning) return
            setupRunning = true
            setupStarted = Date.now()
            try {
                if (await within(ctx.dom.queryOne("[data-sa-bridge]"), 4000)) {
                    setupRunning = false
                    return // there, or the page is too busy to answer: try again later
                }
                const bridge = await ctx.dom.createElement("div")
                bridge.setAttribute("data-sa-bridge", "")
                bridge.setCssText("display:none")
                ctx.dom.asElement(bridge.id).addEventListener("click", async () => {
                    try {
                        const el = await ctx.dom.queryOne("[data-sa-bridge]")
                        if (!el) return
                        const act = String(await el.getAttribute("data-act"))
                        const arg = String(await el.getAttribute("data-arg"))
                        handle(act, arg)
                    }
                    catch (e) {
                        console.warn("sequel-alert: could not handle a click", e)
                    }
                })
                const script = await ctx.dom.createElement("script")
                script.setProperty("text", "(" + String(saClient) + ")()")
            }
            catch (e) {
                console.warn("sequel-alert: setup failed", e)
            }
            setupRunning = false
        }

        function handle(act, arg) {
            const id = Number(arg) || 0
            if (act === "mute") {
                if (muted[id]) delete muted[id]
                else muted[id] = true
                saveMuted()
                lastSig = ""
                scheduleBar(0, true)
            }
            else if (act === "swap") {
                settings.swap = !settings.swap
                try { swapRef.setValue(settings.swap) } catch (e) {}
                redrawButtons()
            }
            else if (act === "noflash") {
                settings.noFlash = !settings.noFlash
                try { noFlashRef.setValue(settings.noFlash) } catch (e) {}
                redrawButtons()
            }
            else if (act === "go" || act === "open") {
                ctx.screen.navigateTo("/entry", { id: String(id) })
            }
            else if (act === "missed") {
                missedOn = !missedOn
                setMissedFlag()
                panelSig = ""
                ctx.setTimeout(() => drawSearch(true), 30)
            }
            else if (act === "refresh") {
                if (tagState === "error") tagState = ""
                loadMissed(true)
                drawSearch(true)
            }
        }

        // ------------------------------------------------------------------ tray: settings
        const tray = ctx.newTray({ iconUrl: "https://raw.githubusercontent.com/Naluks/seanime-sequel-alert/main/icon.png", withContent: true, width: "22rem", tooltipText: "Sequel Alert" })
        const trayRev = ctx.state(0)
        function bump() { trayRev.set(trayRev.get() + 1) }
        const splitRef = ctx.fieldRef(settings.split)
        const showSequelRef = ctx.fieldRef(settings.showSequel)
        const showPrequelRef = ctx.fieldRef(settings.showPrequel)
        const swapRef = ctx.fieldRef(settings.swap)
        const noFlashRef = ctx.fieldRef(settings.noFlash)
        function redrawButtons() {
            saveSettings()
            lastSig = ""
            scheduleBar(0, true)
            bump()
        }
        ctx.registerEventHandler("sa-split", (event) => {
            settings.split = !!(event && event.value !== undefined ? event.value : splitRef.current)
            redrawButtons()
        })
        ctx.registerEventHandler("sa-show-sequel", (event) => {
            settings.showSequel = !!(event && event.value !== undefined ? event.value : showSequelRef.current)
            redrawButtons()
        })
        ctx.registerEventHandler("sa-show-prequel", (event) => {
            settings.showPrequel = !!(event && event.value !== undefined ? event.value : showPrequelRef.current)
            redrawButtons()
        })
        ctx.registerEventHandler("sa-swap", (event) => {
            settings.swap = !!(event && event.value !== undefined ? event.value : swapRef.current)
            redrawButtons()
        })
        ctx.registerEventHandler("sa-noflash", (event) => {
            settings.noFlash = !!(event && event.value !== undefined ? event.value : noFlashRef.current)
            redrawButtons()
        })
        tray.render(() => {
            const items = [
                tray.text("Sequel Alert", { style: { fontWeight: "600", fontSize: "1rem" } }),
                tray.switch("Two separate buttons, Sequel and Prequel, instead of one Sequel / Prequel button", { fieldRef: splitRef, onChange: "sa-split", side: "right" }),
            ]
            if (settings.split) items.push(tray.div([
                tray.switch("Show the Sequel button", { fieldRef: showSequelRef, onChange: "sa-show-sequel", side: "right" }),
                tray.switch("Show the Prequel button", { fieldRef: showPrequelRef, onChange: "sa-show-prequel", side: "right" }),
                tray.switch("Prequel button first, then Sequel", { fieldRef: swapRef, onChange: "sa-swap", side: "right" }),
            ], { style: { marginLeft: "1rem", paddingLeft: "0.75rem", borderLeft: "2px solid rgba(255,255,255,0.15)", display: "flex", flexDirection: "column", gap: "0.5rem" } }))
            items.push(tray.switch("Never flash (turns the flashing off for every anime)", { fieldRef: noFlashRef, onChange: "sa-noflash", side: "right" }))
            return tray.stack(items, { gap: 3 })
        })
        ctx.effect(() => { tray.update() }, [trayRev])

        // ------------------------------------------------------------------ wiring
        let stops = []
        function observe() {
            stops.forEach((stop) => { try { stop() } catch (e) {} })
            stops = []
            try {
                stops.push(ctx.dom.observe(ROW, () => scheduleBar(120, false))[0])
                stops.push(ctx.dom.observe(OPTIONS, () => scheduleSearch(120))[0])
            }
            catch (e) {
                console.warn("sequel-alert: could not watch the page", e)
            }
        }

        let lastPath = ""
        ctx.screen.onNavigate((e) => {
            const cameFrom = lastPath
            lastPath = e.pathname
            page.set({ pathname: e.pathname, id: Number(e.searchParams && e.searchParams.id) || 0 })
            if (e.pathname === "/entry") {
                lastSig = ""
                scheduleBar(300, true)
                ctx.setTimeout(() => scheduleBar(0, true), 1500)
            }
            if (e.pathname === "/search") {
                if (cameFrom !== "/search") { missedOn = false; panelSig = ""; setMissedFlag() }
                scheduleSearch(400)
            }
        })

        ctx.dom.onReady(async () => {
            await setup()
            observe()
            try {
                const s = ctx.screen.state().get()
                page.set({ pathname: s.pathname, id: Number(s.searchParams && s.searchParams.id) || 0 })
            }
            catch (e) {}
            scheduleBar(300, true)
            scheduleSearch(400)
        })

        ctx.dom.onMainTabReady(async () => {
            await setup()
            rendering = false
            searchRendering = false
            lastSig = ""
            observe()
            scheduleBar(300, true)
            scheduleSearch(400)
        })

        // Heal by itself: if the page lost the bridge (reload, reconnect) or a request got stuck, set everything up again
        ctx.setInterval(async () => {
            try {
                if (rendering && Date.now() - renderStarted > 5000) rendering = false
                if (searchRendering && Date.now() - searchStarted > 5000) searchRendering = false
                const b = await within(ctx.dom.queryOne("[data-sa-bridge]"), 4000)
                if (b !== TIMEOUT && !b) {
                    await setup()
                    observe()
                    lastSig = ""
                    panelSig = ""
                    if (currentId()) scheduleBar(200, true)
                    if (page.get().pathname === "/search") scheduleSearch(200)
                }
            }
            catch (e) {}
        }, 6000)

        // Keep the flashing up to date when your list changes
        ctx.setInterval(() => {
            if (currentId()) scheduleBar(0, false)
            if (missedOn && page.get().pathname === "/search") scheduleSearch(0)
        }, 1500)
    })
}
