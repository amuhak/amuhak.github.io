// Every number from github.com/amuhak/Qwen3-Looped-CSA2-Engram, docs/index.html.
export const site = 'https://qwen3-looped.amuhak.com/';
export const layers = { prelude: 4, core: 20, coda: 4 };
/** Exit gate sweep of the final 20B-token model: `PARETO` and "Full H200 CUDA-Graph Speed & Accuracy Sweep".
 *  toks: tokens/s, batch 1, 2K context, H200. times: against always three loops. exits: % of tokens leaving after loop 1, 2, 3 on GSM8K (n = 1,319). */
export const gate = [
    { q: '0.50', toks: '90.9', times: '2.55', laps: '1.22', gsm: '51.6', exits: [83.11, 12.24, 4.64] },
    { q: '0.70', toks: '83.7', times: '2.35', laps: '1.47', gsm: '50.0', exits: [64.73, 23.67, 11.60] },
    { q: '0.85', toks: '76.7', times: '2.15', laps: '1.80', gsm: '49.7', exits: [40.86, 38.59, 20.55] },
    { q: '1.00', toks: '35.6', times: '1.00', laps: '3.00', gsm: '51.2', exits: [0, 0, 100] },
];
/** "Full 13-benchmark matrix": standard 0.6B on 6B tokens; looped on the same 6B; looped final, 20B tokens and RL. Best is lit. */
export const results = [
    ['8K PERPLEXITY↓', '3.60', '3.21', '2.98'],
    ['HUMANEVAL', '39.0', '38.4', '47.6'],
    ['MBPP', '41.3', '38.5', '44.0'],
    ['BFCL V3 TOOLS', '25.0', '25.0', '58.5'],
    ['MATH-500', '33.6', '31.8', '34.8'],
    ['GPQA-DIAMOND', '27.5', '30.3', '29.2'],
    ['MMLU-REDUX', '51.0', '50.0', '48.0'],
].map(([name, ...v]) => ({ name, v, best: v.indexOf(v.reduce((a, b) => (name.endsWith('↓') ? +b < +a : +b > +a) ? b : a)) }));
