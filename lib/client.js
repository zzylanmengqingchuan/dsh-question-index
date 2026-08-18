// dsh-question-index — browser half.
//
// A "question index" for the current conversation: a button in the session
// header utilities row opens a floating outline card that lists every user
// message of the current session (number, one-line preview, time). Clicking
// an entry scrolls the chat flow to that message and flashes it; while the
// card is open, scrolling the chat highlights the question in view.
//
// Contract notes (verified against dsh-runtime 0.1.0-rc.6):
// - Bundle format: window.__ModuleLoader__.load({id, factory}) — the lazy CJS
//   wrapper every web client plugin ships in.
// - Mount point: the session-scoped list slot
//   "conversation.session.header.utilities" declared by ui-conversation.
// - Data: session standard toolkit prop `useSession`; the snapshot's `chat`
//   slice carries `order` (visible node keys) and `nodes` (keyed store).
//   NOTE: the top-level snapshot `nodes` field is the legacy compatibility
//   projection — it holds unwrapped node *data* objects with no key, so it
//   cannot drive scroll-to-message. User messages are chat nodes of kind
//   "user"/"steering" with data {seq,time,content,source}.
// - Scroll target: chat rows carry data-chat-anchor-key="<node key>" inside
//   the [data-conversation-scroll] container. Older pages load through the
//   session face at ctx.sessions.binding(sessionId).session.loadOlder().
// - Styles: a <style data-plugin="dsh-question-index"> tag, so the HMR driver
//   can retract it on reload. Every theme token carries a literal fallback so
//   the card never renders transparent on an unknown palette.

