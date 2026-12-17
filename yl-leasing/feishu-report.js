/* 浏览器与服务端共用同一份列定义及行数据。外部只接收纯文本单元格。 */
(function(root){
  'use strict';
  const S=typeof module!=='undefined'?require('./timeline.js'):root.StreetTime;
  const names={'铺位':'unit','商铺名':'shop','承租人':'lessee','合同到期日':'expiry','未收租金':'rent',
    '账单余额':'balance','应缴日及状态':'due','经营指标':'metric','数值':'value','事项及铺位':'task','跟进事项':'note'};
  const numeric=label=>['未收租金','账单余额','数值'].includes(label);
  const text=content=>({tag:'plain_text',content});
  const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
  function validate(report){
    const valid=s=>typeof s==='string'&&!/[\u0000-\u001f]|<at\b/i.test(s);
    if(![report.title,report.source,report.footer].every(valid)||!Array.isArray(report.tables)||
      !report.tables.length||report.tables.length>5)throw Error('简报结构无效');
    for(const {title,note,columns,rows} of report.tables){
      if(!valid(title)||!valid(note)||!Array.isArray(columns)||columns.length<2||columns.length>6||
        new Set(columns).size!==columns.length||!columns.every(c=>typeof c==='string'&&Object.hasOwn(names,c))||
        !Array.isArray(rows)||!rows.length||!rows.every(r=>Array.isArray(r)&&r.length===columns.length&&r.every(valid)))
        throw Error('简报表头与行数据不匹配');
    }
  }
  // 飞书在电脑和手机上用同一张卡片。长地址排在商铺名下，金额、日期保留独立空间。
  // 只投影显示用的列，原始明细仍供归档和下载使用。
  function table({columns,rows}){
    const shop=columns[0]==='铺位'&&columns[1]==='商铺名'&&columns[2]==='承租人';
    const compact=shop&&(columns.length>4||rows.some(r=>r[0].length>6||r[1].length>6||r[2].length>8));
    const fields=[];
    const add=(name,display_name,width,read,right=false)=>{
      fields.push({name,display_name,width,read,data_type:'text',horizontal_align:right?'right':'left',vertical_align:'center'});
    };
    if(compact){
      const detail=columns.length>3;
      const short=rows.every(r=>r[0].length<=6);
      add('store',short?'铺位 / 商铺名':'商铺名 / 铺位',detail?'37%':'58%',
        r=>short?r[0]+'\n'+r[1]:r[1]+'\n'+r[0]);
      add('lessee','承租人',detail?'32%':'42%',r=>r[2]);
      if(columns.length===4){
        const label=columns[3];
        add(names[label],label==='合同到期日'?'到期日':label,'31%',r=>r[3],numeric(label));
      }else if(columns.length>4){
        add('charges','收款明细','31%',r=>r.slice(3).map((v,i)=>columns[i+3]+'\n'+v).join('\n'),true);
      }
    }else{
      const widths=columns[0]==='事项及铺位'?['32%','24%','44%']:
        {2:['57%','43%'],3:['24%','32%','44%'],4:['21%','22%','29%','28%']}[columns.length];
      if(!widths)throw Error('不支持的简报列组合');
      columns.forEach((label,i)=>add(names[label],label,widths[i],r=>r[i],numeric(label)));
    }
    return {tag:'table',page_size:10,row_height:'auto',row_max_height:'600px',freeze_first_column:true,
      header_style:{background_style:'grey',bold:true,lines:2},columns:fields.map(({read,...column})=>column),
      rows:rows.map(row=>Object.fromEntries(fields.map(f=>[f.name,f.read(row)])))};
  }
  function card(report){
    validate(report);
    const block=(content,size)=>({tag:'div',text:{...text(content),text_size:size}});
    const elements=[block(report.source,'brief-copy')];
    for(const section of report.tables){
      elements.push(block(section.title,'brief-heading'));
      if(section.note)elements.push(block(section.note,'brief-copy'));
      elements.push(table(section));
    }
    elements.push(block(report.footer,'brief-copy'));
    const style={text_size:{
      'brief-heading':{default:'heading',pc:'heading-3',mobile:'heading'},
      'brief-copy':{default:'normal',pc:'normal',mobile:'normal'}
    }};
    return {schema:'2.0',config:{width_mode:'fill',style,summary:{content:report.title}},
      header:{template:'blue',title:text(report.title)},body:{elements}};
  }
  // 多维表格的文本字段在不同终端也可能折行，每行保留字段名，不用空格补齐。
  function archive(report){
    validate(report);
    const lines=[report.title,report.source];
    for(const {title,note,columns,rows} of report.tables){
      lines.push('',title);
      if(note)lines.push(note);
      for(const row of rows)lines.push(row.map((value,i)=>columns.length===2?value:columns[i]+' '+value).join(' · '));
    }
    return [...lines,'',report.footer].join('\n');
  }
  function prepare(s,{includeOther=true}={}){
    const b=S.brief(s);
    const streets=s.complete&&!s.street&&s.role==='管理层'?['南街','北街'].map(street=>{
      const items=s.items.filter(x=>x.street===street);
      return {street,items,renew:items.filter(x=>x.renewal),rent:items.filter(x=>x.rentBalance>0)};
    }):[];
    const tables=b.tables.map(t=>{
      const columns=[...t.columns],rows=t.rows.map(r=>[...r]);
      let note=t.note;
      // 同日到期只写一次；不同到期日和报价状态仍随各自铺位显示。
      const expiry=columns.indexOf('合同到期日');
      if(expiry>=0&&rows.every(r=>r[expiry]===rows[0][expiry])){
        note='合同到期日 '+rows[0][expiry];
        columns.splice(expiry,1);
        rows.forEach(r=>r.splice(expiry,1));
      }
      // 管理层收租表只显示待收租金，含费用的余额放在汇总；财务保留逐笔余额。
      const balance=columns.indexOf('账单余额');
      if(streets.length&&expiry>=0){
        note=[note,streets.map(a=>a.street+' '+a.renew.length+' 铺').join(' · ')+'，按到期日排序'].filter(Boolean).join('。');
      }
      if(streets.length&&columns.includes('未收租金')){
        const totals=streets.map(a=>a.street+' '+a.rent.length+' 铺 '+S.price(a.rent.reduce((n,x)=>n+x.rentBalance,0)));
        note=[note,totals.join(' · ')].filter(Boolean).join('。');
      }
      if(s.role==='管理层'&&columns.includes('未收租金')&&balance>=0){
        columns.splice(balance,1);
        rows.forEach(r=>r.splice(balance,1));
      }
      return {title:t.title+(t.amount?' · 合计 '+t.amount:''),note,columns,rows};
    });
    const metrics=b.metrics.filter(([label])=>!(label==='逾期金额'&&s.late===b.total&&b.total>0))
      .map(([label,value])=>label==='合同在租'&&s.role==='管理层'?['在租／总铺位',value+' 铺']:[label,value]);
    let note=b.empty;
    if(streets.length){
      const scope=streets.map(a=>a.street+' '+a.items.length+' 铺').join(' · ');
      note=[scope,b.empty].filter(Boolean).join('。');
      if(s.billing){
        const rents=streets.flatMap(a=>a.rent),both=rents.filter(x=>x.renewal).length;
        metrics.push(['本期账单已结清',s.items.filter(x=>x.balance===0).length+' 铺'],['待收租铺位',rents.length+' 铺']);
        if(both)note+='。续租和收租重叠 '+both+' 铺，去重后共 '+(s.expiring.length+rents.length-both)+' 铺。';
      }
    }
    if(b.total)metrics.push(['未收租金',S.price(b.rent)],['未收物业费及推广费',S.price(b.total-b.rent)],['未收款合计',S.price(b.total)]);
    tables.push({title:'经营汇总',note,columns:['经营指标','数值'],rows:metrics});
    if(includeOther&&b.followups.length)tables.push({title:'其他跟进',note:'',columns:['事项及铺位','商铺名','跟进事项'],rows:b.followups});
    const source=streets.length?'南北两街 · '+s.items.length+' 铺演示账套｜店名、承租人和金额均为合成示例，仅供演练。':b.source;
    const report={title:b.title,source,tables,footer:b.footer};
    // 留出封装和签名空间。优先保全续租、收租明细，再用剩余空间展示其他跟进。
    const fits=r=>bytes(card(r))<=19500;
    if(fits(report))return report;
    const excerpt=(primary,other)=>({...report,source:source+' · 明细节选，汇总按全部铺位计算。完整名单请下载本地草稿。',
      tables:tables.map(t=>{
        if(t.title==='经营汇总')return t;
        const ratio=t.title==='其他跟进'?other:primary;
        const rows=t.rows.slice(0,Math.max(1,Math.floor(t.rows.length*ratio)));
        return {...t,rows,note:[t.note,rows.length<t.rows.length?'展示 '+rows.length+' / '+t.rows.length+' 行':''].filter(Boolean).join(' · ')};
      })});
    const select=fits(excerpt(1,0))?ratio=>excerpt(1,ratio):ratio=>excerpt(ratio,0);
    let low=0,high=1;
    for(let i=0;i<10;i++){
      const mid=(low+high)/2;
      if(fits(select(mid)))low=mid;else high=mid;
    }
    return select(low);
  }
  const api={prepare,card,table,archive,numeric};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.FeishuReport=api;
})(globalThis);
