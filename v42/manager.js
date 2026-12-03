(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  const number=new Intl.NumberFormat('th-TH',{maximumFractionDigits:2});
  const num=x=>typeof x==='number'&&Number.isFinite(x);
  const display=x=>num(x)?number.format(x):'—';
  const names={RM:'วัตถุดิบ (RM)',Stamping:'จ้างปั๊ม',Process:'กระบวนการ / ค่าแรง',Machine:'เครื่องจักร',Packing:'บรรจุภัณฑ์',Logistic:'ขนส่ง',OH:'OH โรงงาน',Management:'บริหาร',Other:'อื่น ๆ'};
  const levelNames={critical:'เร่งด่วน',warning:'ติดตาม',missing:'รอข้อมูล'};
  let data,call,session=0,reading=0,active='overview',pending,busy=false,lastKnown='',demo=false;
  function node(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;}
  function message(id,text,error=false){get(id).textContent=text;get(id).classList.toggle('error',error);}
  function metric(label,value,caption){
    const n=node('div',null,'metric');n.append(node('span',label,'metric-label'),node('strong',value,'metric-value'),node('span',caption,'caption'));return n;
  }
  function options(select,values,label){
    const prior=select.value;
    select.replaceChildren(new Option(label,''),...values.map(([key,text])=>new Option(text,key)));
    if(values.some(([key])=>key===prior))select.value=prior;
  }
  function dateOf(value){
    if(!value)return '';
    if(/^\d{4}-\d\d-\d\d$/.test(value))return value;
    const time=Date.parse(value);
    return Number.isFinite(time)?new Date(time+7*3600000).toISOString().slice(0,10):'';
  }
  function filterOrders(){
    const fg=get('filterFG').value,id=get('filterOrder').value,from=get('dateFrom').value,to=get('dateTo').value;
    return data.orders.filter(o=>{
      const day=dateOf(o.FirstProduction);
      return (!id||String(o.OrderNo)===id)&&(!fg||String(o.FG)===fg)&&(!from||day&&day>=from)&&(!to||day&&day<=to);
    });
  }
  function bars(target,rows,{signed=false,money=false}={}){
    const host=get(target);host.replaceChildren();
    if(!rows.length){host.append(node('p','ยังไม่มีข้อมูลตามเงื่อนไข','empty'));return;}
    const max=Math.max(1,...rows.map(r=>Math.abs(r.value)));
    for(const {label,value,color} of rows){
      const row=node('div',null,'bar-row'),head=node('div',null,'bar-head');
      head.append(node('span',label),node('strong',(money?'฿':'')+display(value)));
      const rail=node('div',null,signed?'rail diverging':'rail'),bar=node('div',null,'bar '+(value<0?'bad':color||''));
      const width=Math.abs(value)/max*(signed?50:100);
      bar.style.width=width+'%';bar.style.left=(signed?(value<0?50-width:50):0)+'%';rail.setAttribute('aria-hidden','true');
      rail.append(bar);row.append(head,rail);host.append(row);
    }
  }
  function alertsFor(orders,variances,ids){
    const result=[],trips=[];
    for(const o of orders)if(num(o.Profit)&&o.Profit<0)result.push({level:'critical',title:'ขาดทุน '+display(-o.Profit)+' บาท',item:o});
    for(const v of variances){
      if(!['แดง','เหลือง','เกินฐานศูนย์'].includes(v.Status))continue;
      result.push({level:v.Status==='เหลือง'?'warning':'critical',title:(names[v.Bucket]||v.Bucket)+' เกินแผน '+display(v.Difference)+' บาท'+(num(v.Percent)?' ('+display(v.Percent*100)+'%)':' · ฐานเสนอเป็นศูนย์'),item:v});
    }
    const missing=new Map();
    for(const issue of data.issues){
      if(!ids.has(String(issue.OrderNo)))continue;
      if(String(issue.Issue).startsWith('เวลาผลิตเกิน STD')){result.push({level:'warning',title:issue.Issue,item:issue});continue;}
      const k=String(issue.OrderNo);
      if(!missing.has(k))missing.set(k,{item:issue,items:new Set()});
      missing.get(k).items.add(names[issue.Issue]||issue.Issue);
    }
    for(const x of missing.values())result.push({level:'missing',title:'ตรวจข้อมูล '+[...x.items].join(', '),item:x.item});
    for(const trip of data.trips)if(trip.Rate!=='ยืนยันแล้ว')trips.push({level:num(trip.Freight)?'warning':'missing',title:num(trip.Freight)?'รอยืนยันค่ารถ '+display(trip.Freight)+' บาท':'รอกรอกค่ารถ',item:trip});
    const rank={critical:0,warning:1,missing:2};result.sort((a,b)=>rank[a.level]-rank[b.level]);
    return {result,trips};
  }
  function showAlerts(id,list){
    const host=get(id),level=get('severity').value;host.replaceChildren();
    for(const a of list.filter(x=>!level||x.level===level)){
      const row=node('div',null,'alert-item'),content=node('div',a.title);
      content.append(node('small',a.item.Trip?'Trip '+a.item.Trip:[a.item.OrderNo,a.item.FG].join(' · ')));
      row.append(node('span',levelNames[a.level],'pill '+a.level),content);host.append(row);
    }
    if(!host.childElementCount)host.append(node('p','ไม่มีรายการในเงื่อนไขนี้','empty'));
  }
  function render(){
    if(!data)return;
    const orders=filterOrders(),ids=new Set(orders.map(o=>String(o.OrderNo)));
    const complete=orders.filter(o=>num(o.Profit)),priced=orders.filter(o=>num(o.Sales)&&o.Shipped>0);
    const sum=(list,k)=>list.reduce((a,v)=>a+(num(v[k])?v[k]:0),0);
    const profit=sum(complete,'Profit'),base=sum(complete,'Sales'),variances=data.variances.filter(v=>ids.has(String(v.OrderNo)));
    get('metrics').replaceChildren(metric('กำไรตามยอดส่ง',complete.length?'฿'+display(profit):'—',complete.length+' Order ที่ต้นทุนครบ'),
      metric('ยอดขายจากการส่ง',priced.length?'฿'+display(sum(priced,'Sales')):'—',priced.length+' Order ที่มีราคาและยอดส่ง'),
      metric('อัตรากำไร',base?display(profit*100/base)+'%':'—','ถ่วงน้ำหนักตามยอดขายของ Order ที่ต้นทุนครบ'),
      metric('ส่งแล้วรอต้นทุน',String(orders.filter(o=>o.Shipped>0&&!num(o.Profit)).length),'จาก '+orders.length+' Order ที่เลือก'));
    const describe=o=>String(o.OrderNo)+' · '+o.FG;
    bars('profitChart',complete.sort((a,b)=>a.Profit-b.Profit).slice(0,8).map(o=>({label:describe(o),value:o.Profit})),{signed:true,money:true});
    const cost=new Map();for(const v of variances)if(num(v.Difference)&&v.Difference>0)cost.set(v.Bucket,(cost.get(v.Bucket)||0)+v.Difference);
    bars('varianceChart',[...cost].sort((a,b)=>b[1]-a[1]).map(([k,value])=>({label:names[k]||k,value,color:'warn'})),{money:true});
    bars('capacityChart',orders.filter(o=>num(o.CapacityPCSperRunHour)).sort((a,b)=>b.CapacityPCSperRunHour-a.CapacityPCSperRunHour).slice(0,8).map(o=>({label:describe(o),value:o.CapacityPCSperRunHour,color:'fg'})));
    bars('stockChart',orders.length?[['Good ขั้นสุดท้าย','Good','fg'],['แพ็คแล้ว','Packed','light'],['ส่งจริง','Shipped','']].map(([label,key,color])=>({label,value:sum(orders,key),color})):[]);
    const table=get('orderRows');table.replaceChildren();
    for(const o of orders){const tr=node('tr'),first=node('td',String(o.OrderNo));first.append(node('small',[o.FG,o.Model].filter(Boolean).join(' · ')));tr.append(first,node('td',o.ProductionStatus||'—'));
      for(const k of ['Good','Packed','Shipped','Sales','Profit'])tr.append(node('td',display(o[k]),k==='Profit'&&o[k]<0?'loss':''));
      tr.append(node('td',num(o.Margin)?display(o.Margin*100)+'%':'—'));table.append(tr);
    }
    const {result,trips}=alertsFor(orders,variances,ids);showAlerts('orderAlerts',result);showAlerts('tripAlerts',trips);
    get('alertCount').textContent=result.length+trips.length;get('alertCount').classList.toggle('attention',!!(result.length+trips.length));
  }
  function settings(){
    get('yellow').value=+(data.settings.yellow*100).toFixed(8);get('red').value=+(data.settings.red*100).toFixed(8);
    options(get('employee'),data.employees.map(e=>[e.id,e.id+' · '+e.name]),'เลือกพนักงาน');
    employeeChanged();
    window.managerQuote?.connect({call:p=>call(p),fgs:[...new Set(data.orders.map(o=>o.FG).filter(Boolean))]});
  }
  function employeeChanged(){const employee=data?.employees.find(e=>e.id===get('employee').value);get('rate').value=employee?.rate??'';}
  async function load(showStatus=true){
    const ticket=++reading,identity=session;
    const next=await call({action:'DASHBOARD'});
    if(ticket!==reading||session!==identity)return;
    data=next;
    options(get('filterOrder'),data.orders.map(o=>[String(o.OrderNo),String(o.OrderNo)+' · '+o.FG]),'ทุก Order');
    options(get('filterFG'),[...new Set(data.orders.map(o=>String(o.FG)))].sort().map(f=>[f,f]),'ทุก FG');
    settings();render();
    get('asOf').textContent='อ่านเมื่อ '+new Date(data.generatedAt).toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'});
    if(showStatus)message('notice','อ่านรายงานล่าสุดแล้ว');
  }
  function tab(name){
    active=name;
    for(const n of ['overview','alerts','settings'])get(n).hidden=n!==name;
    document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===name?'page':'false'));
    get('filters').hidden=name==='settings';if(data)render();
  }
  const auth=createTwthSession('manager',()=>get('endpoint').value);
  function clearSession(){
    ++session;++reading;call=null;data=null;pending=null;busy=false;lastKnown='';
    get('workspace').hidden=true;get('login').hidden=false;get('logout').hidden=true;get('password').value='';get('autoRead').checked=false;
    if(get('confirmation').open)get('confirmation').close();window.managerQuote?.disconnect();
    for(const id of ['orderRows','metrics','orderAlerts','tripAlerts','profitChart','varianceChart','stockChart','capacityChart','employee','rate','filterFG','filterOrder','asOf','notice']){
      const el=get(id);if(el.tagName==='INPUT')el.value='';else el.replaceChildren();
    }
    for(const id of ['dateFrom','dateTo','severity','red','yellow'])get(id).value='';
    message('loginStatus','');
  }
  async function login(isDemo){
    const controls=[get('loginForm').querySelector('button[type=submit]'),get('demo')];
    if(controls[0].disabled)return;
    controls.forEach(button=>button.disabled=true);
    const endpoint=get('endpoint').value.trim(),password=get('password').value;
    get('password').value='';
    const attempt=++session;demo=isDemo;
    call=demo?window.createManagerDemo():payload=>auth.call('MANAGER',payload);
    message('loginStatus','กำลังอ่านรายงาน…');
    try{
      if (!demo) await auth.login(get('username').value,password);
      if(attempt!==session)return;
      await load(false);if(attempt!==session)return;
      if(!demo){try{localStorage.setItem('twth-manager-endpoint',endpoint);}catch{}}
      get('password').value='';get('demoBanner').hidden=!demo;get('workspace').hidden=false;get('logout').hidden=false;get('login').hidden=true;tab('overview');
    }catch(e){if(attempt===session){auth.logout().catch(()=>{});clearSession();message('loginStatus',e.message,true);}}
    finally{controls.forEach(button=>button.disabled=false);}
  }
  function confirm(title,body,command){
    if(busy||!call)return;
    // Preserve the request ID when retrying the identical, unacknowledged command.
    const signature=JSON.stringify(command);
    if(!pending||lastKnown!==signature){pending={...command,id:crypto.randomUUID()};lastKnown=signature;}
    get('confirmTitle').textContent=title;get('confirmBody').textContent=body;get('confirmation').showModal();
  }
  async function save(){
    if(busy||!pending)return;busy=true;
    const command=pending,identity=session,previous=active;
    get('confirmAction').disabled=true;get('cancelAction').disabled=true;
    try{
      const saved=await call(command);if(identity!==session)return;
      pending=null;lastKnown='';get('confirmation').close();
      await load(false);if(identity!==session)return;tab(previous);
      message('notice',command.action==='SAVE_WAGE'?'บันทึกอัตราค่าแรงแล้ว กดคำนวณย้อนหลังเมื่อต้องการปรับยอดใน Summary':saved.reportFresh?'บันทึกและอัปเดตรายงานแล้ว':'บันทึกแล้ว กรุณากดอัปเดตรายงานในชีต');
    }catch(e){if(identity===session){if(get('confirmation').open)get('confirmation').close();message('notice',e.message,true);}}
    finally{busy=false;get('confirmAction').disabled=false;get('cancelAction').disabled=false;}
  }
  async function manualLoad(){
    if(!call||busy)return;
    const identity=session;
    try{await load();}catch(e){if(identity===session)message('notice',e.message,true);}
  }
  get('testConnection').onclick=async()=>{
    try{message('loginStatus',await auth.test());}
    catch(error){message('loginStatus',error.message,true);}
  };
  get('loginForm').onsubmit=e=>{e.preventDefault();login(false);};
  get('demo').onclick=()=>login(true);get('logout').onclick=()=>{auth.logout().catch(()=>{});clearSession();};get('refreshData').onclick=manualLoad;
  get('clearFilters').onclick=()=>{for(const id of ['filterOrder','filterFG','dateFrom','dateTo'])get(id).value='';render();};
  for(const id of ['filterOrder','filterFG','dateFrom','dateTo','severity'])get(id).onchange=()=>{
    const invalid=get('dateFrom').value&&get('dateTo').value&&get('dateFrom').value>get('dateTo').value;
    message('notice',invalid?'วันที่สิ้นสุดต้องเท่ากับหรือหลังวันที่เริ่มต้น':'',!!invalid);render();};
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
  get('employee').onchange=employeeChanged;
  get('thresholdForm').onsubmit=e=>{e.preventDefault();const yellow=Number(get('yellow').value)/100,red=Number(get('red').value)/100;
    if(!(red>yellow&&yellow>=0)){message('notice','เกณฑ์แดงต้องสูงกว่าเกณฑ์เหลือง',true);return;}
    confirm('บันทึกเกณฑ์แจ้งเตือน','เหลืองเมื่อเกิน '+display(yellow*100)+'% · แดงเมื่อเกิน '+display(red*100)+'%',{action:'SAVE_THRESHOLDS',expected:{...data.settings},yellow,red});};
  get('wageForm').onsubmit=e=>{e.preventDefault();const employee=data.employees.find(x=>x.id===get('employee').value);if(!employee)return;
    const rate=Number(get('rate').value);
    confirm('บันทึกอัตราค่าแรง',employee.id+' · '+employee.name+'\n'+display(employee.rate)+' → '+display(rate)+' บาท/ชั่วโมง',{action:'SAVE_WAGE',employeeId:employee.id,expectedRate:employee.rate,rate});};
  get('refreshLabor').onclick=()=>confirm('คำนวณค่าแรงย้อนหลัง','คำนวณ LaborCost ของรอบงานจาก Events ด้วยอัตราค่าแรงปัจจุบัน และปรับรายงานต้นทุนของ Order ที่เกี่ยวข้อง',{action:'REFRESH_LABOR'});
  get('confirmAction').onclick=save;get('cancelAction').onclick=()=>get('confirmation').close();
  get('confirmation').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  window.addEventListener('twth-quote-updated',manualLoad);
  setInterval(()=>{if(call&&get('autoRead').checked&&active!=='settings'&&!document.hidden)manualLoad();},120000);
  try{get('endpoint').value=localStorage.getItem('twth-manager-endpoint')||"https://script.google.com/macros/s/AKfycbzd3whD27gGbOVTQo5y5KDCj6jRpjcgHG4ltDorOS97TAbald2TijJ5XzOt5jLaKRgkig/exec";}catch{}
  if(location.hash==='#demo')login(true);
})();
