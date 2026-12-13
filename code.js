/// <reference path="./plugin.d.ts" />
/// <reference path="./app.d.ts" />
/// <reference path="./core.d.ts" />

// Sequel Alert for Seanime
// A Sequel / Prequel button on the anime page that flashes when you finish an anime and have not watched
// its direct sequel or prequel, plus a "Missed sequels" toggle on the Search page.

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

        function esc(text) {
            return String(text === undefined || text === null ? "" : text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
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
                    if ((kind === "SEQUEL" || kind === "PREQUEL") && node && node.id && String(node.format || "") !== "MUSIC") {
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
            + "[data-sa-bar]{position:relative;display:inline-flex}[data-sa-bar] .sa-menu{display:none}[data-sa-bar][data-open] .sa-menu{display:block}"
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
            return { id: id, status: status, rows: rows, flash: flash, muted: !!muted[id], pending: pending }
        }

        function barHtml(s) {
            const hasSequel = s.rows.some((r) => r.kind === "Sequel")
            const hasPrequel = s.rows.some((r) => r.kind === "Prequel")
            const text = s.pending ? "Checking..." : hasSequel && hasPrequel ? "Sequel / Prequel" : hasSequel ? "Sequel" : hasPrequel ? "Prequel" : "No sequel"
            const empty = s.rows.length === 0
            const rows = s.rows.map((r) => {
                const meta = [FORMAT_TEXT[r.format] || r.format, r.year ? String(r.year) : "", STATUS_TEXT[r.status] || r.status].filter(Boolean).join(" | ")
                return "<div class=\"sa-row\" data-sa-act=\"go\" data-sa-arg=\"" + r.id + "\"><div><div class=\"sa-t\">" + esc(r.title) + "</div><div class=\"sa-s\">" + esc(meta)
                    + (r.onList ? " | On your list: " + esc(r.listText) : " | Not on your list") + "</div></div>"
                    + "<span class=\"sa-tag" + (r.kind === "Prequel" ? " sa-p" : "") + "\">" + r.kind + "</span></div>"
            })
            const menu = "<div class=\"sa-menu\">"
                + (rows.length ? rows.join("") : "<div class=\"sa-s\" style=\"padding:.6rem\">" + (s.pending ? "Still asking AniList..." : "This anime has no direct sequel or prequel on AniList.") + "</div>")
                + "<div class=\"sa-sep\"></div>"
                + "<div class=\"sa-stop\" data-sa-act=\"mute\" data-sa-arg=\"" + s.id + "\">" + (s.muted ? "Flash again for this anime" : "Stop button flashing for this anime") + "</div>"
                + "</div>"
            return CSS + "<div class=\"sa-btn" + (s.flash ? " sa-flash" : "") + (empty ? " sa-dim" : "") + "\" data-sa-act=\"menu\" title=\"Direct sequels and prequels\">" + ICON_BELL + "<span>" + text + "</span></div>" + menu
        }

        async function drawBar(force) {
            const id = currentId()
            if (!id) return
            // A lost page request must never block later updates
            if (rendering && Date.now() - renderStarted > 5000) rendering = false
            if (rendering) {
                renderAgain = true
                return
            }
            rendering = true
            renderStarted = Date.now()
            try {
                const row = await ctx.dom.queryOne(ROW)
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
                const sig = JSON.stringify([s])
                let bar = await ctx.dom.queryOne(BAR)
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
            catch (e) {
                console.warn("sequel-alert: could not draw the button", e)
            }
            finally {
                rendering = false
                if (renderAgain) {
                    renderAgain = false
                    ctx.setTimeout(() => drawBar(false), 150)
                }
            }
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
        let missed = null // null = not loaded yet
        let missedError = ""
        let missedLoading = false
        let missedAt = 0
        let apiBaseUrl = ""

        function getBase() {
            if (apiBaseUrl) return Promise.resolve(apiBaseUrl)
            return ctx.dom.queryOne("html").then((html) => (html ? html.getProperty("baseURI") : ""), () => "").then((uri) => {
                const m = /^https?:\/\/([^\/:]+)(?::(\d+))?/.exec(String(uri || ""))
                apiBaseUrl = "http://127.0.0.1:" + (m && m[2] ? m[2] : "43211")
                return apiBaseUrl
            })
        }

        function loadMissed(force) {
            if (missedLoading) return
            if (!force && missed && Date.now() - missedAt < 10 * 60 * 1000) return
            missedLoading = true
            missedError = ""
            drawSearch(true)
            const timeout = new Promise((resolve, reject) => ctx.setTimeout(() => reject(new Error("took longer than 60s")), 60000))
            Promise.race([
                getBase().then((base) => ctx.fetch(base + "/api/v1/anilist/list-missed-sequels")).then((res) => {
                    if (res && res.ok === false) throw new Error("HTTP " + res.status)
                    return res.json()
                }),
                timeout,
            ]).then((json) => {
                const list = json && json.data ? json.data : json
                if (!list || typeof list.length !== "number") throw new Error("unexpected answer from the server")
                missed = []
                for (let i = 0; i < list.length; i++) {
                    const m = list[i]
                    if (!m || !m.id) continue
                    missed.push({
                        id: m.id,
                        title: String((m.title && (m.title.userPreferred || m.title.romaji || m.title.english)) || "Anime " + m.id),
                        cover: String((m.coverImage && (m.coverImage.large || m.coverImage.extraLarge || m.coverImage.medium)) || ""),
                        format: String(m.format || ""),
                        status: String(m.status || ""),
                        season: String(m.season || ""),
                        year: m.seasonYear || (m.startDate && m.startDate.year) || 0,
                        score: m.meanScore || 0,
                    })
                }
                missedAt = Date.now()
            }).then(null, (err) => {
                missedError = String(err && err.message ? err.message : err)
                console.warn("sequel-alert: could not load the missed sequels", err)
            }).then(() => {
                missedLoading = false
                drawSearch(true)
            })
        }

        const SEARCH_CSS = "<style>"
            + ".sa-tg{display:inline-flex;align-items:center;gap:.5rem;cursor:pointer;user-select:none;font-size:.875rem;font-weight:500;color:#e4e4e7;white-space:nowrap}"
            + ".sa-track{flex:none;width:var(--sa-w,2.5rem);height:var(--sa-h,1.5rem);border-radius:9999px;background:#52525b;position:relative;transition:background .15s}"
            + ".sa-track::after{content:'';position:absolute;top:2px;left:2px;height:calc(100% - 4px);aspect-ratio:1;border-radius:9999px;background:#fff;transition:transform .15s}"
            + ".sa-tg.sa-on .sa-track{background:#6152df}.sa-tg.sa-on .sa-track::after{left:calc(100% - 2px);transform:translateX(-100%)}"
            + "</style>"

        function toggleHtml() {
            return SEARCH_CSS + "<div class=\"sa-tg" + (missedOn ? " sa-on" : "") + "\" data-sa-act=\"missed\" title=\"Show the sequels of anime you watched that are not on your list\"><span class=\"sa-track\"></span><span>Missed sequels</span></div>"
        }

        function panelHtml() {
            let body
            if (listMode === "only") body = "<p class=\"sa-note\">\"Only my list\" is on (Exclude Anime on List), and missed sequels are by definition not on your list. Switch it to \"Show all\" or \"Exclude my list\".</p>"
            else if (missedLoading && !missed) body = "<p class=\"sa-note\">Looking for the sequels you missed... this can take a moment the first time.</p>"
            else if (missedError && !missed) body = "<p class=\"sa-note\">Could not load them: " + esc(missedError) + "</p>"
            else if (missed && missed.length === 0) body = "<p class=\"sa-note\">No missed sequels: every direct sequel of what you watched is already on your list.</p>"
            else {
                body = "<div class=\"sa-grid\">" + (missed || []).map((m) => {
                    const meta = [capitalize(m.season) + (m.year ? " " + m.year : ""), FORMAT_TEXT[m.format] || m.format].filter((x) => x && String(x).trim()).join(" | ")
                    const cover = m.cover ? "<img src=\"" + esc(m.cover) + "\" alt=\"\" loading=\"lazy\">" : ""
                    return "<div class=\"sa-card\" data-sa-act=\"open\" data-sa-arg=\"" + m.id + "\"><div class=\"sa-cv\">" + cover
                        + (m.status === "RELEASING" || m.status === "NOT_YET_RELEASED" ? "<span class=\"sa-pill\">" + (STATUS_TEXT[m.status] || m.status) + "</span>" : "")
                        + "</div><div class=\"sa-ct\">" + esc(m.title) + "</div><div class=\"sa-cs\">" + esc(meta) + "</div></div>"
                }).join("") + "</div>"
            }
            return "<style>"
                + LIST + ">*:not([data-sa-panel]){display:none!important}"
                + ".sa-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem}"
                + ".sa-head h3{font-size:1.25rem;font-weight:700}"
                + ".sa-small{font-size:.8rem;color:rgba(255,255,255,.6)}"
                + ".sa-refresh{padding:.35rem .75rem;border-radius:.5rem;cursor:pointer;font-size:.8rem;background:rgba(255,255,255,.1)}.sa-refresh:hover{background:rgba(255,255,255,.2)}"
                + ".sa-note{color:rgba(255,255,255,.7);padding:2rem 0}"
                + ".sa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr));gap:1rem}"
                + ".sa-card{cursor:pointer}.sa-cv{position:relative;aspect-ratio:6/8;border-radius:.5rem;overflow:hidden;background:#161616}.sa-cv img{width:100%;height:100%;object-fit:cover;transition:transform .25s}.sa-card:hover img{transform:scale(1.07)}"
                + ".sa-pill{position:absolute;left:.4rem;top:.4rem;font-size:.7rem;font-weight:700;padding:.15rem .45rem;border-radius:.4rem;background:rgba(97,82,223,.9);color:#fff}"
                + ".sa-ct{margin-top:.5rem;font-size:.9rem;font-weight:600;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#fff}"
                + ".sa-cs{font-size:.75rem;color:rgba(255,255,255,.6);margin-top:.1rem}"
                + "</style>"
                + "<div class=\"sa-head\"><h3>Missed sequels" + (missed && listMode !== "only" ? " <span class=\"sa-small\">" + missed.length + "</span>" : "") + "</h3>"
                + "<div class=\"sa-refresh\" data-sa-act=\"refresh\">Refresh</div></div>" + body
        }

        function capitalize(s) {
            s = String(s || "").toLowerCase()
            return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""
        }

        // The mode of the "Exclude Anime on List" plugin (its buttons are in the page; the active one is tinted)
        let listMode = "all"
        async function readListMode() {
            try {
                const btns = await ctx.dom.query("[data-rw-search-control] button")
                if (!btns || btns.length < 3) return "all"
                const active = (el) => /97,\s*82,\s*223/.test(String((el.attributes && el.attributes.style) || ""))
                if (active(btns[2])) return "only"
                if (active(btns[1])) return "exclude"
            }
            catch (e) {}
            return "all"
        }

        let searchRendering = false
        let searchAgain = false
        let searchStarted = 0
        let toggleSig = ""
        let panelSig = ""

        async function drawSearch(force) {
            if (page.get().pathname !== "/search") return
            if (searchRendering && Date.now() - searchStarted > 5000) searchRendering = false
            if (searchRendering) { searchAgain = true; return }
            searchRendering = true
            searchAgain = false
            searchStarted = Date.now()
            try {
                // the toggle goes next to the Adult switch, on the same row
                let wrap = await ctx.dom.queryOne("[data-sa-toggle-wrap]")
                if (!wrap) {
                    const box = await ctx.dom.queryOne(OPTIONS)
                    if (!box) return
                    wrap = await ctx.dom.createElement("div")
                    wrap.setAttribute("data-sa-toggle-wrap", "")
                    wrap.setCssText("display:flex;align-items:center")
                    // the page script moves it next to the Adult switch (same row)
                    box.append(wrap)
                    toggleSig = ""
                }
                const mode = await readListMode()
                const tsig = String(missedOn)
                if (force || tsig !== toggleSig) {
                    toggleSig = tsig
                    wrap.setInnerHTML(toggleHtml())
                }
                const list = await ctx.dom.queryOne(LIST)
                let panel = await ctx.dom.queryOne("[data-sa-panel]")
                if (missedOn && list) {
                    listMode = mode
                    const psig = JSON.stringify([missed, missedError, missedLoading, listMode])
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
                console.warn("sequel-alert: could not draw the Search page toggle", e)
            }
            finally {
                searchRendering = false
                if (searchAgain) { searchAgain = false; scheduleSearch(50) }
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


        // This function runs inside the page: clicks are handled right there (instant) and only the result is sent to the plugin
        function saClient() {
            var VERSION = "3"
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
            function closeMenus() {
                Array.prototype.forEach.call(document.querySelectorAll("[data-sa-bar][data-open]"), function (e) { e.removeAttribute("data-open") })
            }
            function onClick(e) {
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
                    var bar = t.closest("[data-sa-bar]")
                    if (bar) { if (bar.hasAttribute("data-open")) bar.removeAttribute("data-open"); else bar.setAttribute("data-open", "") }
                    return
                }
                if (act === "go") closeMenus()
                if (act === "missed") t.classList.toggle("sa-on")
                send(act, arg)
            }
            document.addEventListener("click", onClick, true)
            // put the Missed sequels toggle in the same row as the Adult switch
            function place() {
                try {
                    var box = document.querySelector("[data-advanced-search-options-content]")
                    var w = document.querySelector("[data-sa-toggle-wrap]")
                    var sw = box && box.querySelector("[role=switch]")
                    if (!box || !w || !sw) return
                    var cell = sw
                    while (cell.parentElement && cell.parentElement !== box) cell = cell.parentElement
                    var r = sw.getBoundingClientRect()
                    if (r.width > 8 && r.height > 8) { w.style.setProperty("--sa-w", Math.round(r.width) + "px"); w.style.setProperty("--sa-h", Math.round(r.height) + "px") }
                    if (cell === w || w.parentElement === cell) return
                    cell.style.display = "flex"
                    cell.style.alignItems = "center"
                    cell.style.flexWrap = "nowrap"
                    cell.style.columnGap = "1rem"
                    cell.appendChild(w)
                } catch (e) {}
            }
            var placeTimer = setInterval(place, 400)
            window.__saDispose = function () { clearInterval(placeTimer); document.removeEventListener("click", onClick, true); window.__saClient = null }
        }

        let setupRunning = false
        async function setup() {
            if (setupRunning) return
            setupRunning = true
            try {
                if (await ctx.dom.queryOne("[data-sa-bridge]")) return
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
            finally {
                setupRunning = false
            }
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
            else if (act === "go" || act === "open") {
                ctx.screen.navigateTo("/entry", { id: String(id) })
            }
            else if (act === "missed") {
                missedOn = !missedOn
                if (missedOn) loadMissed(false)
                toggleSig = ""
                drawSearch(true)
            }
            else if (act === "refresh") {
                loadMissed(true)
            }
        }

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
                if (cameFrom !== "/search") { missedOn = false; toggleSig = ""; panelSig = "" }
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

        // Keep the flashing up to date when your list changes
        ctx.setInterval(() => {
            if (currentId()) scheduleBar(0, false)
        }, 4000)
    })
}
