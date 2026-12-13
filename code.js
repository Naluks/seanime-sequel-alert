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
        let menuOpen = false
        let lastSig = ""
        let rendering = false
        let renderStarted = 0
        let renderAgain = false
        let rowTries = 0

        const ICON_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>'

        const CSS = "<style>"
            + "[data-sa-bar]{position:relative;display:inline-flex}"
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
            let menu = ""
            if (menuOpen) {
                const rows = s.rows.map((r) => {
                    const meta = [FORMAT_TEXT[r.format] || r.format, r.year ? String(r.year) : "", STATUS_TEXT[r.status] || r.status].filter(Boolean).join(" | ")
                    return "<div class=\"sa-row\" id=\"sa-go-" + r.id + "\"><div><div class=\"sa-t\">" + esc(r.title) + "</div><div class=\"sa-s\">" + esc(meta)
                        + (r.onList ? " | On your list: " + esc(r.listText) : " | Not on your list") + "</div></div>"
                        + "<span class=\"sa-tag" + (r.kind === "Prequel" ? " sa-p" : "") + "\">" + r.kind + "</span></div>"
                })
                menu = "<div class=\"sa-menu\">"
                    + (rows.length ? rows.join("") : "<div class=\"sa-s\" style=\"padding:.6rem\">This anime has no direct sequel or prequel on AniList.</div>")
                    + "<div class=\"sa-sep\"></div>"
                    + "<div class=\"sa-stop\" id=\"sa-mute\">" + (s.muted ? "Flash again for this anime" : "Stop button flashing for this anime") + "</div>"
                    + "</div>"
            }
            return CSS + "<div class=\"sa-btn" + (s.flash ? " sa-flash" : "") + (empty ? " sa-dim" : "") + "\" id=\"sa-btn\" title=\"Direct sequels and prequels\">" + ICON_BELL + "<span>" + text + "</span></div>" + menu
        }

        function wireBar(s, attempt) {
            ctx.setTimeout(async () => {
                try {
                    const btn = await ctx.dom.queryOne("#sa-btn")
                    if (!btn && attempt < 4) {
                        wireBar(s, attempt + 1)
                        return
                    }
                    if (btn) {
                        btn.addEventListener("click", () => {
                            menuOpen = !menuOpen
                            drawBar(true)
                        })
                    }
                    const mute = await ctx.dom.queryOne("#sa-mute")
                    if (mute) {
                        mute.addEventListener("click", () => {
                            if (muted[s.id]) delete muted[s.id]
                            else muted[s.id] = true
                            saveMuted()
                            drawBar(true)
                        })
                    }
                    for (let i = 0; i < s.rows.length; i++) {
                        const target = s.rows[i].id
                        const row = await ctx.dom.queryOne("#sa-go-" + target)
                        if (row) {
                            row.addEventListener("click", () => {
                                menuOpen = false
                                ctx.screen.navigateTo("/entry", { id: String(target) })
                            })
                        }
                    }
                }
                catch (e) {
                    console.warn("sequel-alert: could not connect the buttons", e)
                }
            }, 80)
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
                const sig = JSON.stringify([s, menuOpen])
                let bar = await ctx.dom.queryOne(BAR)
                if (bar && !force && sig === lastSig) return
                lastSig = sig
                if (!bar) {
                    bar = await ctx.dom.createElement("div")
                    bar.setAttribute("data-sa-bar", "")
                    row.append(bar)
                }
                bar.setInnerHTML(barHtml(s))
                wireBar(s, 0)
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
            + ".sa-tg{display:inline-flex;align-items:center;gap:.5rem;height:2.5rem;padding:0 .75rem;border-radius:.5rem;cursor:pointer;user-select:none;font-size:.85rem;font-weight:500;color:#e4e4e7;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);white-space:nowrap}"
            + ".sa-tg:hover{background:rgba(255,255,255,.12)}"
            + ".sa-track{width:2.2rem;height:1.25rem;border-radius:9999px;background:rgba(255,255,255,.18);position:relative;transition:background .15s}"
            + ".sa-track::after{content:'';position:absolute;top:.15rem;left:.15rem;width:.95rem;height:.95rem;border-radius:9999px;background:#fff;transition:transform .15s}"
            + ".sa-tg.sa-on .sa-track{background:#6152df}.sa-tg.sa-on .sa-track::after{transform:translateX(.95rem)}"
            + "</style>"

        function toggleHtml() {
            return SEARCH_CSS + "<div class=\"sa-tg" + (missedOn ? " sa-on" : "") + "\" id=\"sa-toggle\" title=\"Show the sequels of anime you watched that are not on your list\"><span>Missed sequels</span><span class=\"sa-track\"></span></div>"
        }

        function panelHtml() {
            let body
            if (missedLoading && !missed) body = "<p class=\"sa-note\">Looking for the sequels you missed... this can take a moment the first time.</p>"
            else if (missedError && !missed) body = "<p class=\"sa-note\">Could not load them: " + esc(missedError) + "</p>"
            else if (missed && missed.length === 0) body = "<p class=\"sa-note\">No missed sequels: every direct sequel of what you watched is already on your list.</p>"
            else {
                body = "<div class=\"sa-grid\">" + (missed || []).map((m) => {
                    const meta = [capitalize(m.season) + (m.year ? " " + m.year : ""), FORMAT_TEXT[m.format] || m.format].filter((x) => x && String(x).trim()).join(" | ")
                    const cover = m.cover ? "<img src=\"" + esc(m.cover) + "\" alt=\"\" loading=\"lazy\">" : ""
                    return "<div class=\"sa-card\" id=\"sa-m-" + m.id + "\"><div class=\"sa-cv\">" + cover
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
                + "<div class=\"sa-head\"><h3>Missed sequels" + (missed ? " <span class=\"sa-small\">" + missed.length + "</span>" : "") + "</h3>"
                + "<div class=\"sa-refresh\" id=\"sa-refresh\">Refresh</div></div>" + body
        }

        function capitalize(s) {
            s = String(s || "").toLowerCase()
            return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""
        }

        let searchRendering = false
        let searchAgain = false
        let searchStarted = 0

        async function drawSearch(force) {
            if (page.get().pathname !== "/search") return
            if (searchRendering && Date.now() - searchStarted > 5000) searchRendering = false
            if (searchRendering) { searchAgain = true; return }
            searchRendering = true
            searchAgain = false
            searchStarted = Date.now()
            try {
                // the toggle goes right after the Adult switch
                let wrap = await ctx.dom.queryOne("[data-sa-toggle-wrap]")
                if (!wrap) {
                    const box = await ctx.dom.queryOne(OPTIONS)
                    if (!box) return
                    const sw = await ctx.dom.queryOne(OPTIONS + " [role=\"switch\"]")
                    wrap = await ctx.dom.createElement("div")
                    wrap.setAttribute("data-sa-toggle-wrap", "")
                    wrap.setCssText("display:flex;align-items:center")
                    let anchor = null
                    if (sw) anchor = await sw.getParent()
                    if (anchor) anchor.after(wrap)
                    else box.append(wrap)
                }
                wrap.setInnerHTML(toggleHtml())
                await new Promise((r) => ctx.setTimeout(r, 80))
                const tg = await ctx.dom.queryOne("#sa-toggle")
                if (tg) {
                    tg.addEventListener("click", () => {
                        missedOn = !missedOn
                        if (missedOn) loadMissed(false)
                        drawSearch(true)
                    })
                }
                const list = await ctx.dom.queryOne(LIST)
                let panel = await ctx.dom.queryOne("[data-sa-panel]")
                if (missedOn && list) {
                    if (!panel) {
                        panel = await ctx.dom.createElement("div")
                        panel.setAttribute("data-sa-panel", "")
                        list.append(panel)
                    }
                    panel.setInnerHTML(panelHtml())
                    ctx.setTimeout(async () => {
                        try {
                            const refresh = await ctx.dom.queryOne("#sa-refresh")
                            if (refresh) refresh.addEventListener("click", () => loadMissed(true))
                            const cards = missed || []
                            for (let i = 0; i < cards.length; i++) {
                                const target = cards[i].id
                                const card = await ctx.dom.queryOne("#sa-m-" + target)
                                if (card) card.addEventListener("click", () => ctx.screen.navigateTo("/entry", { id: String(target) }))
                            }
                        }
                        catch (e) {
                            console.warn("sequel-alert: could not connect the cards", e)
                        }
                    }, 80)
                }
                else if (panel) {
                    panel.remove()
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
                menuOpen = false
                lastSig = ""
                scheduleBar(300, true)
                ctx.setTimeout(() => scheduleBar(0, true), 1500)
            }
            if (e.pathname === "/search") {
                if (cameFrom !== "/search") missedOn = false
                scheduleSearch(400)
            }
        })

        ctx.dom.onReady(() => {
            observe()
            try {
                const s = ctx.screen.state().get()
                page.set({ pathname: s.pathname, id: Number(s.searchParams && s.searchParams.id) || 0 })
            }
            catch (e) {}
            scheduleBar(300, true)
            scheduleSearch(400)
        })

        ctx.dom.onMainTabReady(() => {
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
