import { enumerateMinimumChange, largestFirstChange } from '../../profiles/quantitative.mjs';

const coinInterval = 0.5;
const denominations = p => [1, p.middle, p.largest];

function prepare(p) {
  const coins = denominations(p);
  return {
    exact: enumerateMinimumChange(p.target, coins),
    greedy: largestFirstChange(p.target, coins),
  };
}

function combination(coins) {
  if (!coins.length) return 'Empty';
  if (coins.length <= 8) return coins.join(' + ');
  const counts = new Map();
  for (const coin of coins) counts.set(coin, (counts.get(coin) ?? 0) + 1);
  return Array.from(counts, ([coin, n]) => n === 1 ? String(coin) : n + ' × ' + coin).join(' + ');
}

export default {
  name: 'Coin dispenser',
  hint: 'Tap a dispenser coin or pull it into your tray. Step to issue one largest-first coin. The third tray holds an exact minimum.',
  actionLabel: 'Run largest-first',
  evidence: 'Exact enumeration and largest-first construction',
  version: 'coin-enumeration-1',
  inputs: [
    { key: 'target', label: 'Target amount', unit: 'units', min: 1, max: 64, step: 1, value: 6 },
    { key: 'middle', label: 'Middle coin', unit: 'units', min: 2, max: 19, step: 1, value: 5 },
    { key: 'largest', label: 'Largest coin', unit: 'units', min: 3, max: 20, step: 1, value: 10 },
  ],
  defaults: { tray: [] },
  inspectionInputs: ['tray'],
  normalize(next, patch) {
    if (next.middle >= next.largest) throw new RangeError('Choose two distinct coin values with the middle coin smaller than the largest.');
    if (!Array.isArray(next.tray)) throw new RangeError('The tray must contain individual coins.');
    const values = denominations(next);
    const tray = next.tray.filter(coin => values.includes(coin));
    if ('tray' in patch && tray.length !== next.tray.length) throw new RangeError('The dispenser can only issue its three loaded coin values.');
    return { ...next, tray };
  },
  actions(p) {
    const preset = p.middle === 3 && p.largest === 4 ? [5, 10] : [3, 4];
    return [
      ...denominations(p).map(coin => ({
        label: 'Add ' + coin + '-unit coin',
        patch: () => ({ tray: [...p.tray, coin] }),
      })),
      { label: 'Undo last coin', patch: () => ({ tray: p.tray.slice(0, -1) }) },
      { label: 'Empty my tray', patch: { tray: [] } },
      { label: 'Load 1 / ' + preset.join(' / '), patch: { middle: preset[0], largest: preset[1] } },
    ];
  },
  prepare,
  duration: (p, run = prepare(p)) => run.greedy.length * coinInterval,
  step: () => coinInterval,
  sample(p, time, run = prepare(p)) {
    const issued = Math.min(run.greedy.length, Math.max(0, Math.floor(time / coinInterval + 1e-8)));
    const greedy = run.greedy.slice(0, issued);
    const total = p.tray.reduce((sum, coin) => sum + coin, 0);
    return {
      tray: p.tray, exact: run.exact, greedy,
      metrics: [
        { label: 'Exact minimum', value: run.exact.length, unit: 'coins', digits: 0 },
        { label: 'Largest-first coins issued', value: issued, unit: 'coins', digits: 0 },
        { label: 'Coins in your tray', value: p.tray.length, unit: 'coins', digits: 0 },
        { label: 'Tray value', value: total, unit: 'units', digits: 0 },
        { label: 'Remainder', value: p.target - total, unit: 'units', digits: 0 },
        { label: 'Your combination', value: combination(p.tray) },
        { label: 'Largest-first combination', value: combination(greedy) },
        { label: 'Exact combination', value: combination(run.exact) },
      ],
    };
  },
};
