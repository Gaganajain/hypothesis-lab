const DOI = '10.55905/cuadv15n12-137';
const ENDPOINT = 'https://api.crossref.org/works/10.55905/cuadv15n12-137';
const EXPECTED_TITLE = 'Simple pendulum: period dependent on amplitude of oscillation';
const EXPECTED_JOURNAL = 'Cuadernos de Educación y Desarrollo';
const MAX_BYTES = 64 * 1024;
const TIMEOUT_MS = 8000;

function normalize(value) {
  return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

async function readRecord(response) {
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    throw new Error('The Crossref record exceeds the size limit.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let raw = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) throw new Error('The Crossref record exceeds the size limit.');
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

// The caller chooses when to verify. Only this public DOI is sent to Crossref.
export async function verifyCitation({ signal } = {}) {
  const controller = new AbortController();
  const cancel = () => controller.abort(new DOMException('Citation check cancelled.', 'AbortError'));
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(() => controller.abort(new DOMException('Crossref timed out.', 'TimeoutError')), TIMEOUT_MS);
  try {
    const response = await fetch(ENDPOINT, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store', headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Crossref returned HTTP ${response.status}.`);
    const record = await readRecord(response);
    const article = record?.message;
    const title = article?.title?.[0];
    const journal = article?.['container-title']?.[0];
    const year = article?.published?.['date-parts']?.[0]?.[0];
    if (record?.status !== 'ok' || normalize(article?.DOI) !== DOI ||
        normalize(title) !== normalize(EXPECTED_TITLE) || normalize(journal) !== normalize(EXPECTED_JOURNAL) || year !== 2023) {
      throw new Error('Crossref metadata did not match the saved citation.');
    }
    return Object.freeze({ title, doi: DOI, year, url: `https://doi.org/${DOI}`, journal, checkedAt: new Date().toISOString() });
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
    // Stop the response stream if validation or the size guard terminated the read.
    controller.abort();
  }
}
