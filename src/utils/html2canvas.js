(function (){
  setTimeout(() => {
    try {
      const element = document.querySelector('#root');
      html2canvas(element, {
        useCORS: true,
        x: 0,
        y: 0,
        width: window.innerWidth,
        height: window.innerHeight,
        scale: 2,
      }).then((canvas) => {
        const base64 = canvas.toDataURL('image/png');
        const data = { type: 'snapshot', data: base64, width: window.innerWidth, height: window.innerHeight };
        if (typeof wx !== 'undefined' && wx.miniProgram) {
          wx.miniProgram.postMessage({ data });
          console.info('success: 与小程序通信成功');
        } else {
          console.warn('错误: 不在小程序Webview环境中');
        }
      });
    } catch (e) {
      console.error('错误: - ' + e.message);
    }
  }, 3000);
})()
