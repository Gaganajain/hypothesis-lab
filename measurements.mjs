// Load this module at reveal. The prediction engine has no dependency on it.
export const SOURCE = Object.freeze({
  id: 'oliveira-rodrigues-2023-table-2-v1',
  title: 'Simple pendulum: period dependent on amplitude of oscillation',
  authors: 'Eduardo Fernandes de Oliveira and Clóves Gonçalves Rodrigues',
  year: 2023,
  journal: 'Cuadernos de Educación y Desarrollo, 15(12), 17662–17685',
  doi: '10.55905/cuadv15n12-137',
  url: 'https://ojs.cuadernoseducacion.com/ojs/index.php/ced/article/download/2316/1994#page=20',
  mirrorUrl: 'https://pdfs.semanticscholar.org/25fa/5bec420429938bc1bec048046ad83a5f62a2.pdf#page=20',
  locator: 'Table 2, printed page 17681 (PDF page 20)',
  retrieved: '2026-12-02',
  method: 'Cellphone stopwatch timing of one complete oscillation at each release angle.',
  uncertainty: 'Table 2 prints periods to 0.001 s and gives no per-row uncertainty.',
});

// Data rows retain the order of the printed table. Row 1 excludes the header.
const table2 = [
  [1, 1.427],
  [5, 1.427],
  [10, 1.427],
  [15, 1.430],
  [20, 1.430],
  [25, 1.434],
  [30, 1.457],
  [35, 1.461],
  [40, 1.465],
  [45, 1.477],
  [50, 1.483],
  [55, 1.505],
  [60, 1.512],
  [65, 1.524],
  [70, 1.549],
  [75, 1.557],
  [80, 1.589],
  [85, 1.621],
  [90, 1.641],
];

export const MEASUREMENTS = Object.freeze(table2.map(([angle, period], index) =>
  Object.freeze({ angle, period, row: index + 1, sourceId: SOURCE.id })
));
