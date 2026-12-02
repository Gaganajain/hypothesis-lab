const denominations = { base: [1, 5, 10], stress: [1, 3, 4] };

export function largestFirstChange(amount, coins) {
  let remaining = amount;
  const change = [];
  for (let index = coins.length - 1; index >= 0; index--) {
    const count = Math.floor(remaining / coins[index]);
    for (let issued = 0; issued < count; issued++) change.push(coins[index]);
    remaining %= coins[index];
  }
  return change;
}

function minimumByRecurrence(amount, coins) {
  const best = Array(amount + 1).fill(Infinity);
  best[0] = 0;
  for (let value = 1; value <= amount; value++) {
    for (const coin of coins) {
      if (coin <= value) best[value] = Math.min(best[value], 1 + best[value - coin]);
    }
  }
  return best[amount];
}

export function enumerateMinimumChange(amount, [, middle, largest]) {
  let minimum = amount;
  let bestBig = 0;
  let bestMid = 0;
  for (let big = 0; big * largest <= amount; big++) {
    const remainder = amount - big * largest;
    for (let mid = 0; mid * middle <= remainder; mid++) {
      const ones = remainder - mid * middle;
      const count = big + mid + ones;
      if (count < minimum) {
        minimum = count;
        bestBig = big;
        bestMid = mid;
      }
    }
  }
  return [
    ...Array(bestBig).fill(largest),
    ...Array(bestMid).fill(middle),
    ...Array(minimum - bestBig - bestMid).fill(1),
  ];
}

const mathematician = {
  id: 'mathematician',
  role: 'Mathematician',
  field: 'Discrete mathematics',
  title: 'When does greedy change cost an extra coin?',
  context: 'A token dispenser can issue unlimited tokens of three values. Its designer wants a rule that always uses the fewest tokens.',
  question: 'Which rule predicts the minimum number of coins for every tested amount?',
  note: 'Hold the target amounts fixed and change the denominations. The reference enumerates every way to make each total. A single miss refutes an exact-minimum claim.',
  evidenceKind: 'Exact enumeration of illustrative coin systems',
  sources: [{
    title: 'Kozen & Zaks · Optimal Bounds for the Change-Making Problem',
    url: 'https://www.cs.cornell.edu/~kozen/Papers/change.pdf',
    detail: 'Defines the unbounded change-making problem and examines when largest-first change admits a counterexample.',
  }],
  axes: { x: 'Target amount (token units)', y: 'Minimum count (coins)' },
  metric: { type: 'absolute', limit: 0 },
  candidates: [
    { label: 'Largest coin first', claim: 'Repeatedly taking the largest affordable coin gives the exact minimum.' },
    { label: 'Best last coin', claim: 'Try every affordable final coin and add one to the best count for the remainder. The smallest result gives the exact minimum.' },
  ],
  scenarios: {
    base: { label: '1, 5 and 10', detail: 'Make each amount using tokens worth 1, 5 or 10 units.' },
    stress: { label: '1, 3 and 4', detail: 'Use the same amounts with tokens worth 1, 3 or 4 units.' },
  },
  points: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  predict(amount, scenario) {
    const coins = denominations[scenario];
    return [largestFirstChange(amount, coins).length, minimumByRecurrence(amount, coins)];
  },
  reference: (amount, scenario) => enumerateMinimumChange(amount, denominations[scenario]).length,
  next: 'At the smallest miss, lay out the greedy coins beside the minimum combination. Use that amount as a regression case for the dispenser.',
};

const eventProbability = { base: 0.01, stress: 0.2 };

export function zeroEventProbability(trials, probability) {
  return (1 - probability) ** trials;
}

