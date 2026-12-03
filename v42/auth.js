window.createTwthSession = (method, readEndpoint) => {
  let active;
  const endpoint = () => readEndpoint().trim();

  return {
    test: async () => {
      const result = await twthCall(endpoint(),method,'','PING',{});
      if (result?.version !== '4.2') throw Error('ตรวจว่า URL /exec เป็น Apps Script รุ่น 4.2');
      return 'เชื่อมต่อ Google Sheets สำเร็จ · V'+result.version;
    },
    login: async (username,password) => {
      const url = endpoint();
      const result = await twthCall(url,method,'','LOGIN',{username,password});
      if (endpoint() !== url) throw Error('URL เปลี่ยนระหว่างเข้าสู่ระบบ กรุณาลองใหม่');
      active = {url,token:result.token};
      return result;
    },
    call(action,payload) {
      if (!active || active.url !== endpoint()) return Promise.reject(Error('LOGIN_REQUIRED: กรุณาเข้าสู่ระบบ'));
      return twthCall(active.url,method,active.token,action,payload);
    },
    async logout() {
      const previous = active;
      active = undefined;
      if (previous) await twthCall(previous.url,method,previous.token,'LOGOUT',{});
    },
    signedIn: () => !!active && active.url === endpoint()
  };
};
