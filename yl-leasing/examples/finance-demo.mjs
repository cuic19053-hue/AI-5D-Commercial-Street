// 只用演示账套。两份快照共用 1,420 条初始分录，另加同一流水的三条分录。
import {pathToFileURL} from 'node:url';
import lease from '../domain.js';

export function demoReceipt(variant) {
  if (!['swapped', 'corrected'].includes(variant)) {
    throw new Error('请选择 swapped（科目记反）或 corrected（复核后）');
  }
  const db = lease.fullSeed();
  const swapped = variant === 'swapped';
  const additions = [
    ['rent', 360000], ['service', swapped ? 20000 : 50000], ['promo', swapped ? 50000 : 20000]
  ];
  return {
    schema: 'yl-leasing.v1', dataset: 'full', synthetic: true, period: '2026-12',
    asOf: '2026-12-15', currency: 'CNY', amountUnit: 'fen',
    rows: [...db.finance, ...additions.map(([type, amount]) => ({
      key: 'RC|DEMO-N001-1215|' + type, amount
    }))]
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.stdout.write(JSON.stringify(demoReceipt(process.argv[2])) + '\n');
}