window.__ModuleLoader__.load({
	id: "dsh-question-index",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		const react = require("react");
		const reactDom = require("react-dom");
		const e = react.createElement;
		const { useEffect, useMemo, useRef, useState } = react;

		const NS = "questionIndex";
		const STYLE_ID = "dsh-question-index/panel.css";
		const HL_CLASS = "dsh-qi-highlight";

		// ── locale ──────────────────────────────────────────────────────────
		const en = {
			button: "Questions",
			title: "Question index",
			expand: "Open the question index",
			collapse: "Close the question index",
			empty: "No user questions in this session yet.",
			loadOlder: "Load earlier messages",
			loading: "Loading…",
			notFound: "That message could not be located in the loaded history.",
			notChatView: "Switch to the Chat view to jump to messages.",
			steering: "steering",
			nonText: "[non-text message]",
			image: "image",
			attachment: "attachment",
			search: "Filter questions…",
			noMatch: "No questions match the filter.",
			questionsSuffix: "questions"
		};
		const zh = {
			button: "问题",
			title: "问题索引",
			expand: "展开问题索引",
			collapse: "收起问题索引",
			empty: "当前会话还没有用户提问。",
			loadOlder: "加载更早的消息",
			loading: "载入中…",
			notFound: "没有在已加载的记录里定位到这条消息。",
			notChatView: "请先切换到聊天视图，再跳转消息。",
			steering: "引导",
			nonText: "[非文本消息]",
			image: "图片",
			attachment: "附件",
			search: "搜索问题…",
			noMatch: "没有匹配的问题。",
			questionsSuffix: "个问题"
		};
		const fallbackT = (key) => zh[key] ?? key;

		// ── styles ──────────────────────────────────────────────────────────
		// Visual language follows mature chat-outline extensions (card with
		// blur + soft shadow, single-line ellipsis rows, accent active item
		// with a trailing pill) while preferring the host theme tokens.
		const STYLES = `
.dsh-qi-btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 10px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(229,231,235,.9));
  background: transparent; color: var(--dsw-alias-label-secondary, rgba(75,85,99,1));
  font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.dsh-qi-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(248,250,252,.95)); color: var(--dsw-alias-label-primary, rgba(17,24,39,1)); }
.dsh-qi-btn[data-open="true"] {
  color: var(--dsw-alias-state-business-primary, rgb(37,99,235));
  border-color: var(--dsw-alias-state-business-primary, rgb(37,99,235));
  background: var(--dsw-alias-state-business-tertiary, rgba(59,130,246,.08));
}
.dsh-qi-count {
  min-width: 18px; height: 16px; padding: 0 4px; border-radius: 999px;
  background: var(--dsw-alias-fill-l2, rgba(243,244,246,1)); color: var(--dsw-alias-label-tertiary, rgba(107,114,128,1));
  font-size: 11px; font-variant-numeric: tabular-nums;
  display: inline-flex; align-items: center; justify-content: center;
}
.dsh-qi-panel {
  position: fixed; top: 68px; right: 28px; width: 300px;
  max-height: min(66vh, 560px);
  display: flex; flex-direction: column; overflow: hidden; z-index: 90;
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.96));
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(229,231,235,.9));
  border-radius: 16px;
  box-shadow: 0 18px 44px rgba(15,23,42,.12);
  color: var(--dsw-alias-label-primary, rgba(17,24,39,1));
  font-family: inherit;
  animation: dshQiIn 180ms ease-out;
}
@keyframes dshQiIn {
  from { opacity: 0; transform: translateX(14px); }
  to { opacity: 1; transform: none; }
}
.dsh-qi-head {
  display: flex; align-items: center; gap: 8px;
  padding: 11px 12px 10px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(243,244,246,1));
}
.dsh-qi-title { font-size: 13px; font-weight: 600; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-qi-headcount {
  flex: none; padding: 2px 8px; border-radius: 999px;
  background: var(--dsw-alias-fill-l2, rgba(243,244,246,1));
  color: var(--dsw-alias-label-tertiary, rgba(107,114,128,1));
  font-size: 11px; font-variant-numeric: tabular-nums;
}
.dsh-qi-x {
  flex: none; border: none; background: transparent; cursor: pointer; border-radius: 6px;
  color: var(--dsw-alias-label-tertiary, rgba(107,114,128,1)); font-size: 13px; width: 22px; height: 22px;
  display: inline-flex; align-items: center; justify-content: center;
  transition: background-color 120ms ease, color 120ms ease;
}
.dsh-qi-x:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(248,250,252,.95)); color: var(--dsw-alias-label-primary, rgba(17,24,39,1)); }
.dsh-qi-notice {
  margin: 8px 10px 0; padding: 6px 10px; border-radius: 8px;
  background: var(--dsw-alias-state-warn-tertiary, rgba(245,158,11,.1));
  color: var(--dsw-alias-state-warn-label, rgb(180,83,9));
  font-size: 12px; line-height: 1.4;
}
.dsh-qi-searchwrap { flex: none; padding: 8px 10px 2px; }
.dsh-qi-search {
  width: 100%; box-sizing: border-box; height: 28px; padding: 0 10px;
  border: 1px solid transparent; border-radius: 8px; outline: none;
  background: var(--dsw-alias-fill-l2, rgba(243,244,246,1));
  color: var(--dsw-alias-label-primary, rgba(17,24,39,1));
  font: inherit; font-size: 12px;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.dsh-qi-search::placeholder { color: var(--dsw-alias-label-caption, rgba(156,163,175,1)); }
.dsh-qi-search:focus {
  border-color: var(--dsw-alias-state-business-primary, rgb(37,99,235));
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,1));
}
.dsh-qi-tag {
  flex: none; align-self: center; padding: 1px 5px; border-radius: 4px;
  font-size: 10px; line-height: 1.5;
  background: var(--dsw-alias-state-warn-tertiary, rgba(245,158,11,.12));
  color: var(--dsw-alias-state-warn-label, rgb(180,83,9));
}
.dsh-qi-list { flex: 1; overflow-y: auto; padding: 6px; scrollbar-width: thin; }
.dsh-qi-list::-webkit-scrollbar { width: 5px; }
.dsh-qi-list::-webkit-scrollbar-thumb { border-radius: 999px; background: var(--dsw-alias-border-l2, rgba(203,213,225,.95)); }
.dsh-qi-older {
  display: block; width: 100%; margin: 0 0 4px; padding: 6px 0;
  border: none; border-radius: 10px; background: transparent; cursor: pointer;
  color: var(--dsw-alias-state-business-primary, rgb(37,99,235)); font-size: 12px;
  transition: background-color 120ms ease;
}
.dsh-qi-older:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(248,250,252,.95)); }
.dsh-qi-older:disabled { color: var(--dsw-alias-label-dimmed, rgba(156,163,175,1)); cursor: default; background: transparent; }
.dsh-qi-empty { padding: 26px 14px; text-align: center; color: var(--dsw-alias-label-tertiary, rgba(107,114,128,1)); font-size: 12px; }
.dsh-qi-item {
  position: relative;
  display: flex; align-items: baseline; gap: 6px;
  width: 100%; margin: 0; padding: 8px 10px 8px 6px;
  border: none; border-radius: 10px; background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(75,85,99,1));
  font: inherit; text-align: left; cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.dsh-qi-item:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(248,250,252,.95)); }
.dsh-qi-item.is-active {
  background: var(--dsw-alias-state-business-tertiary, rgba(59,130,246,.09));
  color: var(--dsw-alias-state-business-primary, rgb(37,99,235));
}
.dsh-qi-item.is-active::after {
  content: ""; position: absolute; top: 50%; right: 8px;
  width: 14px; height: 4px; border-radius: 999px;
  background: currentColor; transform: translateY(-50%);
}
.dsh-qi-qidx {
  flex: none; min-width: 14px; text-align: right;
  font-size: 11px; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary, rgba(107,114,128,1));
}
.dsh-qi-item.is-active .dsh-qi-qidx { color: inherit; }
.dsh-qi-qtext {
  flex: 1; min-width: 0;
  font-size: 13px; line-height: 1.5;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.dsh-qi-item.is-active .dsh-qi-qtext { font-weight: 500; }
.dsh-qi-time {
  flex: none; font-size: 11px; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-caption, rgba(156,163,175,1));
}
.dsh-qi-item.is-active .dsh-qi-time { padding-right: 18px; color: inherit; opacity: .75; }
.${HL_CLASS} { animation: dshQiFlash 2s ease-out; border-radius: 8px; }
@keyframes dshQiFlash {
  0% { box-shadow: 0 0 0 2px var(--dsw-alias-state-business-primary, rgb(37,99,235)); background-color: var(--dsw-alias-state-business-tertiary, rgba(59,130,246,.12)); }
  100% { box-shadow: 0 0 0 0 transparent; background-color: transparent; }
}
`;

		function injectStyles() {
			if (typeof document === "undefined") return;
			if (document.querySelector("style[data-plugin-css=" + JSON.stringify(STYLE_ID) + "]") !== null) return;
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-question-index";
			tag.dataset.pluginCss = STYLE_ID;
			tag.textContent = STYLES;
			document.head.appendChild(tag);
		}

		function removeStyles() {
			if (typeof document === "undefined") return;
			document.querySelector("style[data-plugin-css=" + JSON.stringify(STYLE_ID) + "]")?.remove();
		}

		// ── data derivation ─────────────────────────────────────────────────
		/**
		 * The uploader stores attachments as text "📎 name(size) → path" plus a
		 * storage-notice line, and the host GUI turns that exact pattern into a
		 * big file card wherever it appears in the DOM — including our rows.
		 * Rewrite it into a compact "[图片 · name]" label so rows stay one line.
		 */
		function stripAttachmentRefs(text, t) {
			let s = text.replace(/📎\s*([^\s(（]+)\s*[（(]([^)）]*)[)）]\s*(?:→|->)\s*\S+/g, (_m, name) => {
				const isImage = /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif|avif)$/i.test(name);
				return "[" + t(isImage ? "image" : "attachment") + " · " + name + "]";
			});
			s = s.replace(/[（(]附件已存入工作区[^)）]*[)）]/g, "");
			return s;
		}

		function flattenContent(content, t) {
			if (content == null) return "";
			if (typeof content === "string") return stripAttachmentRefs(content, t).trim();
			if (!Array.isArray(content)) return "";
			const parts = [];
			for (const block of content) {
				if (block == null) continue;
				if (typeof block === "string") { parts.push(stripAttachmentRefs(block, t)); continue; }
				if (block.type === "text" && typeof block.text === "string") { parts.push(stripAttachmentRefs(block.text, t)); continue; }
				if (typeof block.text === "string") { parts.push(stripAttachmentRefs(block.text, t)); continue; }
				// Attachment blocks (verified schema: {type:"image", attachment:{name,…}}).
				const name = typeof block.attachment?.name === "string" ? block.attachment.name : null;
				if (block.type === "image") { parts.push("[" + t("image") + (name !== null ? " · " + name : "") + "]"); continue; }
				if (name !== null) { parts.push("[" + t("attachment") + " · " + name + "]"); continue; }
				parts.push(t("nonText"));
			}
			return parts.join(" ").replace(/\s+/g, " ").trim();
		}

		/** Collect the session's user/steering messages in flow order. */
		function deriveQuestions(nodes, t) {
			const out = [];
			for (let i = 0; i < nodes.length; i += 1) {
				const node = nodes[i];
				if (node === void 0 || node === null) continue;
				if (node.kind !== "user" && node.kind !== "steering") continue;
				const data = node.data ?? {};
				out.push({
					key: node.key,
					no: out.length + 1,
					seq: typeof data.seq === "number" ? data.seq : node.anchorSeq,
					time: data.time,
					steering: node.kind === "steering",
					text: flattenContent(data.content, t) || t("nonText")
				});
			}
			return out;
		}

		function formatTime(time) {
			if (time === void 0 || time === null) return "";
			const d = time instanceof Date ? time : new Date(time);
			if (Number.isNaN(d.getTime())) return "";
			const hh = String(d.getHours()).padStart(2, "0");
			const mm = String(d.getMinutes()).padStart(2, "0");
			const now = new Date();
			if (d.toDateString() === now.toDateString()) return hh + ":" + mm;
			return (d.getMonth() + 1) + "/" + d.getDate() + " " + hh + ":" + mm;
		}

		function chatScroller() {
			return document.querySelector("[data-conversation-scroll]");
		}

		// Same approach as the host's own anchorElement(): compare dataset
		// values instead of interpolating the key into a selector.
		function findRow(scroller, key) {
			if (scroller === null) return null;
			for (const row of scroller.querySelectorAll("[data-chat-anchor-key]")) {
				if (row.dataset.chatAnchorKey === key) return row;
			}
			return null;
		}

		function sleep(ms) {
			return new Promise((resolve) => setTimeout(resolve, ms));
		}

		// ── component ───────────────────────────────────────────────────────
		function QuestionIndexEntry(props) {
			const t = typeof props.t === "function" ? props.t : fallbackT;
			const sessionId = props.sessionId;
			const sessions = props.sessions;
			// Read the real chat nodes: ordered keys + keyed store. The legacy
			// top-level `nodes` array carries unwrapped data objects (no key),
			// so it cannot be used for scroll-to-message.
			const chatOrder = props.useSession((s) => (s.chat ? s.chat.order : void 0)) ?? [];
			const chatStore = props.useSession((s) => (s.chat ? s.chat.nodes : void 0));
			const nodes = useMemo(() => {
				if (chatStore == null || typeof chatStore.get !== "function") return [];
				const out = [];
				for (const key of chatOrder) {
					const node = chatStore.get(key);
					if (node !== void 0 && node !== null) out.push(node);
				}
				return out;
			}, [chatOrder, chatStore]);
			const hasMore = props.useSession((s) => s.hasMore) ?? false;
			const loadingOlder = props.useSession((s) => s.loadingOlder) ?? false;

			const [open, setOpen] = useState(false);
			const [notice, setNotice] = useState(null);
			const [activeKey, setActiveKey] = useState(null);
			const [query, setQuery] = useState("");
			const [pos, setPos] = useState(null);
			const btnRef = useRef(null);
			const listRef = useRef(null);
			const stickBottomRef = useRef(true);
			const jumpTokenRef = useRef(0);
			const jumpingRef = useRef(false);

			const questions = useMemo(() => deriveQuestions(nodes, t), [nodes, t]);
			const needle = query.trim().toLowerCase();
			const visible = useMemo(
				() => (needle === "" ? questions : questions.filter((q) => q.text.toLowerCase().includes(needle))),
				[questions, needle]
			);

			// Anchor the card right under the trigger button (right edges
			// aligned), the way dropdown cards in mature outline extensions sit.
			useEffect(() => {
				if (!open) return void 0;
				const place = () => {
					const btn = btnRef.current;
					if (btn === null) return;
					const rect = btn.getBoundingClientRect();
					setPos({
						top: Math.round(rect.bottom + 10),
						right: Math.max(16, Math.round(window.innerWidth - rect.right))
					});
				};
				place();
				window.addEventListener("resize", place);
				return () => window.removeEventListener("resize", place);
			}, [open]);

			// Live follow: when a new question arrives while the list is parked
			// at the bottom (and no filter is active), keep it pinned there.
			useEffect(() => {
				if (!open || needle !== "" || !stickBottomRef.current || listRef.current === null) return;
				listRef.current.scrollTop = listRef.current.scrollHeight;
			}, [questions.length, open, needle]);

			// Esc closes the panel while it is open.
			useEffect(() => {
				if (!open) return void 0;
				const onKey = (event) => {
					if (event.key === "Escape") setOpen(false);
				};
				document.addEventListener("keydown", onKey);
				return () => document.removeEventListener("keydown", onKey);
			}, [open]);

			// Scroll sync: while the card is open, highlight the question whose
			// row sits at (or above) the chat viewport top — the same "active
			// outline item" behaviour mature outline extensions ship.
			useEffect(() => {
				if (!open) return void 0;
				const scroller = chatScroller();
				if (scroller === null) return void 0;
				let raf = 0;
				const update = () => {
					raf = 0;
					if (jumpingRef.current) return;
					// One DOM pass per frame instead of a querySelector per question.
					const tops = new Map();
					for (const row of scroller.querySelectorAll("[data-chat-anchor-key]")) {
						tops.set(row.getAttribute("data-chat-anchor-key"), row.getBoundingClientRect().top);
					}
					const mark = scroller.getBoundingClientRect().top + 72;
					let current = null;
					for (const q of questions) {
						const top = tops.get(q.key);
						if (top === void 0) continue;
						if (top <= mark) current = q.key;
						else break;
					}
					setActiveKey((prev) => (prev === current ? prev : current));
				};
				const onScroll = () => {
					if (raf === 0) raf = requestAnimationFrame(update);
				};
				scroller.addEventListener("scroll", onScroll, { passive: true });
				update();
				return () => {
					scroller.removeEventListener("scroll", onScroll);
					if (raf !== 0) cancelAnimationFrame(raf);
				};
			}, [open, questions]);

			// Keep the active row visible inside the card list.
			useEffect(() => {
				if (!open || activeKey === null || listRef.current === null) return;
				for (const item of listRef.current.querySelectorAll("[data-qi-key]")) {
					if (item.dataset.qiKey === activeKey) {
						item.scrollIntoView({ block: "nearest" });
						break;
					}
				}
			}, [activeKey, open]);

			const sessionFace = () => {
				try {
					return sessions?.binding(sessionId)?.session ?? null;
				} catch {
					return null;
				}
			};

			const loadOlder = async () => {
				const face = sessionFace();
				if (face === null || typeof face.loadOlder !== "function") return;
				try { await face.loadOlder(); } catch { /* surfaced via openError */ }
			};

			const jumpTo = async (q) => {
				const token = jumpTokenRef.current + 1;
				jumpTokenRef.current = token;
				setNotice(null);
				setActiveKey(q.key);
				jumpingRef.current = true;
				try {
					const scroller = chatScroller();
					let el = findRow(scroller, q.key);
					let attempts = 0;
					while (el === null && attempts < 40) {
						attempts += 1;
						const face = sessionFace();
						const snap = face !== null && typeof face.getSnapshot === "function" ? face.getSnapshot() : null;
						if (snap === null || snap.hasMore !== true) break;
						if (snap.loadingOlder !== true) await loadOlder();
						await sleep(350);
						if (jumpTokenRef.current !== token) return;
						el = findRow(scroller, q.key);
					}
					if (jumpTokenRef.current !== token) return;
					if (el === null) {
						const anyRows = document.querySelector("[data-conversation-scroll] [data-chat-anchor-key]") !== null;
						setNotice(anyRows || nodes.length === 0 ? t("notFound") : t("notChatView"));
						return;
					}
					// The chat flow renders lazily: rows above the target mount and
					// grow while we travel, so a single smooth scrollIntoView locks
					// onto stale coordinates and lands messages short of the target.
					// Instead: position, wait a beat for reflow, re-measure, correct —
					// until the target row sits stably near the top of the viewport.
					for (let pass = 0; pass < 14; pass += 1) {
						const fresh = findRow(scroller, q.key);
						if (fresh !== null) el = fresh;
						const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 64;
						if (Math.abs(delta) <= 2) break;
						const before = scroller.scrollTop;
						scroller.scrollTop = before + delta;
						// Hit the top/bottom edge of the list: nothing left to correct.
						if (Math.abs(scroller.scrollTop - before) < 1) break;
						await sleep(80);
						if (jumpTokenRef.current !== token) return;
					}
					setActiveKey(q.key);
					el.classList.remove(HL_CLASS);
					// Restart the flash animation even for repeat jumps.
					void el.offsetWidth;
					el.classList.add(HL_CLASS);
					window.setTimeout(() => el.classList.remove(HL_CLASS), 2100);
				} finally {
					if (jumpTokenRef.current === token) jumpingRef.current = false;
				}
			};

			const onListScroll = () => {
				const list = listRef.current;
				if (list === null) return;
				stickBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
			};

			const button = e(
				"button",
				{
					type: "button",
					ref: btnRef,
					className: "dsh-qi-btn",
					"data-open": open ? "true" : "false",
					title: open ? t("collapse") : t("expand"),
					onClick: () => { setNotice(null); setQuery(""); setOpen(!open); }
				},
				t("button"),
				e("span", { className: "dsh-qi-count" }, String(questions.length))
			);

			if (!open) return button;

			const panel = e(
				"div",
				{
					className: "dsh-qi-panel",
					role: "complementary",
					"aria-label": t("title"),
					style: pos !== null ? { top: pos.top + "px", right: pos.right + "px" } : void 0
				},
				e(
					"div",
					{ className: "dsh-qi-head" },
					e("div", { className: "dsh-qi-title" }, t("title")),
					e("div", { className: "dsh-qi-headcount" }, String(questions.length) + " " + t("questionsSuffix")),
					e("button", { type: "button", className: "dsh-qi-x", title: t("collapse"), onClick: () => setOpen(false) }, "✕")
				),
				questions.length > 0
					? e(
						"div",
						{ className: "dsh-qi-searchwrap" },
						e("input", {
							type: "search",
							className: "dsh-qi-search",
							value: query,
							placeholder: t("search"),
							"aria-label": t("search"),
							onChange: (event) => setQuery(event.target.value),
							onKeyDown: (event) => {
								if (event.key === "Enter" && visible.length > 0) void jumpTo(visible[0]);
							}
						})
					)
					: null,
				notice !== null ? e("div", { className: "dsh-qi-notice" }, notice) : null,
				e(
					"div",
					{ className: "dsh-qi-list", ref: listRef, onScroll: onListScroll },
					hasMore && needle === ""
						? e(
							"button",
							{ type: "button", className: "dsh-qi-older", disabled: loadingOlder, onClick: () => { void loadOlder(); } },
							loadingOlder ? t("loading") : t("loadOlder")
						)
						: null,
					visible.length === 0
						? e("div", { className: "dsh-qi-empty" }, questions.length === 0 ? t("empty") : t("noMatch"))
						: visible.map((q) =>
							e(
								"button",
								{
									type: "button",
									className: "dsh-qi-item" + (q.key === activeKey ? " is-active" : ""),
									key: q.key,
									"data-qi-key": q.key,
									title: q.text,
									onClick: () => { void jumpTo(q); }
								},
								e("span", { className: "dsh-qi-qidx" }, String(q.no)),
								q.steering ? e("span", { className: "dsh-qi-tag" }, t("steering")) : null,
								e("span", { className: "dsh-qi-qtext" }, q.text),
								e("span", { className: "dsh-qi-time" }, formatTime(q.time))
							)
						)
				)
			);

			return e(react.Fragment, null, button, reactDom.createPortal(panel, document.body));
		}

		// ── client entry ────────────────────────────────────────────────────
		const inject = ["slots", "locale", "sessions"];
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), "ui-question-index: dictionaries");
			injectStyles();
			ctx.effect(() => () => removeStyles(), "ui-question-index: styles");

			const sessions = ctx.sessions;
			let dispose = null;
			const doRegister = () =>
				ctx.slots.register(
					{
						name: "conversation.session.header.utilities",
						id: "question-index",
						order: 30,
						locale: NS,
						inject: () => ({})
					},
					(props) => e(QuestionIndexEntry, Object.assign({}, props, { sessions }))
				);

			// The utilities slot is declared by ui-conversation; depending on
			// fiber order it may not exist yet when this plugin mounts, in which
			// case slots.inject waits for the declaration.
			try {
				dispose = doRegister();
			} catch (error) {
				dispose = ctx.slots.inject("conversation.session.header.utilities", () => doRegister());
				console.warn("[ui-question-index] slot not declared yet, waiting via slots.inject:", error);
			}

			ctx.effect(() => () => {
				if (typeof dispose === "function") dispose();
			}, "ui-question-index: entry lifecycle");
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
