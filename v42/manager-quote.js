(() => {
  'use strict';
  const labels = {Sale:'ราคาขาย', RM:'วัตถุดิบ', Stamping:'จ้างปั๊ม', Process:'กระบวนการ / ค่าแรง', Machine:'เครื่องจักร',
    Packing:'บรรจุภัณฑ์', Logistic:'ขนส่ง', OH:'ค่าใช้จ่ายโรงงาน (OH)', Management:'บริหาร', Other:'อื่น ๆ'};
  let api, root, version, seq=0;
  const find = name => root.querySelector('[data-quote="'+name+'"]');
  const fmt = value => value == null ? 'รอข้อมูล' : Number(value).toLocaleString('th-TH',{maximumFractionDigits:5});
  function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
  function status(message){find('status').textContent=message;}
  function init() {
    root=document.getElementById('quoteEditor');
    if (!root) return;
    root.innerHTML=`<details class="quote-box"><summary>ราคาเสนอขายและต้นทุนตาม FG</summary>
      <div class="quote-panel"><label>FG Code <select data-quote="fg"><option value="">เลือก FG</option></select></label>
      <p data-quote="status" role="status"></p><div data-quote="content" hidden>
      <p data-quote="history"></p><form data-quote="form"><h3>เพิ่มราคาที่มีผลรอบใหม่</h3>
      <label>วันที่มีผล <input type="date" required data-quote="date"></label>
      <p>กรอกเป็นบาทต่อ FG สำเร็จ 1 ชิ้น ช่องต้นทุนที่ยังไม่มีข้อมูลให้เว้นว่าง</p>
      <div class="quote-grid" data-quote="fields"></div>
      <button type="submit">ตรวจราคาก่อนบันทึก</button></form>
      <div data-quote="review" hidden><p data-quote="preview"></p><button type="button" data-quote="confirm">ยืนยันเพิ่มเวอร์ชันราคา</button>
      <button type="button" data-quote="cancel">กลับไปแก้ไข</button></div></div></div></details>`;
    for (const [key,title] of Object.entries(labels)) {
      const label=element('label',title),input=document.createElement('input');
      input.type='number';input.step='any';input.min='0';input.max='10000000000';input.name=key;input.required=key==='Sale';
      label.append(input);find('fields').append(label);
    }
    find('fg').onchange=loadHistory;
    find('form').onsubmit=review;
    find('confirm').onclick=save;
    find('cancel').onclick=()=>{find('review').hidden=true;find('form').hidden=false;};
    const styles=document.createElement('style');
    styles.textContent='#quoteEditor .quote-box{margin:16px 0;padding:16px;border:1px solid #cad8da;border-radius:12px}#quoteEditor summary{cursor:pointer;font-weight:650}#quoteEditor .quote-panel{padding-top:14px}#quoteEditor label{display:grid;gap:5px}#quoteEditor .quote-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:14px}#quoteEditor input,#quoteEditor select{padding:9px;border:1px solid #afc2c6;border-radius:6px;width:100%;box-sizing:border-box}#quoteEditor button{cursor:pointer;padding:9px 14px;margin:4px 4px 4px 0}#quoteEditor [hidden]{display:none!important}#quoteEditor [data-quote=preview]{white-space:pre-line}';
    root.append(styles);
  }
  async function loadHistory(){
    const fg=find('fg').value, ticket=++seq;
    version=null;find('content').hidden=true;find('review').hidden=true;find('form').hidden=false;
    if (!fg){status('');return;}
    try{
      status('กำลังอ่านประวัติราคา');
      const result=await api({action:'QUOTE_HISTORY',fg});
      if(ticket!==seq)return;
      version=result;
      const latest=result.versions[0];
      find('history').textContent=latest
        ? 'ราคาล่าสุด '+fmt(latest.amounts.Sale)+' บาท/ชิ้น · มีผล '+latest.effective+' · รวม '+result.count+' เวอร์ชัน'
        : 'ยังไม่มีเวอร์ชันราคาที่ระบุวันที่มีผล';
      for(const k of Object.keys(labels))find('form').elements[k].value=latest?.amounts[k]??'';
      find('date').value='';find('content').hidden=result.duplicate;
      status(result.duplicate?'พบราคาซ้ำวัน กรุณาตรวจ Cost_Rates':result.undated?'พบ '+result.undated+' แถวที่ยังไม่มีวันที่มีผล':'');
    }catch(error){if(ticket===seq)status(error.message);}
  }
  function amounts(){
    return Object.fromEntries(Object.keys(labels).map(k=>{
      const str=find('form').elements[k].value;
      return [k,str===''?null:Number(str)];
    }));
  }
  function review(event){
    event.preventDefault();if(!version)return;
    const latest=version.versions[0],date=find('date').value,values=amounts();
    if(latest&&date<=latest.effective){status('เลือกวันที่หลัง '+latest.effective);return;}
    const changes=Object.keys(labels).filter(k=>!latest||latest.amounts[k]!==values[k]);
    find('preview').textContent=[version.fg+' · ราคาใหม่มีผล '+date,
      ...changes.map(k=>labels[k]+'  '+fmt(latest?.amounts[k])+' → '+fmt(values[k])+' บาท/ชิ้น'),
      'รายงานของ Order ที่เริ่มตั้งแต่วันที่มีผลจะใช้ราคาชุดนี้'].join('\n');
    find('review').hidden=false;find('form').hidden=true;status('');
  }
  async function save(){
    const ticket=seq;if(!version)return;
    find('confirm').disabled=true;find('fg').disabled=true;find('cancel').disabled=true;status('กำลังบันทึกราคา');
    try{
      const result=await api({action:'ADD_QUOTE',fg:version.fg,effective:find('date').value,amounts:amounts(),token:version.token});
      if(ticket!==seq)return;
      await loadHistory();
      if(!root)return;
      status(result.reportFresh?'บันทึกเวอร์ชันราคาและคำนวณรายงานแล้ว':'บันทึกราคาแล้ว โปรดกดอัปเดตรายงานในชีต');
      window.dispatchEvent(new Event('twth-quote-updated'));
    }catch(error){if(ticket===seq)status(error.message+' • เลือก FG อีกครั้งเมื่อต้องการอ่านราคาล่าสุด');}
    finally{if(root){find('confirm').disabled=false;find('fg').disabled=false;find('cancel').disabled=false;}}
  }
  window.managerQuote={
    connect({call,fgs}){
      api=call;if(!root)init();if(!root)return;
      const select=find('fg'),old=select.value;
      const list=Array.from(new Set(fgs.map(String).filter(Boolean))).sort();
      if (JSON.stringify(Array.from(select.options).slice(1).map(x=>x.value))===JSON.stringify(list))return;
      select.replaceChildren(new Option('เลือก FG',''),...list.map(f=>new Option(f,f)));
      select.value=old;if(!select.value){version=null;find('content').hidden=true;}
    },
    disconnect(){seq++;version=null;api=null;if(root)root.replaceChildren();root=null;}
  };
})();
