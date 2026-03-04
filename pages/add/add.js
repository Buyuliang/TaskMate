// pages/add/add.js
Page({
    data: {
      title: '',
      userOpenid: '',
      selectedDate: '',
      statusOptions: ['未完成', '进行中', '已完成'],
      statusValueMap: ['todo', 'doing', 'done'],
      selectedStatusIndex: 0
    },
    
    onLoad(options) {
      const defaultDate = options && options.date ? options.date : this.getTodayStr()

      // 获取用户openid
      const app = getApp()
      const cachedOpenid = app && app.globalData && app.globalData.openid ? app.globalData.openid : ''
      this.setData({
        userOpenid: cachedOpenid,
        selectedDate: defaultDate
      })
      
      // 如果没有openid，尝试登录
      if (!this.data.userOpenid) {
        wx.cloud.callFunction({
          name: 'login_v2',
          data: {},
          success: res => {
            if (res.result && res.result.openid) {
              this.setData({ userOpenid: res.result.openid })
              app.globalData.openid = res.result.openid
            } else {
              wx.showToast({
                title: 'login云函数返回为空，请重新部署',
                icon: 'none',
                duration: 2500
              })
            }
          },
          fail: err => {
            console.error('登录失败:', err)
            wx.showToast({ 
              title: '登录失败，请重试', 
              icon: 'none',
              duration: 2000
            })
          }
        })
      }
    },
    
    inputChange(e) {
      this.setData({ title: e.detail.value });
    },

    onDateChange(e) {
      this.setData({ selectedDate: e.detail.value })
    },

    onStatusChange(e) {
      this.setData({ selectedStatusIndex: Number(e.detail.value || 0) })
    },

    getTodayStr() {
      const now = new Date()
      const year = now.getFullYear()
      const month = String(now.getMonth() + 1).padStart(2, '0')
      const day = String(now.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    },
    
    // 添加待办事项
    addTodo() {
      const title = this.data.title.trim()
      const selectedDate = this.data.selectedDate || this.getTodayStr()
      const selectedStatus = this.data.statusValueMap[this.data.selectedStatusIndex] || 'todo'
      if (!title) {
        wx.showToast({ title: '请输入待办内容', icon: 'none' })
        return
      }

      wx.showLoading({ title: '添加中...' })
      
      wx.cloud.callFunction({
        name: 'task_api_main',
        data: {
          action: 'add',
          data: {
            title: title,
            dateStr: selectedDate,
            status: selectedStatus
          }
        },
        success: res => {
          wx.hideLoading()
          console.log('添加待办响应:', res)
          if (!res.result) {
            wx.showToast({
              title: 'task_api_main返回为空，请重新部署',
              icon: 'none',
              duration: 2500
            })
            return
          }
          if (res.result && res.result.success) {
            wx.showToast({ title: '添加成功', icon: 'success' })
            // 清空输入框
            this.setData({ title: '' })
            // 延迟返回，让用户看到成功提示
            setTimeout(() => {
              wx.navigateBack()
            }, 1000)
          } else {
            const errorMsg = res.result?.message || res.errMsg || '添加失败，请检查权限设置'
            wx.showToast({ title: errorMsg, icon: 'none', duration: 3000 })
            if (res.result && res.result.code === 'NO_PERMISSION') {
              const openid = res.result.openid || this.data.userOpenid || '未知'
              wx.showModal({
                title: '当前账号无权限',
                content: `请在数据库 users 集合把该账号设为共享用户（is_shared=true）\nopenid: ${openid}`,
                confirmText: '复制openid',
                cancelText: '知道了',
                success: (modalRes) => {
                  if (modalRes.confirm && openid && openid !== '未知') {
                    wx.setClipboardData({
                      data: openid,
                      success: () => {
                        wx.showToast({ title: 'openid已复制', icon: 'none' })
                      }
                    })
                  }
                }
              })
            }
            console.error('添加待办失败:', res)
          }
        },
        fail: err => {
          wx.hideLoading()
          console.error('添加待办请求失败:', err)
          let errorMsg = '添加失败'
          if (err.errMsg) {
            if (err.errMsg.includes('permission')) {
              errorMsg = '权限不足，请联系管理员设置您为共享用户'
            } else if (err.errMsg.includes('network')) {
              errorMsg = '网络错误，请检查网络连接'
            } else {
              errorMsg = err.errMsg
            }
          }
          wx.showToast({ title: errorMsg, icon: 'none', duration: 3000 })
        }
      })
    }
  });