/* 管理层巡街。只读所选日期的快照，路线不保存到业务数据。 */
(function(root){
  'use strict';
  const node=typeof module!=='undefined';
  const S=node?require('./timeline.js'):root.StreetTime;
  const L=node?require('./domain.js'):root.Lease;
  const frontage=node?require('./frontage.js'):root.streetFrontage;
  const O=node?require('./operations.js'):root.StreetOperations;
  const price=S.price;
  const yuan=n=>price(n).slice(1)+'元';
  const day=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日';
  const rate=(a,b)=>b?S.ratio(a,b):'暂无账单';
  const short=(n)=>n>=10000000?(n/1000000).toLocaleString('zh-CN',{maximumFractionDigits:2})+' 万元':price(n);
  const ease=t=>t*t*(3-2*t);
  const clamp=t=>Math.min(1,Math.max(0,t));
  const mix=(a,b,t)=>a+(b-a)*t;
  function plan(db,date,street,selected){
    const s=S.snapshot(db,date,'管理层',street),scope=street||'全街';
    const unit=x=>L.unit(db,x.id);
    const focus=s.items.find(x=>x.id===selected)||s.items[0];
    const chosen=new Set(),stops=[];
    const collect=s.billing&&s.ar>0;
    const active=s.items.filter(x=>x.active);
    const soon=s.expiring.filter(x=>x.days<=30).length;
    const remaining=s.ar-s.paid;
    const count=s.items.length;
    const head={
      kind:'open',label:'经营概况',title:'永联商业街',kicker:street?street+'经营巡览':'街区经营巡览',
      facts:[['合同在租',s.count+' / '+count],collect?['本月收缴率',rate(s.paid,s.ar)]:['租约覆盖率',rate(s.count,count)],['3 个月内到期未续',s.expiring.length+' 铺']],
      lines:[scope+'共'+count+'份铺位档案，'+(s.count===count?'当前均有在租合同。':'其中'+s.count+'份有在租合同。'),collect?
        '本月收缴率为'+rate(s.paid,s.ar)+'，下面沿街查看重点商户。':
        s.future?'本次按已签租约推演，未来收款不作预测。':'所选日期没有可核对的账单，本次重点查看租约。'],
      voice:'overview',duration:11000
    };
    const add=(x,type)=>{
      if(!x||chosen.has(x.id))return;
      chosen.add(x.id);
      const u=unit(x);
      const name=x.active?.tenant||x.pending?.tenant||x.next?.tenant||x.tenant;
      const stop={kind:'shop',id:x.id,title:name,location:x.address,section:u.section||'商业街',category:u.category==='待定'?'':u.category,
        area:x.area?x.area+' ㎡':'',duration:14500};
      const money=type==='debt'||type==='focus'&&x.ar!=null;
      if(money){
        const due=x.overdue,late=due?S.diff(x.due,date):0;
        const cap=type==='debt'&&due;
        Object.assign(stop,{
          label:cap?'欠缴跟进':type==='debt'?'待收款项':'收款进度',
          highlight:due?'逾期 '+late+' 天':x.balance?'待缴':'已结清',
          color:due?'coral':x.balance?'gold':'mint',
          facts:[['本期应收',price(x.ar)],['已到账',price(x.paid)],[due?'逾期欠缴':'未核销',price(x.balance)]],
          progress:x.ar?clamp(x.paid/x.ar):1,
          note:'缴款日 '+x.due+'　　已收 '+rate(x.paid,x.ar),
          lines:cap?
            [name+'已逾期'+late+'天，尚欠'+yuan(x.balance)+'。','建议优先核对未核销款项，约定下一次回访时间。']:
            [name+'本期应收'+yuan(x.ar)+'，已到账'+yuan(x.paid)+'。',
             due?'截至'+day(date)+'，仍有'+yuan(x.balance)+'逾期未收。':x.balance?
              '剩余'+yuan(x.balance)+'，按合同约定于'+day(x.due)+'缴纳。':'本期账款已全部结清。'],
          voice:cap?'overdue':x.balance?'payment':'settled'
        });
      }else if(type==='renewal'){
        const term=x.days===0?'今天到期':'还剩'+x.days+'天到期';
        Object.assign(stop,{label:'临期续租',highlight:x.pending?'报价跟进':'临期未续',color:'gold',
          facts:[['剩余租期',x.days+' 天'],['合同月租',price(x.rent)]],
          note:'租约到期日 '+x.active.end,
          lines:[name+'的租约'+term+'，合同月租为'+yuan(x.rent)+'。',
            x.pending?'这家店已有续租报价，建议确认审批进度。':'建议尽快确认续租意向，提前安排下一期租约。'],
          voice:'renewal'});
      }else if(x.active){
        Object.assign(stop,{label:type==='focus'?'商户档案':'租约观察',highlight:x.renewal?'临期':'在租',color:x.renewal?'gold':'mint',
          facts:[['合同月租',price(x.rent)],['剩余租期',x.days+' 天']],
          note:x.active.start+' 至 '+x.active.end,
          lines:[name+'的合同月租为'+yuan(x.rent)+'。','租约于'+x.active.end.slice(0,4)+'年'+day(x.active.end)+'到期。'],voice:'lease'});
      }else{
        const label=x.base==='空置'?'空置招商':x.base==='待签'?'报价跟进':'档案核对';
        Object.assign(stop,{label,highlight:x.base,color:'gold',
          title:x.pending?.tenant||x.next?.tenant||x.address,location:x.id,
          facts:[['档案状态',x.base],['铺位编号',x.id]],note:'查看日期 '+date,
          lines:[x.address+'在所选日期的状态为'+x.base+'。',x.base==='空置'?'建议核对招商进度，明确目标业态。':'请核对租约覆盖情况，再安排后续工作。'],
          voice:'review'});
      }
      stops.push(stop);
    };
    add(focus,'focus');
    const available=x=>!chosen.has(x.id);
    const debt=s.overdue.find(available)||s.items.filter(x=>available(x)&&x.balance>0).sort((a,b)=>b.balance-a.balance)[0];
    if(debt)add(debt,'debt');
    else add(active.filter(available).sort((a,b)=>b.rent-a.rent)[0],'lease');
    // 全街巡览优先让另一条街也有代表铺位，临期按剩余天数排序。
    const represented=new Set(stops.map(t=>L.unit(db,t.id).street));
    const other=x=>available(x)&&!represented.has(unit(x).street);
    const expiring=s.expiring.find(other)||s.expiring.find(available);
    if(expiring)add(expiring,'renewal');
    else add(s.open.find(available)||active.find(other)||active.find(available)||s.pending.find(available),'lease');
    const end={
      kind:'end',label:'经营总结',title:'经营总结',kicker:scope+'经营重点',duration:13000,
      facts:collect?[['账期应收',short(s.ar)],['累计到账',short(s.paid)],['逾期金额',short(s.late)]]:
        [['租约覆盖率',rate(s.count,count)],['临期未续',s.expiring.length+' 铺'],['合同月租',short(s.rent)]],
      note:collect?price(s.ar-s.paid)+' 尚未核销':'仅按已签合同统计',
      lines:[collect?(s.late?scope+'有'+s.overdue.length+'家商户逾期，合计'+yuan(s.late)+'。':
        remaining?'当前没有逾期欠款，另有'+yuan(remaining)+'待收。':'本期应收已全部结清。'):
        '所选日期共有'+s.count+'份在租合同，'+s.expiring.length+'份临期未续。',
        soon?'未来三十天内，还有'+soon+'份租约到期未续，建议逐户确认。':'未来三十天内没有到期未续的在租合同。'],
      priorities:[collect?[s.overdue.length+' 铺逾期',s.late?'按欠缴余额逐户核对':'保持到账核对']:['租约核对',s.future?'未来到账未知':'所选日期无对应账单'],
        [soon+' 铺即将到期','30 天内到期未续']],
      voice:'summary'
    };
    head.id=stops[0].id;end.id=stops.at(-1).id;
    return schedule(db,s,[head,...stops,end]);
  }
  // 所选铺位加上该图层排在最前的两铺，按未核销余额、租期等原有排序巡街。
  function scenePlan(db,s,selected,key){
    const {name}=O.scenes[key],scope=s.street||'全街';
    const metrics=O.metrics(s,key);
    const order=(a,b)=>a.insight.rank-b.insight.rank||a.insight.order-b.insight.order;
    const sorted=s.items.slice().sort(order),first=s.items.find(x=>x.id===selected)||sorted[0];
    const picks=[first,...sorted.filter(x=>x!==first).slice(0,2)];
    const stops=picks.map((x,i)=>{
      const {label,note,rank}=x.insight;
      const facts=[['档案号',x.id],['租约状态',x.base]];
      if(x.active)facts.push(['合同到期',x.active.end]);
      else if(x.prior)facts.push(['上期到期',x.prior.end]);
      if(key==='arrears'||key==='focus'){
        facts[1]=x.ar==null?['本期账款','无账单']:[x.overdue?'逾期欠缴':'未核销',price(x.balance)];
      }else if(x.rent!=null)facts[1]=['合同月租',price(x.rent)];
      return {kind:'shop',id:x.id,label:i?'重点铺位 '+i:'当前铺位',title:x.tenant,location:x.address,
        category:x.category,area:x.area?x.area+' ㎡':'',duration:11000,highlight:label,note,facts,
        color:rank===0&&key!=='leasing'?'coral':rank<2?'gold':'mint',
        lines:[x.address+'，'+x.tenant+'，'+label+'。',note+'。']};
    });
    const facts=metrics.slice(0,3);
    const head={kind:'open',id:first.id,label:'场景概况',title:name,kicker:scope+' · 演示账套',facts,duration:9500,
      lines:[scope+'共'+s.items.length+'份档案，'+s.count+'铺在租。',metrics.slice(0,2).map(m=>m.join(' ')).join('，')+'。']};
    const end={kind:'end',id:picks.at(-1).id,label:'跟进总结',title:name,kicker:scope+' · 跟进总结',
      facts:metrics.slice(1),duration:10000,
      priorities:s.groups.slice(0,2).map(g=>[g.state,g.n+' 铺']),
      lines:[metrics.slice(2).map(m=>m.join(' ')).join('，')+'。',s.layer.note.split('。')[0]+'。']};
    return schedule(db,s,[head,...stops,end]);
  }
  function schedule(db,s,chapters){
    let total=0;
    for(const part of chapters){
      part.start=total;
      part.duration=Math.max(part.duration,Math.ceil(part.lines.join('').length/4.1+2)*1000);
      total+=part.duration;
      const segment=L.segment(db,part.id);
      const layout=frontage(segment),p=layout.plots.find(v=>v.unit.id===part.id);
      part.shot={id:part.id,key:segment[0].id,width:layout.width,x:p.x,w:p.w,side:p.side};
    }
    return {scope:s.street||'全街',date:s.date,tag:s.tag,chapters,total,items:s.items};
  }

  // 以同一街段的实际场景坐标推进。跨街段时从新街道中线接入，画面对位溶解。
  const camera=node?require('./camera.js'):root.StreetCamera;
  function shot(part,t,aspect,compact){
    const {x,w,side,width}=part.shot,p=ease(clamp(t));
    let pose;
    if(part.kind==='shop'){
      const travel=3.1+Math.min(w,10)*.15;
      const eye=x-travel+1.15*p;
      const lens=Math.max(.412, (w/2+1.3)/(13.4*aspect*(compact?.87:.59)));
      pose=camera.aim(eye,3.26-.16*p,-side*4.15,x,3.95,side*9.2,lens*(1.035-.035*p),22,113,'front');
    }else{
      const closing=part.kind==='end';
      const yaw=closing?(side>0?-2.45:-.67)+.22*p:-.94+.31*p;
      const pitch=closing?.72+.05*p:.515+.07*p;
      const distance=(closing?68:55)-6*p;
      const aimX=(p-.5)*8,aimZ=0;
      const spread=Math.max(.37,Math.min(.97,(Math.max(width,36)*.54)/(distance*aspect)));
      pose=camera.aim(aimX+distance*Math.sin(yaw)*Math.cos(pitch),4+distance*Math.sin(pitch),aimZ+distance*Math.cos(yaw)*Math.cos(pitch),
        aimX,4,aimZ,spread,distance+9,distance+99,'orbit');
    }
    const shop=part.kind==='shop';
    return {...pose,dx:compact?0:shop?.178:.115,dy:compact?-.21:shop?-.07:-.025};
  }
  function entry(part,aspect,compact){
    const {x,side}=part.shot;
    if(part.kind!=='shop')return shot(part,0,aspect,compact);
    return {...camera.aim(x-17,4.75,-side*.85,x,3.9,side*9,.47,25,119,'along'),dx:compact?0:.095,dy:compact?-.21:0};
  }
  function frame(part,from,elapsed,arrival,aspect,compact,reduced){
    if(reduced)return shot(part,.5,aspect,compact);
    if(elapsed>=arrival||!arrival)return shot(part,(elapsed-arrival)/(part.duration-arrival),aspect,compact);
    const start=from||entry(part,aspect,compact);
    const end=shot(part,0,aspect,compact),t=clamp(elapsed/arrival);
    const view=camera.between(start,end,t);
    const u=ease(t);
    return {...view,dx:mix(start.dx,end.dx,u),dy:mix(start.dy,end.dy,u)};
  }
  // 用完整讲稿校验带数字的录音，日期、收款或商户变化后改用无数字的导语。
  function score(route,bank={}){
    let total=0;
    const chapters=route.chapters.map((part,i)=>{
      const prior=route.chapters[i-1];
      const cross=prior&&prior.shot.key!==part.shot.key;
      const arrival=!i?0:cross?3300:part.kind==='end'?4800:prior.kind==='open'?4100:5200;
      const cue=Math.round(arrival*.62);
      const track=bank[part.lines.join('')]||bank[part.voice];
      const duration=Math.max(part.duration,cue+(track?.ms||0)+1400);
      const start=total;
      total+=duration;
      return {...part,start,duration,arrival,cue,track};
    });
    return {...route,chapters,total};
  }
  const api={plan,scenePlan,score,shot,entry,frame};
  if(node)module.exports=api;else root.StreetBriefing=api;
})(globalThis);
