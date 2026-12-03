(() => {
  let connection;
  const calls=new Map();
  const invalidEndpoint='คัดลอก Web app URL ที่ลงท้าย /exec จาก Apps Script → Deploy → Manage deployments';
  function deploymentURL(input){
    let endpoint;
    try{endpoint=new URL(input);}catch{throw Error(invalidEndpoint);}
    if(endpoint.hostname==='docs.google.com'&&endpoint.pathname.startsWith('/spreadsheets/')){
      throw Error('ลิงก์นี้เปิด Google Sheets ช่องนี้ต้องใช้ Web app URL จาก Apps Script → Deploy → Manage deployments ที่ลงท้าย /exec');
    }
    const path=/^\/(?:a\/macros\/[a-z\d.-]+|macros)(?:\/u\/\d+)?\/s\/[\w-]+\/exec\/?$/i;
    if(endpoint.origin!=='https://script.google.com'||endpoint.username||endpoint.password||!path.test(endpoint.pathname))throw Error(invalidEndpoint);
    const account=endpoint.searchParams.get('authuser');
    endpoint.pathname=endpoint.pathname.replace(/\/$/,'');
    endpoint.search='';endpoint.hash='';
    if(account&&/^\d+$/.test(account))endpoint.searchParams.set('authuser',account);
    return endpoint;
  }
  window.twthCall=async function(input,method,token,action,payload){
    const endpoint=deploymentURL(input),url=endpoint.href;
    if(!/^https:\/\/[a-z0-9-]+\.github\.io$/.test(location.origin))throw Error('เปิดหน้าแอปผ่าน HTTPS ของ GitHub Pages เพื่อใช้ข้อมูลจริง (github.io)');
    if(connection?.url!==url){
      connection?.frame.remove();
      const frame=document.createElement('iframe'),nonce=crypto.randomUUID();
      const current={url,frame,nonce};
      current.ready=new Promise((resolve,reject)=>{
        current.resolve=resolve;
        current.timer=setTimeout(()=>{if(!current.source){if(connection===current)connection=null;frame.remove();reject(Error('Apps Script ยังไม่ตอบ ให้เปิด URL /exec ในแท็บใหม่ด้วยบัญชีที่มีสิทธิ์ แล้วตรวจว่าได้ Deploy เวอร์ชันที่มี Bridge และเบราว์เซอร์อนุญาตให้เชื่อมกับ Google'));}},30000);
      });
      connection=current;
      frame.hidden=true;
      for(const [k,v] of Object.entries({app:'bridge',origin:location.origin,nonce}))endpoint.searchParams.set(k,v);
      frame.src=endpoint.href;
      document.body.append(frame);
    }
    const current=connection;
    await current.ready;
    return new Promise((resolve,reject)=>{
      const id=crypto.randomUUID();
      const timer=setTimeout(()=>{calls.delete(id);reject(Error('หมดเวลารอยืนยัน ตรวจรายการค้างแล้วส่งซ้ำ'));},45000);
      calls.set(id,{current,resolve,reject,timer});
      current.source.postMessage({type:'call',nonce:current.nonce,id,method,token,action,payload},current.origin);
    });
  };
  addEventListener('message',e=>{
    const m=e.data;
    if(!m||!/^https:\/\/(?:[a-z0-9-]+\.)?googleusercontent\.com$/.test(e.origin))return;
    if(m.type==='ready'&&connection&&m.nonce===connection.nonce&&!connection.source){
      clearTimeout(connection.timer);Object.assign(connection,{source:e.source,origin:e.origin});connection.resolve();
    }
    const pending=calls.get(m.id);
    if(m.type!=='reply'||!pending||e.source!==pending.current.source||e.origin!==pending.current.origin||m.nonce!==pending.current.nonce)return;
    calls.delete(m.id);clearTimeout(pending.timer);
    if(m.ok)pending.resolve(m.data);else pending.reject(Error(m.data));
  });
})();
