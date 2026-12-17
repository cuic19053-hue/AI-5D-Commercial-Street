/* 招商、收缴和续租均从同一个租务快照取数。街景外观单独切换。 */
(function(root){
  'use strict';
  const S=typeof module!=='undefined'?require('./timeline.js'):root.StreetTime;
  const scenes={
    leasing:{name:'招商盘点',icon:'store'},
    renewal:{name:'到期续租',icon:'calendar'},
    arrears:{name:'收缴跟进',icon:'chart'},
    focus:{name:'联合跟进',icon:'team'}
  };
  const layers={
    focus:{
      name:'联合跟进图',
      note:'先看同时逾期、临期未续的铺位，再看其余欠缴和临期。逾期须已过合同缴款日且仍有未核销余额。无账单时仅提示租约事项。',
      bands:[['欠缴且临期','#ba3947'],['其他欠缴','#db742d'],['其他临期','#b28917'],['其余在租','#168a87'],['无在租','#8396a8']],
      read(x){
        if(!x.active)return [4,x.base,'本日无有效租约，核查档案'];
        const term=x.active.end+' 到期';
        if(x.overdue&&x.renewal)return [0,S.price(x.balance),'欠缴 '+S.price(x.balance)+' · '+term+'，收款与续租一并跟进',x.days];
        if(x.overdue)return [1,S.price(x.balance),'欠缴 '+S.price(x.balance)+' · 缴款日 '+x.due,-x.balance];
        const bill=x.ar==null?'无账单':x.balance?'待收 '+S.price(x.balance):'已结清';
        if(x.renewal)return [2,x.days+' 天',term+' · '+bill+'，跟进续租',x.days];
        return [3,x.next?'后续已签':'在租',term+' · '+bill];
      }
    }
  };
  const money=(rows,key)=>S.price(rows.reduce((n,x)=>n+x[key],0));
  const count=n=>n+' 铺';
  function metrics(s,key){
    const soon=s.expiring.filter(x=>x.days<=30);
    const both=s.overdue.filter(x=>x.renewal);
    const due=value=>s.billing&&s.items.some(x=>x.ar!=null)?value:'无账单';
    const group=label=>s.groups?.find(g=>g.state===label)?.n||0;
    switch(key){
      case 'leasing':return [['在租合同',count(s.count)],['可招商',count(group('可招商'))],
        ['跟进报价',count(group('跟进报价'))],['需核实',count(group('需核实'))]];
      case 'renewal':return [['临期未续',count(s.expiring.length)],['其中 30 天内',count(soon.length)],
        ['临期合同月租',money(s.expiring,'rent')],['已签后续',count(group('已签后续'))]];
      case 'arrears':return [['本期应收',due(S.price(s.ar))],['累计到账',due(S.price(s.paid))],
        ['逾期欠缴',due(S.price(s.late))],['欠缴铺位',due(count(s.overdue.length))]];
      case 'focus':return [['欠缴且临期',due(count(both.length))],['对应欠缴额',due(money(both,'balance'))],
        ['全部欠缴',due(count(s.overdue.length))],['全部临期未续',count(s.expiring.length)]];
      default:return S.metrics(s);
    }
  }
  function table(s,ids){
    const byId=new Map(s.items.map(x=>[x.id,x]));
    const yuan=n=>n==null?null:n/100;
    return [['截至日期','档案号','铺位','店名','规划业态','租约状态','图层分组','合同到期日','临期未续','合同月租元','本期应收元','累计到账元','未核销元','缴款日','逾期欠缴元','跟进说明'],
      ...ids.map(id=>{
        const x=byId.get(id);
        return [s.date,id,x.address,x.tenant,x.category,x.base,x.insight?.label,x.active?.end,
          x.active?(x.renewal?'是':'否'):null,yuan(x.rent),yuan(x.ar),yuan(x.paid),yuan(x.balance),x.due,
          x.ar==null?null:x.overdue?yuan(x.balance):0,x.insight?.note];
      })];
  }
  const api={scenes,layers,metrics,table};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.StreetOperations=api;
})(globalThis);
