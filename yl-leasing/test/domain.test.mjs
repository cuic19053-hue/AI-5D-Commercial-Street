import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';

const offer={unit:'A-105',tenant:'湖畔杂货铺',months:12,rent:'9000',note:'新商户入驻优惠'};
const advance=(db,c)=>L.advance(db,c.key,c.stage,'经办-'+c.stage);
test('合成基线，当前合同与历史版本分开；应收、已收和欠缴勾稽',()=>{
  const db=L.seed();
  assert.equal(db.units.length,16);
  assert.equal(L.current(db,'A-103').key,'YL-2026-A103-V2');
  assert.equal(L.person(db,'A-105'),'空置招商');
  assert.equal(L.status(db,'B-102'),'待签');
  assert.deepEqual(L.totals(db),{ar:25500000,paid:21880000,late:3620000,nLate:3,count:12});
  const {ar,paid,late}=L.totals(db);
  assert.equal(ar-paid,late);
  assert.equal(L.owing(L.bill(db,'A-103')),1200000);
  assert.equal(L.ledger(db).length,65);
});
test('拒绝非正数、科学计数、超精度与超范围金额，金额精确到分',()=>{
  for(const arg of ['',' ','1.000','1e3','NaN',-1,0,'10000000','3,500','0.001'])assert.throws(()=>L.money(arg));
  assert.equal(L.money('1.01'),101);
  assert.equal(L.money('0.1'),10);
  assert.equal(L.money('0',true),0);
});
test('报价字段校验、重复提报、退回原因与版本递增',()=>{
  const db=L.seed();
  for(const change of [{unit:'404'},{tenant:'   '},{note:''},{months:0},{rent:-10}])assert.throws(()=>L.quote(db,{...offer,...change}));
  const c=L.quote(db,offer);
  assert.throws(()=>L.quote(db,offer),/已有后续/);
  assert.throws(()=>L.advance(db,c.key,c.stage,'',true),/退回原因/);
  L.advance(db,c.key,c.stage,'调整报价',true);
  assert.equal(c.stage,'已退回');
  const v2=L.quote(db,{...offer,rent:10800});
  assert.equal(v2.v,2);
  assert.equal(L.version(db,c.key).rent,900000);
  assert.equal(advance(db,v2).stage,'合同待审');
});
test('低价触发特批，禁止跳步、无意见通过或提前补录；用印后计入预算',()=>{
  const db=L.seed(), c=L.quote(db,offer);
  assert.equal(L.plan(db,c.unit).base,0);
  assert.throws(()=>L.advance(db,c.key,'待用印','错误流程'),/流程已变化/);
  assert.throws(()=>L.supplement(db,c.key,'签章合同','11'),/尚未生成/);
  assert.throws(()=>L.advance(db,c.key,c.stage,' '),/处理意见/);
  assert.equal(advance(db,c).stage,'特批待审');
  assert.equal(advance(db,c).stage,'合同待审');
  assert.equal(advance(db,c).stage,'待用印');
  assert.equal(L.plan(db,c.unit).base,0);
  assert.throws(()=>L.advance(db,c.key,c.stage,'退回',true),/无法直接退回/);
  assert.equal(advance(db,c).stage,'待移交');
  assert.equal(L.plan(db,c.unit).base,12000000);
  assert.equal(L.status(db,c.unit),'待起租');
  assert.equal(advance(db,c).stage,'待归档');
  assert.equal(advance(db,c).stage,'已归档');
  assert.deepEqual(L.missing(c),[]);
  assert.throws(()=>advance(db,c),/流程已变化/);
  assert.equal(L.totals(db).count,12);
  assert.equal(L.bill(db,c.unit),undefined);
});
test('续租不覆盖当前租约，不产生双重收入',()=>{
  const db=L.seed(), before=L.plan(db,'A-103');
  const c=L.quote(db,{...offer,unit:'A-103'});
  assert.equal(c.start,'2028-01-01');
  while(c.stage!=='已归档')advance(db,c);
  assert.deepEqual(L.plan(db,c.unit),before);
  assert.equal(L.person(db,c.unit),'栖岸咖啡');
  assert.equal(L.next(db,c.unit).key,c.key);
});
test('缺件清单可补录，阻断重复、空白、非法材料与错误版本',()=>{
  const db=L.seed(),c=L.current(db,'A-103');
  assert.deepEqual(L.missing(c),['移交清单']);
  assert.throws(()=>L.supplement(db,c.key,'移交清单',' '));
  L.supplement(db,c.key,'移交清单','TJ-090');
  assert.deepEqual(L.missing(c),[]);
  assert.throws(()=>L.supplement(db,c.key,'移交清单','TJ-999'));
  assert.throws(()=>L.supplement(db,c.key,'其他','TJ-999'));
  assert.throws(()=>L.supplement(db,'','移交清单','TJ-999'));
});
test('部分到账跨科目按序核销，余额变化使旧草稿失效，结清后状态联动',()=>{
  const db=L.seed(),id='A-103', b=L.bill(db,id);
  const before=L.owing(b);
  L.saveDraft(db,id,'请核对欠款',before);
  const r=L.receive(db,id,'10900.01','rc001');
  assert.deepEqual(r.allocations,[{type:'rent',amount:1050000},{type:'service',amount:40001}]);
  assert.notEqual(b.draft.balance,L.owing(b));
  assert.equal(L.owing(b),109999);
  assert.throws(()=>L.saveDraft(db,id,'过期',before),/余额/);
  const last=L.receive(db,id,'1099.99','rc002');
  assert.deepEqual(last.allocations,[{type:'service',amount:89999},{type:'promo',amount:20000}]);
  assert.equal(L.status(db,id),'在租');
  assert.equal(L.owing(b),0);
  assert.equal(L.totals(db).nLate,2);
  assert.throws(()=>L.saveDraft(db,id,'已结清',0));
});
test('拒绝重复流水、空号、过量、未来/跨期日期和空铺到账；失败不写账',()=>{
  const db=L.seed(),before=JSON.stringify(db);
  for(const row of [
    ['B-103',100,'ys202612003'],['B-103',100,' '],['A-103',12000.01,'t01'],
    ['A-103',1,'t02','2026-12-16'],['A-103',1,'t02','2026-11-30'],['A-103',1,'t02','2026-12-00'],
    ['A-105',10,'t03'],['A-103','1.001','t04']
  ])assert.throws(()=>L.receive(db,...row));
  assert.equal(JSON.stringify(db),before);
});
test('月预算按三科，调整替换前几月，不污染合同或基础预算',()=>{
  const db=L.seed(),id='A-103';
  const before=structuredClone(db.contracts);
  const base=L.plan(db,id);
  assert.equal(base.target,1950000);
  assert.equal(base.base,24000000);
  assert.equal(base.paid,800000);
  L.adjust(db,id,{months:3,rent:20000,note:'测算'});
  assert.equal(L.plan(db,id).diff,450000);
  assert.deepEqual(before,db.contracts);
  assert.equal(L.plan(db,id).base,base.base);
  L.adjust(db,'A-105',{months:6,rent:10000,note:'招商'});
  assert.equal(L.plan(db,'A-105').projected,6600000);
  for(const months of [0,13,1.25])assert.throws(()=>L.adjust(db,id,{months,rent:3,note:'x'}));
});
test('分录业务键唯一、外键有效，财务差异按键比对，回读幂等',()=>{
  const db=L.seed(),p=L.payload(db), keys=new Set(p.rows.map(r=>r.key));
  assert.equal(keys.size,p.rows.length);
  assert.ok(p.rows.filter(r=>r.kind==='RC').every(r=>keys.has(r.against)));
  assert.deepEqual(p.totals,{AR:25500000,RC:21880000});
  assert.deepEqual(p.differences.map(r=>r.state).sort(),['财务缺行','金额不符'].sort());
  db.finance=L.readFinance(JSON.parse(JSON.stringify(p)));
  assert.equal(L.payload(db).differences.length,0);
  L.receive(db,'A-103',12000,'RC-123');
  assert.equal(L.payload(db).differences.length,3);
  const newRows=L.readFinance(L.payload(db));
  newRows.push({key:'RC|ONLY_FINANCE|promo',amount:1});
  const bad=L.reconcile(db,newRows).filter(r=>r.state!=='一致');
  assert.equal(bad[0].state,'业务缺行');
  assert.equal(bad[0].diff,-1);
});
test('财务回执校验版本、期次、单位、重复业务键和金额格式',()=>{
  const p=L.payload(L.seed()),r=p.rows[0];
  for(const bad of [{period:'2027-01'},{amountUnit:'yuan'},{currency:'USD'},{schema:'v2'},{rows:[]},{rows:[r,r]},{rows:[{...r,amount:-1}]},{rows:[{...r,amount:1.2}]},{rows:[{...r,key:'无效'}]}]){
    assert.throws(()=>L.readFinance({...p,...bad}));
  }
});
test('跟进清单按余额排序，结清、签约和缺件补齐后实时消除提醒',()=>{
  const db=L.seed(), review=L.review(db);
  assert.deepEqual(review.overdue.map(x=>x.id),['B-103','A-103','C-104']);
  assert.equal(review.expiring.length,6);
  assert.equal(review.expiring[0].days,16);
  assert.equal(review.gaps.length,3);
  L.supplement(db,'YL-2026-A103-V2','移交清单','TJ100');
  L.receive(db,'A-103',12000,'RC003');
  const c=L.quote(db,{...offer,unit:'A-101'});
  assert.equal(L.review(db).expiring[0].pending,c.key);
  while(!c.signed)advance(db,c);
  const after=L.review(db);
  assert.equal(after.expiring.length,5);
  assert.equal(after.gaps.length,2);
  assert.equal(after.overdue.length,2);
});
test('维护铺位资料不修改合同或已出账费用，非法输入不会部分写入',()=>{
  const db=L.seed(),id='A-103',before=L.payload(db),u=L.unit(db,id);
  assert.throws(()=>L.editUnit(db,id,{area:0,category:'茶饮'}));
  assert.throws(()=>L.editUnit(db,id,{area:150,category:' '}));
  assert.equal(u.area,126);
  L.editUnit(db,id,{area:'128.15',category:'茶饮',remark:'临街'});
  assert.equal(u.area,128.15);
  assert.equal(u.remark,'临街');
  assert.deepEqual(L.payload(db),before);
});
test('随附回执覆盖初始全部业务分录且与本地回读规则一致',async()=>{
  const {readFile}=await import('node:fs/promises');
  const receipt=JSON.parse(await readFile(new URL('../examples/finance-receipt.json',import.meta.url),'utf8'));
  const rows=L.readFinance(receipt),db=L.seed();
  assert.equal(rows.length,65);
  assert.ok(L.reconcile(db,rows).every(x=>x.state==='一致'));
  L.receive(db,'A-103',100,'BANK100');
  assert.equal(L.reconcile(db,rows).filter(x=>x.state!=='一致').length,1);
});
