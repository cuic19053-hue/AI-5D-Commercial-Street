// 在内存中复核招商业务。分录以分计，金额断言换成元，所有输入均为演示数据。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {demoReceipt} from '../examples/finance-demo.mjs';
import lease from '../domain.js';
import timeline from '../timeline.js';
import insights from '../insights.js';
import reader from '../contract-reader.js';
import plans from '../rent-plan.js';
import {recognize} from '../scripts/contract-reader.mjs';

const focus = db => insights.project(timeline.snapshot(db, lease.DAY), 'focus');
const common = db => insights.list(focus(db), '欠缴且临期');
const register = db => lease.receive(db, 'N-001', '4300', 'DEMO-N001-1215', lease.DAY);

test('一铺一档｜249 份档案按铺位合并欠缴与临期名单，130 条事项涉及 116 铺', () => {
  const db = lease.fullSeed();
  const {items, overdue, expiring} = focus(db);
  assert.equal(new Set(items.map(x => x.id)).size, 249);
  assert.deepEqual([overdue.length, expiring.length], [37, 93]);
  const ids = new Set([...overdue, ...expiring].map(x => x.id));
  assert.equal(ids.size, 116);
  const overlap = common(db);
  assert.equal(overlap.length, 14);
  assert.equal(overlap.reduce((sum, x) => sum + lease.owing(lease.bill(db, x.id)), 0) / 100, 92400);
  const shop = overlap.find(x => x.id === 'N-001');
  assert.equal(shop.tenant, '竹里茶社');
  assert.equal(lease.current(db, shop.id).key, lease.bill(db, shop.id).contract);
});

test('合同移交与历史查找｜补录现合同的移交单号，历史合同与退回版本不变', () => {
  const db = lease.seed();
  const current = lease.current(db, 'A-103');
  const history = () => lease.archiveGroups(db.contracts).history.filter(c => c.unit === 'A-103');
  const before = structuredClone(history());
  assert.ok(before.some(c => c.tenant === '青石茶铺'));
  assert.ok(before.some(c => c.stage === '已退回'));
  assert.deepEqual(lease.missing(current), ['移交清单']);
  assert.ok(lease.review(db).gaps.some(c => c.key === current.key));
  lease.supplement(db, current.key, '移交清单', 'YJ-1201');
  assert.equal(lease.version(db, current.key).files['移交清单'], 'YJ-1201');
  assert.ok(!lease.review(db).gaps.some(c => c.key === current.key));
  assert.deepEqual(history(), before);
});

test('核销与催缴｜到账 4,300 元后联合跟进从 14 降到 13 铺，续租提醒和前一天欠款保留', () => {
  const db = lease.fullSeed();
  const bill = lease.bill(db, 'N-001');
  lease.saveDraft(db, bill.unit, '请核对本期余额', 430000);
  const receipt = register(db);
  assert.deepEqual(receipt.allocations.map(a => [a.type, a.amount / 100]),
    [['rent', 3600], ['service', 500], ['promo', 200]]);
  assert.equal(lease.owing(bill), 0);
  assert.throws(() => lease.saveDraft(db, bill.unit, '旧催缴信息', 430000), /余额/);
  assert.equal(common(db).length, 13);
  assert.ok(!common(db).some(x => x.id === bill.unit));
  assert.ok(focus(db).expiring.some(x => x.id === bill.unit));
  assert.equal(timeline.snapshot(db, '2026-12-14').items.find(x => x.id === bill.unit).balance / 100, 4300);
});

test('报价审批与用印｜低价报价走特批，退回后另建版本，用印才计入已签收入', () => {
  const db = lease.seed();
  const offer = {unit: 'A-105', tenant: '春日茶社', months: 12, rent: '9800', note: '新租演练'};
  const v1 = lease.quote(db, offer);
  lease.advance(db, v1.key, '报价待审', '重新协商租金', true);
  const v2 = lease.quote(db, {...offer, rent: '10000'});
  assert.notEqual(v2.key, v1.key);
  assert.equal(v1.stage, '已退回');
  const advance = stage => lease.advance(db, v2.key, stage, 'DEMO-' + stage);
  assert.equal(advance('报价待审').stage, '特批待审');
  assert.throws(() => advance('待用印'), /流程已变化/);
  advance('特批待审');
  advance('合同待审');
  assert.equal(lease.plan(db, v2.unit).base, 0);
  advance('待用印');
  assert.equal(lease.plan(db, v2.unit).base / 100, 132000);
  advance('待移交');
  advance('待归档');
  assert.equal(v2.stage, '已归档');
  assert.deepEqual(lease.missing(v2), []);
});

test('收入预算与执行｜三科月预算与应收、到账分别核算，调整预测不改业务账', () => {
  const db = lease.seed();
  const sum = key => db.units.reduce((n, u) => n + lease.plan(db, u.id)[key], 0) / 100;
  assert.deepEqual(['target', 'ar', 'paid'].map(sum), [303000, 255000, 218800]);
  const before = lease.ledger(db);
  const signed = sum('base');
  lease.adjust(db, 'A-103', {months: 3, rent: '20000', note: '首季调租情景'});
  assert.equal(sum('projected') - signed, 4500);
  assert.equal(sum('base'), signed);
  assert.deepEqual(lease.ledger(db), before);
});

