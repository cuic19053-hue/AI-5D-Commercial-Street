/* 第五维仅解读时间轴快照，试算不持有账套，也不改写快照。 */
(function(root){
  'use strict';
  const L=typeof module!=='undefined'?require('./domain.js'):root.Lease;
  const S=typeof module!=='undefined'?require('./timeline.js'):root.StreetTime;
  const O=typeof module!=='undefined'?require('./operations.js'):root.StreetOperations;
  const gray='#8294a5',teal='#128674',amber='#dc851b',red='#ce413c',blue='#146fa8';
  const layers={
    status:{name:'综合视图'},
    rent:{
      name:'租金热力图',
      note:'按有效合同的整铺月租分档，单位为元。区间含下限、不含上限。仅含模拟固定租金，不按面积折算。没有有效租金的铺位单独标记。',
      bands:[['≥ 1.2万','#144e95'],['9千至1.2万','#0788b7'],['7千至9千','#0cb4a2'],['不足7千','#81b951'],['无月租',gray]],
      read:x=>x.rent==null?[4,'无月租',x.base+'，本日无有效合同月租']:
        [x.rent>=1200000?0:x.rent>=900000?1:x.rent>=700000?2:3,S.price(x.rent),'合同月租 '+S.price(x.rent),-x.rent]
    },
    arrears:{
      name:'欠缴风险图',
      note:'只看所选日期的合同账单和截至当日的到账。超过约定缴款日才算欠缴。没有对应账单时无法判断收缴情况。',
      bands:[['全额欠缴',red],['部分欠缴',amber],['待缴',blue],['已结清',teal],['无账单',gray]],
      read(x,s){
        if(x.ar===null)return [4,'无账单','所选日期无可核对的账单'];
        if(!x.balance)return [3,'已结清','本期已结清 '+S.price(x.paid)];
        const reason=x.overdue?'逾期 '+S.diff(x.due,s.date)+' 天':x.due+' 缴款';
        return [x.overdue?(x.paid?1:0):2,S.price(x.balance),'未收 '+S.price(x.balance)+' · '+reason,-x.balance];
      }
    },
    renewal:{
      name:'续租风险图',
      note:'按合同剩余天数和已签后续租约分组。到期前三个自然月进入跟进期，未用印报价仍需跟进。已到期的铺位需另行核实。',
      bands:[['30 天内',red],['临期',amber],['非临期',teal],['已签后续',blue],['已到期','#986741'],['无在租',gray]],
      read(x){
        if(!x.active)return x.base==='已到期'?[4,'已到期','上期 '+x.prior.end+' 到期，续退待核']:[5,x.base,'本日无在租合同'];
        if(x.next)return [3,'已签后续',x.next.start+' 后续合同起租'];
        return [x.days<=30?0:x.renewal?1:2,x.days?x.days+' 天':'今日到期',x.active.end+' 到期 · 剩余 '+x.days+' 天'+(x.pending?' · 报价跟进':''),x.days];
      }
    },
    leasing:{
      name:'招商潜力图',
      note:'按可办理的招商事项分类。仅明确空置的铺位列为可招商，租约过期、资料缺失或未来未覆盖均需核实。',
      bands:[['可招商',teal],['跟进报价','#8659b7'],['洽谈续租',amber],['已有租约',blue],['需核实',gray]],
      read(x,s){
        if(x.pending)return [1,'跟进报价',x.pending.stage+' · 拟于 '+x.pending.start+' 起租'];
        if(x.next)return [3,'已有租约',x.next.start+' 后续合同起租'];
        if(x.renewal)return [2,'洽谈续租','距租约到期 '+x.days+' 天',x.days];
        if(x.active)return [3,'已有租约','租期至 '+x.active.end];
        if(x.base==='空置'&&!s.future)return [0,'可招商','空置，可跟进入驻意向'];
        return [4,'需核实',s.future?'未来暂无已签租约覆盖':x.base+'，请核实续签或退租情况'];
      }
    },
    ...O.layers
  };
  function project(s,key){
    const layer=layers[key];
    if(!layer.read)return s;
    const groups=layer.bands.map(([state,tone])=>({state,tone,n:0}));
    const items=s.items.map(x=>{
      const [rank,value,note,order=0]=layer.read(x,s);
      const group=groups[rank];group.n++;
      return {...x,insight:{label:group.state,tone:group.tone,rank,value,note,order}};
    });
    return {...s,layer,items,groups:groups.filter(g=>g.n)};
  }
  const group=x=>x?.insight?.label??x?.state;
  function list(s,filter){
    return s.items.filter(x=>!filter||group(x)===filter)
      .sort((a,b)=>a.insight.rank-b.insight.rank||a.insight.order-b.insight.order)
      .map(x=>({id:x.id,address:x.address,tenant:x.tenant,label:group(x),note:x.insight.note,tone:x.insight.tone}));
  }
  function compare({base,rate,offer,gap}){
    const rent=L.money(base),relet=L.money(offer);
    if(!/^-?\d{1,3}(\.\d{1,2})?$/.test(rate)||Number(rate)<=-100||Number(rate)>100)
      throw Error('调租幅度须大于 -100% 且不超过 100%，最多两位小数');
    if(!/^(?:[0-9]|1[0-2])$/.test(gap))throw Error('空置期请填写 0 至 12 的整数');
    const months=12-Number(gap),original=rent*12;
    const revised=Math.round(rent*(10000+Math.round(Number(rate)*100))/10000);
    if(!revised)throw Error('调租后的月租不能低于 0.01 元');
    const rows=[['基准出租',rent,12],['调租后出租',revised,12],['重新招商',relet,months]]
      .map(([label,monthly,count])=>({label,monthly,count,total:monthly*count,diff:monthly*count-original}));
    const best=Math.max(...rows.map(row=>row.total));
    return {rows,best,threshold:months?Math.ceil(original/months):null};
  }
  const api={layers,project,group,list,compare};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.StreetInsights=api;
})(globalThis);
