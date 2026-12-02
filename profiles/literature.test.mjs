import assert from "node:assert/strict";
import test from "node:test";
import { profiles } from "./catalog.mjs";
import { findLiterature } from "./literature.mjs";

function article(doi, title, year = 2017) {
  return { DOI: doi, title: [title], "container-title": ["Journal of <i>Research</i>"], published: { "date-parts": [[year, 1, 1]] } };
}

function responseFor(items) {
  return Response.json({ status: "ok", message: { items } });
}

test("each catalog profile sends one distinct fixed public topic, independently of private text", async t => {
  const queries = new Set();
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin + url.pathname, "https://api.crossref.org/works");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.ok(!url.href.includes("secret"));
    assert.equal(options.body, undefined);
    queries.add(url.searchParams.get("query.bibliographic"));
    return responseFor([]);
  });
  for (const profile of profiles) {
    assert.deepEqual(await findLiterature(profile.id, { note: "secret", name: "secret" }), []);
  }
  await assert.rejects(findLiterature("secret"), /supported researcher/);
  assert.equal(request.mock.callCount(), profiles.length);
  assert.equal(queries.size, profiles.length);
});

test("results contain plain bibliographic fields and canonical DOI links and exclude duplicates", async t => {
  const valid = article("10.1234/ABC:1", " A  <i>coin model</i> &amp; an &#945; parameter ");
  valid.URL = "https://elsewhere.example/redirect";
  const duplicateTitle = article("10.1234/different", "A coin model & an α parameter");
  const invalidYear = article("10.1234/future", "Implausible date", 9999);
  const items = [
    valid, duplicateTitle, article("10.1234/abc:1", "Alternate title"),
    article("10.1234/../escape", "Bad path"), article("10.1234/hidden", "<script>bad()</script>"),
    invalidYear, article("10.1234/a", "[Untitled]"), article("10.1234/a", "Retraction: A model"),
  ];
  t.mock.method(globalThis, "fetch", async () => responseFor(items));
  assert.deepEqual(await findLiterature("mathematician"), [{
    title: "A coin model & an α parameter", url: "https://doi.org/10.1234/abc%3A1", year: 2017, journal: "Journal of Research",
  }]);
});

test("at most four relevant citations are returned in Crossref order", async t => {
  const items = Array.from({ length: 8 }, (_, n) => article("10.1234/" + n, "RC study " + n));
  items[0].title = ["Unrelated health care law"];
  t.mock.method(globalThis, "fetch", async () => responseFor(items));
  const papers = await findLiterature("electrical-engineer");
  assert.deepEqual(papers.map(paper => paper.title), ["RC study 1", "RC study 2", "RC study 3", "RC study 4"]);
});

test("rate limiting, HTTP failure, bad payloads and network failure give actionable errors", async t => {
  const replies = [
    new Response(null, { status: 429 }), new Response(null, { status: 503 }),
    Response.json({ status: "ok" }), new Response("error page"),
  ];
  t.mock.method(globalThis, "fetch", async () => {
    if (replies.length) return replies.shift();
    throw new TypeError("Failed to fetch");
  });
  for (const expected of [/limiting searches/, /HTTP 503/, /unreadable/, /unreadable/, /could not be reached/]) {
    await assert.rejects(findLiterature("statistician"), expected);
  }
});

test("cancellation before and during lookup propagates without adding a network retry", async t => {
  const controller = new AbortController();
  const request = t.mock.method(globalThis, "fetch", async (_, { signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })));
  await assert.rejects(findLiterature("astronomer", { signal: AbortSignal.abort() }), { name: "AbortError" });
  assert.equal(request.mock.callCount(), 0);
  const pending = findLiterature("astronomer", { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(request.mock.callCount(), 1);
});