test('业财接口｜4,300 元合计相同，物业费与推广费记反仍发现 2 条差异，复核后归零', () => {
  const db = lease.fullSeed();
  register(db);
  const business = lease.ledger(db);
  const snapshot = variant => {
    const file = demoReceipt(variant);
    const incoming = file.rows.filter(r => r.key.startsWith('RC|DEMO-N001-1215|'));
    assert.equal(incoming.reduce((sum, r) => sum + r.amount, 0), 430000);
    const parsed = lease.readFinance(JSON.parse(JSON.stringify(file)), db);
    return lease.reconcile(db, parsed).filter(r => r.state !== '一致');
  };
  assert.equal(lease.payload(db).differences.length, 3);
  const wrong = snapshot('swapped');
  assert.deepEqual(wrong.map(r => [r.unit, r.type, r.diff / 100]),
    [['N-001', 'service', 300], ['N-001', 'promo', -300]]);
  assert.deepEqual(snapshot('corrected'), []);
  assert.deepEqual(lease.ledger(db), business);
});

test('合同识别｜模拟模型回执补足字段，拒绝无原文依据的金额，年付改季付后两年总额不变', async () => {
  const text = await readFile(new URL('../examples/annual-lease.txt', import.meta.url), 'utf8');
  assert.equal(reader.extract(text).fields.lessee, '');
  // 固定返回值只验证接入、原文核验和计算，不能用来估计真实模型的准确率。
  const response = await recognize(text, async () => ({
    承租人: '春山商贸经营部', 年租金: '99999', 签章: '无效字段'
  }));
  assert.equal(response.values.price, '99999');
  assert.ok(!Object.hasOwn(reader.candidates(text, response.values), 'price'));
  const {fields, fromAI} = reader.extract(text, response.values);
  assert.deepEqual(fromAI, ['lessee']);
  assert.equal(fields.lessee, '春山商贸经营部');
  assert.equal(fields.price, '79200');
  assert.ok(!('签章' in fields));
  const annual = plans.revise(plans.schedule(fields));
  const quarterly = plans.revise(plans.schedule({...fields, cycle:'季付'}));
  assert.deepEqual([annual.rows.length, annual.rows[0].amount / 100], [2, 66000]);
  assert.deepEqual([quarterly.rows.length, quarterly.rows[0].amount / 100], [8, 6600]);
  assert.equal(annual.total / 100, 145200);
  assert.equal(annual.total, quarterly.total);
});

test('补充协议｜两个租金和两种付款周期同时出现，留空待核，不能直接排期', async () => {
  const text = await readFile(new URL('../examples/amended-lease.txt', import.meta.url), 'utf8');
  const {fields, warnings} = reader.extract(text);
  assert.deepEqual([fields.price, fields.cycle], ['', '']);
  assert.match(warnings.join(' '), /多档租金/);
  assert.match(warnings.join(' '), /多种付款周期/);
  assert.throws(() => plans.schedule(fields), /付款周期/);
});

test('全街回执｜遍历三科到账的每一种两科互换，验证差异的流水、科目、金额及方向', t => {
  const db = lease.fullSeed();
  const ledger = lease.ledger(db);
  const rows = lease.readFinance({...lease.payload(db), rows: db.finance}, db);
  const mismatches = () => lease.reconcile(db, rows).filter(r => r.state !== '一致');
  assert.equal(rows.length, 1420);
  assert.deepEqual(mismatches(), []);
  const receipts = new Map();
  for (const row of rows) {
    const [kind, ref] = row.key.split('|');
    if (kind !== 'RC') continue;
    if (!receipts.has(ref)) receipts.set(ref, []);
    receipts.get(ref).push(row);
  }
  const groups = [...receipts.values()].filter(group => group.length === 3);
  assert.deepEqual([receipts.size, groups.length], [249, 212]);
  let checked = 0;
  for (const group of groups) {
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      const a = group[i], b = group[j];
      const delta = a.amount - b.amount;
      assert.notEqual(delta, 0);
      // 每次仅互换同一流水的两科金额，其他 1,418 条保持不变。
      [a.amount, b.amount] = [b.amount, a.amount];
      const actual = mismatches();
      assert.equal(actual.length, 2, a.key);
      assert.ok(actual.every(r => r.state === '金额不符'));
      assert.deepEqual(new Map(actual.map(r => [r.key, r.diff])), new Map([[a.key, delta], [b.key, -delta]]));
      [a.amount, b.amount] = [b.amount, a.amount];
      checked++;
    }
  }
  assert.equal(checked, 636);
  assert.deepEqual(mismatches(), []);
  assert.deepEqual(lease.ledger(db), ledger);
  t.diagnostic(`合成账套 · ${groups.length} 笔三科流水，${checked} 次互换均只报两条预期差异，原始回执无差异。`);
});
