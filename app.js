App({
    globalData: {
      openid: null,
      userInfo: null
    },
    onLaunch() {
      wx.cloud.init({
        env: 'cloud1-9gxlraac2bef9edb',
        traceUser: true,
      })
      // 初始化时尝试登录（不强制获取用户信息）
      // 注意：如果云函数未部署，这里会失败，但不影响后续使用
      wx.cloud.callFunction({
        name: 'login_v2',
        data: {},
        success: res => {
          if (res.result) {
            this.globalData.openid = res.result.openid
            this.globalData.userInfo = res.result.userInfo
          }
        },
        fail: err => {
          // 云函数未部署时的错误，不影响使用，会在页面加载时重新尝试
          console.warn('初始化登录失败（可能云函数未部署）:', err.errMsg || err.message)
        }
      })
    }
  })