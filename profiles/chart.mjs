const colors = ['#1d6854', '#a4482c', '#435f91'];
const ticks = new Intl.NumberFormat('en', { maximumSignificantDigits: 4 });
const numbers = new Intl.NumberFormat('en', { maximumSignificantDigits: 6 });

export const number = value => numbers.format(value);
export const esc = value => String(value).replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function tickValues(start, end, count = 4) {
  return Array.from({ length: count }, (_, i) => start + (end - start) * i / (count - 1));
}

export function chart(profile, lock, result, mode) {
  const errorView = Boolean(result && mode === 'error');
  const rows = result?.rows || lock.rows;
  const values = rows.flatMap(row => errorView ? row.errors : row.predictions);
  if (result && !errorView) values.push(...rows.map(row => row.reference));
  if (errorView) values.push(0, lock.metric.limit);
  const minValue = Math.min(...values), maxValue = Math.max(...values);
  const margin = (maxValue - minValue || Math.max(1, Math.abs(maxValue))) * 0.07;
  const lo = errorView ? 0 : minValue >= 0 ? Math.max(0, minValue - margin) : minValue - margin;
  const hi = maxValue + margin;
  const first = rows[0].x, last = rows.at(-1).x;
  const compact = matchMedia('(max-width: 580px)').matches;
  const width = compact ? 340 : 620;
  const left = compact ? 73 : 66, right = compact ? 315 : 586;
  const x = value => left + (right - left) * (value - first) / (last - first);
  const y = value => 145 - 125 * (value - lo) / (hi - lo);
  const yLabel = errorView
    ? (lock.metric.type === 'percent' ? 'Absolute relative error (%)' : 'Absolute error · ' + profile.axes.y)
    : profile.axes.y;
  const yTicks = values.every(Number.isInteger)
    ? [...new Set(tickValues(minValue, maxValue).map(Math.round))] : tickValues(lo, hi);
  const svgLines = yTicks.map(value =>
    '<line x1="' + left + '" x2="' + right + '" y1="' + y(value) + '" y2="' + y(value) + '" stroke="#d8dfd2" />' +
    '<text x="' + (left - 7) + '" y="' + (y(value) + 4) + '" text-anchor="end">' + esc(ticks.format(value)) + '</text>').join('');
  const nearestInput = target => rows.reduce((best, row) =>
    Math.abs(row.x - target) < Math.abs(best - target) ? row.x : best, first);
  const xTicks = [...new Set(tickValues(first, last, compact ? 3 : 5).map(nearestInput))];
  const xMarks = xTicks.map(value =>
    '<text x="' + x(value) + '" y="166" text-anchor="middle">' + esc(ticks.format(value)) + '</text>').join('');
  const atLimit = errorView
    ? '<line x1="' + left + '" x2="' + right + '" y1="' + y(lock.metric.limit) + '" y2="' + y(lock.metric.limit) + '" stroke="#3c403c" stroke-width="1.5" stroke-dasharray="2 4" />' : '';
  const curves = lock.candidates.map((candidate, i) => {
    const path = rows.map(row => x(row.x) + ',' + y(errorView ? row.errors[i] : row.predictions[i])).join(' ');
    const dash = ['', '8 5', '2 4'][i];
    return '<polyline fill="none" stroke="' + colors[i] + '" stroke-width="2.8" stroke-dasharray="' + dash + '" points="' + path + '"><title>' + esc(candidate.label) + '</title></polyline>';
  }).join('');
  const observations = result && !errorView ? rows.map(row =>
    '<circle cx="' + x(row.x) + '" cy="' + y(row.reference) + '" r="3.8" fill="#fffef9" stroke="#25372f" stroke-width="1.6"><title>' +
    esc(number(row.x) + ' · Reference ' + number(row.reference)) + '</title></circle>').join('') : '';
  const title = errorView ? 'How far did each prediction miss?' : result ? 'Predictions against the reference' : 'Locked predictions';
  const key = lock.candidates.map((candidate, i) => '<li><i class="' + ['', 'dashed', 'dotted'][i] + '" style="--series:' +
    colors[i] + '"></i>' + esc(candidate.label) + '</li>').join('');
  return '<figure class="science-chart"><figcaption>' + title + '</figcaption><div class="chart-unit">' + esc(yLabel) + '</div>' +
    '<svg viewBox="0 0 ' + width + ' 182" role="img" aria-label="' + esc(title + '. ' + yLabel + ' against ' + profile.axes.x) + '">' +
    '<g font-family="Consolas, monospace" font-size="' + (compact ? 14 : 12) + '" fill="#45584b">' + svgLines + xMarks + '</g>' +
    atLimit + curves + observations + '</svg><div class="chart-unit" style="text-align:center">' + esc(profile.axes.x) + '</div>' +
    '<ul class="chart-key">' + key +
    (errorView ? '<li><i class="dotted" style="--series:#3c403c"></i>Acceptance limit</li>' : result ? '<li><i class="ref-key"></i>Reference</li>' : '') + '</ul></figure>';
}
