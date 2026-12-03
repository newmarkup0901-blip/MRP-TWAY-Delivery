// Local example factory, freshly created each time the user enters demo mode.
window.createManagerDemo=function(){
  const date='2026-11-25', prices=new Map(), settings={yellow:.03,red:.1};
  const employees=[{id:'DEMO-01',name:'พนักงานตัวอย่าง',rate:60}];
  let laborRate=60;
  const example=[
    ['A101','FG-DEMO-A',180,150,120,210,95,70,12],
    ['A102','FG-DEMO-B',100,100,80,160,75,83,9],
    ['A103','FG-DEMO-C',140,120,100,255,140,null,16],
    ['A104','FG-DEMO-A',90,70,60,140,95,79,8],
    ['A105','FG-DEMO-D',80,64,48,220,160,110,10]
  ];
  const fields=['Sale','RM','Stamping','Process','Machine','Packing','Logistic','OH','Management','Other'];
  example.forEach(([,fg,,,,,sale])=>prices.set(fg,[{effective:'2026-11-01',amounts:Object.fromEntries(fields.map(k=>[k,k==='Sale'?sale:null]))}]));
  function snapshot(){
    const variances=[],issues=[];
    const orders=example.map(([id,FG,Good,Packed,Shipped,RunMinutes,baseSale,unitCost,hours])=>{
      const OrderNo='DEMO-'+id, Model=FG.slice(-1);
      const quoted=prices.get(FG).find(v=>v.effective<=date)?.amounts||{};
      const Sales=(quoted.Sale??baseSale)*Shipped;
      const Cost=unitCost===null?null:unitCost*Shipped+(laborRate-60)*hours*Shipped/Good;
      const Profit=Cost===null?null:Sales-Cost;
      for(const [Bucket,perPlan,perUsed] of [['RM',30,id==='A102'?34:29],['Process',10,laborRate*hours/Good],['Logistic',4,id==='A103'?null:id==='A102'?7:4.2]]){
        const QuotedTHB=(quoted[Bucket]??perPlan)*Shipped,UsedTHB=perUsed==null?null:perUsed*Shipped;
        const Difference=UsedTHB==null?null:UsedTHB-QuotedTHB,Percent=QuotedTHB?Difference/QuotedTHB:null;
        variances.push({OrderNo,FG,Bucket,QuotedTHB,UsedTHB,Difference,Percent,Status:Difference==null?'ข้อมูลไม่ครบ':Difference<=0?'เขียว':Percent==null?'เกินฐานศูนย์':Percent>settings.red?'แดง':Percent>settings.yellow?'เหลือง':'เขียว'});
      }
      if(Cost==null)issues.push({OrderNo,FG,Issue:'Logistic'});
      return {OrderNo,FG,Model,Good,Packed,Shipped,Sales,Cost,Profit,Margin:Profit==null?null:Profit/Sales,RunMinutes,
        CapacityPCSperRunHour:Good*60/RunMinutes,FirstProduction:date,Missing:Cost==null?'Logistic':'',ProductionStatus:'จบรอบ',CurrentLabor:laborRate*hours};
    });
    return {generatedAt:new Date().toISOString(),orders,variances,issues,trips:[{Trip:'DEMO-T03',Stage:'DEPART',Rate:'รอข้อมูล',Freight:null}],
      packing:orders.map(({OrderNo,FG,Good,Packed,Shipped})=>({OrderNo,FG,Good,Packed,Shipped})),employees,settings};
  }
  return async p=>{
    if(p.action==='DASHBOARD')return structuredClone(snapshot());
    if(p.action==='QUOTE_HISTORY'){const versions=prices.get(p.fg)||[];return structuredClone({fg:p.fg,versions,count:versions.length,undated:0,duplicate:false,token:String(versions.length)});}
    if(p.action==='ADD_QUOTE'){const versions=prices.get(p.fg);if(!versions||p.effective<=versions[0].effective)throw Error('ตรวจวันที่มีผล');versions.unshift({effective:p.effective,amounts:p.amounts});}
    else if(p.action==='SAVE_THRESHOLDS')Object.assign(settings,{yellow:p.yellow,red:p.red});
    else if(p.action==='SAVE_WAGE')employees[0].rate=p.rate;
    else if(p.action==='REFRESH_LABOR')laborRate=employees[0].rate;
    else throw Error('ไม่พบคำสั่ง');
    return {saved:true,reportFresh:p.action!=='SAVE_WAGE'};
  };
};
