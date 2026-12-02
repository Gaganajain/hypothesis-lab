const topics = new Map([
  ["mathematician", { query: "canonical coin systems change-making problem greedy algorithm", titleTerms: /\bcoins?\b|change[- ]making/i }],
  ["experimental-physicist", { query: "large amplitude simple pendulum period approximation", titleTerms: /pendul|péndul/i }],
  ["astronomer", { query: "third law of Kepler", titleTerms: /kepler|orbital period|semimajor axis/i }],
  ["mechanical-engineer", { query: "viscous damping logarithmic decrement free vibration", titleTerms: /damping|logarithmic decrement|free vibration/i }],
  ["electrical-engineer", { query: "RC circuit charging time constant transient numerical integration", titleTerms: /\bR-?C\b|capacitor|capacitance/i }],
  ["signal-processing-engineer", { query: "Nyquist sampling frequency aliasing", titleTerms: /aliasing|sampling|nyquist/i }],
  ["statistician", { query: "Poisson approximation binomial distribution rare events", titleTerms: /poisson|binomial/i }],
  ["computer-scientist", { query: "binary search worst case number of comparisons sorted array", titleTerms: /binary search|sorted (?:array|list)/i }],
  ["climate-scientist", { query: "planetary albedo effective temperature radiative equilibrium energy balance", titleTerms: /albedo|radiative|energy balance|effective temperature/i }],
  ["materials-scientist", { query: "Bragg law X ray diffraction crystal lattice spacing", titleTerms: /diffraction|bragg|crystal lattice/i }],
]);

function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  const entities = { amp: "&", apos: "'", quot: '"', lt: "<", gt: ">", nbsp: " " };
  return value
    .replace(/&(amp|apos|quot|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, (_, entity) => {
      const key = entity.toLowerCase();
      if (Object.hasOwn(entities, key)) return entities[key];
      const code = key.startsWith("#x") ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : " ";
    })
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function paperFrom(record) {
  const doi = typeof record?.DOI === "string" ? record.DOI.trim().toLowerCase() : "";
  if (doi.length > 255 || !/^10\.\d{4,9}\/[-a-z\d._;()/:+]+$/.test(doi)) return null;
  const segments = doi.split("/");
  if (segments.some(segment => !segment || segment === "." || segment === "..")) return null;
  const title = Array.isArray(record.title) ? cleanText(record.title[0], 350) : "";
  const journal = Array.isArray(record["container-title"]) ? cleanText(record["container-title"][0], 180) : "";
  const year = record.published?.["date-parts"]?.[0]?.[0];
  if (!title || !journal || !Number.isInteger(year) || year < 1400 || year > new Date().getUTCFullYear() + 1) return null;
  if (/^\[?(?:untitled|no title(?: available)?)\]?$/i.test(title) || /^(?:retraction|retracted|withdrawal|withdrawn)\b/i.test(title)) return null;
  return { title, url: "https://doi.org/" + segments.map(encodeURIComponent).join("/"), year, journal };
}

// Only a fixed public topic can leave the tab. Result links are rebuilt on doi.org.
export async function findLiterature(profileId, { signal } = {}) {
  const topic = topics.get(profileId);
  if (!topic) throw new Error("Choose a supported researcher profile to search for papers.");
  const endpoint = new URL("https://api.crossref.org/works");
  endpoint.search = new URLSearchParams({
    "query.bibliographic": topic.query,
    select: "DOI,title,container-title,published",
    rows: "8",
    filter: "type:journal-article",
  }).toString();
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  if (signal?.aborted) cancel();
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(() => controller.abort(new DOMException("Crossref took too long to respond. Try the search again.", "TimeoutError")), 15000);
  try {
    controller.signal.throwIfAborted();
    const response = await fetch(endpoint, {
      signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer",
      redirect: "error", headers: { Accept: "application/json" },
    });
    if (response.status === 429) throw new Error("Crossref is limiting searches. Wait a moment and try again.");
    if (!response.ok) throw new Error(`Crossref returned HTTP ${response.status}. Try the search again.`);
    const record = await response.json();
    if (record?.status !== "ok" || !Array.isArray(record.message?.items)) {
      throw new Error("Crossref returned an unreadable paper list.");
    }
    const seenUrls = new Set();
    const seenTitles = new Set();
    const papers = [];
    for (const item of record.message.items.slice(0, 8)) {
      const paper = paperFrom(item);
      if (!paper || !topic.titleTerms.test(paper.title) || seenUrls.has(paper.url) || seenTitles.has(paper.title.toLowerCase())) continue;
      seenUrls.add(paper.url);
      seenTitles.add(paper.title.toLowerCase());
      papers.push(paper);
      if (papers.length === 4) break;
    }
    return papers;
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    if (error instanceof TypeError) throw new Error("Crossref could not be reached. Check the connection and retry.", { cause: error });
    if (error instanceof SyntaxError) throw new Error("Crossref returned an unreadable paper list.", { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