const statistician = {
  id: 'statistician',
  role: 'Statistician',
  field: 'Probability models',
  title: 'How rare must a rare event be?',
  context: 'A survey team plans batches of independent observations and needs the chance that a batch will contain zero flagged events.',
  question: 'Which approximation keeps the probability of zero events within one percentage point of the exact value?',
  note: 'Assume a fixed event probability p and independent trials. The Poisson approximation uses the expected count np. A second approximation includes the quadratic term in the expansion of log(1 − p).',
  evidenceKind: 'Exact binomial probabilities for illustrative trial designs',
  sources: [
    { title: 'NIST/SEMATECH · Binomial distribution', url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda366i.htm', detail: 'The binomial formula gives P(X = 0) = (1 − p)ⁿ for n independent trials with a fixed event probability.' },
    { title: 'NIST/SEMATECH · Poisson distribution', url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda366j.htm', detail: 'The Poisson mass at zero is exp(−λ). Matching the expected count sets λ = np.' },
  ],
  axes: { x: 'Batch size (trials)', y: 'Probability of zero events (0–1)' },
  metric: { type: 'absolute', limit: 0.01 },
  candidates: [
    { label: 'Poisson approximation', claim: 'exp(−np) predicts the chance of zero events within 0.01.' },
    { label: 'Quadratic log correction', claim: 'exp[−n(p + p²/2)] predicts the chance of zero events within 0.01.' },
  ],
  scenarios: {
    base: { label: '1% event probability', detail: 'Each independent trial has a 0.01 chance of flagging an event.' },
    stress: { label: '20% event probability', detail: 'Increase the event probability to 0.20 and keep the same batch sizes.' },
  },
  points: () => [2, 4, 6, 8, 10, 12, 16, 20],
  predict(trials, scenario) {
    const p = eventProbability[scenario];
    return [Math.exp(-trials * p), Math.exp(-trials * (p + p * p / 2))];
  },
  reference: (trials, scenario) => zeroEventProbability(trials, eventProbability[scenario]),
  next: 'Use the exact binomial probability to size the next survey batch. Check the independence assumption against how observations are collected.',
};

export function binarySearchTrace(size, target) {
  // Each sorted key is its own index. Bounds are inclusive, as in the case.
  const trace = [];
  let low = 0;
  let high = size - 1;
  while (low <= high) {
    const middle = low + Math.floor((high - low) / 2);
    trace.push({ low, high, middle });
    if (target === middle) break;
    if (target < middle) high = middle - 1;
    else low = middle + 1;
  }
  return trace;
}

export function worstSearchProbes(size) {
  let worst = 0;
  for (let target = 0; target < size; target++) {
    worst = Math.max(worst, binarySearchTrace(size, target).length);
  }
  return worst;
}

const computerScientist = {
  id: 'computer-scientist',
  role: 'Computer scientist',
  field: 'Algorithm analysis',
  title: 'Where does binary search need one more probe?',
  context: 'A search implementation promises an exact upper limit on midpoint probes per successful lookup. A logarithmic growth rate alone cannot set that limit.',
  question: 'Which formula gives the exact worst successful lookup count for each array size?',
  note: 'Use distinct sorted integer keys and choose the lower midpoint. One probe inspects one midpoint key. Search for every stored key and record the largest probe count.',
  evidenceKind: 'Instrumented binary searches over generated sorted arrays',
  sources: [{
    title: 'Sedgewick & Wayne · BinarySearch.java',
    url: 'https://raw.githubusercontent.com/kevin-wayne/algs4/master/src/main/java/edu/princeton/cs/algs4/BinarySearch.java',
    detail: 'The authors’ implementation uses an inclusive search interval and integer midpoint. The demo counts one probe per inspected midpoint.',
  }],
  axes: { x: 'Sorted array size (keys)', y: 'Worst successful search (probes)' },
  metric: { type: 'absolute', limit: 0 },
  candidates: [
    { label: 'Round the logarithm up', claim: 'The most expensive successful lookup inspects exactly ceil(log₂ n) midpoint keys.' },
    { label: 'Count the root probe', claim: 'The most expensive successful lookup inspects exactly 1 + floor(log₂ n) midpoint keys.' },
  ],
  scenarios: {
    base: { label: 'Between powers of two', detail: 'Search arrays of 3, 5, 7, 9, 15, 17, 31 and 33 keys.' },
    stress: { label: 'At powers of two', detail: 'Search arrays of 4, 8, 16, 32, 64 and 128 keys.' },
  },
  points: scenario => scenario === 'stress' ? [4, 8, 16, 32, 64, 128] : [3, 5, 7, 9, 15, 17, 31, 33],
  predict(size) {
    const logSize = Math.log2(size);
    return [Math.ceil(logSize), 1 + Math.floor(logSize)];
  },
  reference: worstSearchProbes,
  next: 'Trace the search for the largest key in an eight-key array and record every midpoint. Use that trace to set the lookup probe budget.',
};

export const quantitativeProfiles = [mathematician, statistician, computerScientist];
