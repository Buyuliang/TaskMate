// pages/index/index.js
Page({
    data: {
      todos: [],          // 保存从云函数获取的代办事项
      todosByDate: [],    // 全量按日期分组的待办事项
      displayTodosByDate: [], // 当前视图下展示的待办事项
      userOpenid: '',     // 当前登录用户openid
      userInfo: null,     // 用户信息
      selectedDate: '',   // 选择要新增待办的日期 / 日视图日期
      selectedMonth: '',  // 月视图月份，格式 YYYY-MM
      viewMode: 'month',  // 视图模式：month/day
      viewModeOptions: ['月视图', '日视图'],
      statusOptions: ['未完成', '进行中', '已完成'],
      calendarWeekdays: ['一', '二', '三', '四', '五', '六', '日'],
      calendarDays: []
    },
  
    onLoad() {
      const today = new Date()
      this.setData({
        selectedDate: this.formatDate(today),
        selectedMonth: this.formatMonth(today),
        viewMode: 'month'
      })
      // 先登录获取 openid
      this.loginAndLoad()
    },

    onShow() {
      // 页面显示时重新加载数据
      if (this.data.userOpenid) {
        this.loadTodos()
      }
    },
  
    // 微信登录 + 获取 openid
    loginAndLoad() {
      // 先获取用户信息
      wx.getUserProfile({
        desc: '用于完善用户资料',
        success: (res) => {
          // 调用登录云函数，传入用户信息
          wx.cloud.callFunction({
            name: 'login_v2',
            data: { userInfo: res.userInfo },
            success: loginRes => {
              if (!loginRes.result || !loginRes.result.openid) {
                wx.showToast({ title: 'login云函数返回为空，请重新部署', icon: 'none' })
                return
              }
              const app = getApp()
              app.globalData.openid = loginRes.result.openid
              app.globalData.userInfo = loginRes.result.userInfo || null
              this.setData({ 
                userOpenid: loginRes.result.openid,
                userInfo: loginRes.result.userInfo || null
              })
              this.loadTodos()
            },
            fail: err => {
              wx.showToast({ title: '登录失败', icon: 'none' })
            }
          })
        },
        fail: (err) => {
          // 用户拒绝授权，使用基础登录
          wx.cloud.callFunction({
            name: 'login_v2',
            data: {},
            success: loginRes => {
              if (!loginRes.result || !loginRes.result.openid) {
                wx.showToast({ title: 'login云函数返回为空，请重新部署', icon: 'none' })
                return
              }
              const app = getApp()
              app.globalData.openid = loginRes.result.openid
              app.globalData.userInfo = loginRes.result.userInfo || null
              this.setData({ 
                userOpenid: loginRes.result.openid,
                userInfo: loginRes.result.userInfo || null
              })
              this.loadTodos()
            },
            fail: err => {
              wx.showToast({ title: '登录失败', icon: 'none' })
            }
          })
        }
      })
    },
  
    // 调用 task_api 云函数获取代办事项
    loadTodos() {
      wx.showLoading({ title: '加载中...' })
      wx.cloud.callFunction({
        name: 'task_api_main',
        data: { action: 'list' },
        success: res => {
          wx.hideLoading()
          if (!res.result) {
            wx.showToast({ title: 'task_api_main返回为空，请重新部署', icon: 'none' })
            return
          }
          if (res.result.success) {
            const todos = res.result.todos
            this.setData({ todos })
            // 按日期分组
            this.groupTodosByDate(todos)
          } else {
            wx.showToast({ title: res.result.message, icon: 'none' })
            if ((res.result.message || '').includes('没有权限')) {
              this.showSwitchUserGuide()
            }
          }
        },
        fail: err => {
          wx.hideLoading()
          wx.showToast({ title: '获取代办失败', icon: 'none' })
        }
      })
    },

    // 按日期分组待办事项
    groupTodosByDate(todos) {
      const grouped = {}
      
      todos.forEach(todo => {
        const status = this.normalizeStatus(todo)
        const statusIndex = this.getStatusIndex(status)
        todo.status = status
        todo.statusIndex = statusIndex

        // 获取日期字符串
        let dateStr = ''
        if (todo.dateStr) {
          dateStr = todo.dateStr
        } else if (todo.date) {
          // 如果是Date对象，转换为字符串
          const date = todo.date instanceof Date ? todo.date : new Date(todo.date)
          dateStr = this.formatDate(date)
        } else {
          dateStr = this.formatDate(new Date())
        }

        if (!grouped[dateStr]) {
          grouped[dateStr] = []
        }
        grouped[dateStr].push(todo)
      })

      // 转换为数组并按日期倒序排列
      const todosByDate = Object.keys(grouped)
        .sort((a, b) => b.localeCompare(a)) // 日期倒序
        .map(date => ({
          date: date,
          dateDisplay: this.formatDateDisplay(date),
          todos: grouped[date]
        }))

      this.setData({ todosByDate })
      this.applyViewFilter()
    },

    normalizeStatus(todo) {
      if (todo && typeof todo.status === 'string') {
        if (todo.status === 'todo' || todo.status === 'doing' || todo.status === 'done') {
          return todo.status
        }
      }
      return todo && todo.done ? 'done' : 'todo'
    },

    getStatusIndex(status) {
      if (status === 'doing') return 1
      if (status === 'done') return 2
      return 0
    },

    // 格式化日期为 YYYY-MM-DD
    formatDate(date) {
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    },

    // 格式化月份为 YYYY-MM
    formatMonth(date) {
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      return `${year}-${month}`
    },

    // 格式化日期显示（中文格式）
    formatDateDisplay(dateStr) {
      const date = new Date(dateStr)
      const today = new Date()
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)

      const todayStr = this.formatDate(today)
      const yesterdayStr = this.formatDate(yesterday)

      if (dateStr === todayStr) {
        return '今天'
      } else if (dateStr === yesterdayStr) {
        return '昨天'
      } else {
        const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
        const month = date.getMonth() + 1
        const day = date.getDate()
        const weekday = weekdays[date.getDay()]
        return `${month}月${day}日 ${weekday}`
      }
    },
  
    // 点击添加按钮
    addTodo() {
      const date = this.data.selectedDate || this.formatDate(new Date())
      wx.navigateTo({ url: `/pages/add/add?date=${date}` })
    },

    // 切换用户登录
    switchUserLogin() {
      wx.showModal({
        title: '切换用户登录',
        content: '请先在微信中切换账号，然后点击“确定”重新登录当前小程序。',
        confirmText: '重新登录',
        success: (res) => {
          if (!res.confirm) return
          const app = getApp()
          app.globalData.openid = null
          app.globalData.userInfo = null
          this.setData({
            userOpenid: '',
            userInfo: null,
            todos: [],
            todosByDate: [],
            displayTodosByDate: []
          })
          this.loginAndLoad()
        }
      })
    },

    showSwitchUserGuide() {
      wx.showModal({
        title: '当前账号无权限',
        content: '可点击右上角用户区的“切换登录”，在微信中切换账号后重新登录。',
        confirmText: '知道了',
        showCancel: false
      })
    },

    // 日历选择日期
    onDateChange(e) {
      this.setData({ selectedDate: e.detail.value })
      if (this.data.viewMode === 'day') {
        this.applyViewFilter()
      }
    },

    // 月份选择
    onMonthChange(e) {
      const selectedMonth = e.detail.value
      const nextDate = this.data.selectedDate && this.data.selectedDate.startsWith(selectedMonth)
        ? this.data.selectedDate
        : `${selectedMonth}-01`
      this.setData({
        selectedMonth,
        selectedDate: nextDate
      })
      if (this.data.viewMode === 'month') {
        this.applyViewFilter()
      }
    },

    // 视图模式切换
    onViewModeChange(e) {
      const index = Number(e.detail.value || 0)
      const viewMode = index === 0 ? 'month' : 'day'
      this.setData({ viewMode })
      this.applyViewFilter()
    },

    // 按视图模式过滤数据
    applyViewFilter() {
      const { todosByDate, viewMode, selectedDate, selectedMonth } = this.data
      let filtered = todosByDate

      if (viewMode === 'month') {
        // 月视图展示日历格子，下方仅展示选中日期的待办
        filtered = todosByDate.filter(group => group.date === selectedDate)
        this.buildCalendarDays(selectedMonth)
      } else {
        filtered = todosByDate.filter(group => group.date === selectedDate)
      }

      this.setData({ displayTodosByDate: filtered })
    },

    // 构建月历 6*7 网格（周一到周日）
    buildCalendarDays(monthStr) {
      if (!monthStr) return

      const [yearStr, monthStrOnly] = monthStr.split('-')
      const year = Number(yearStr)
      const month = Number(monthStrOnly)
      const firstDate = new Date(year, month - 1, 1)
      const daysInMonth = new Date(year, month, 0).getDate()
      const startWeekDay = (firstDate.getDay() + 6) % 7 // 转为周一=0

      const prevMonthDays = new Date(year, month - 1, 0).getDate()
      const todayStr = this.formatDate(new Date())
      const selectedDate = this.data.selectedDate
      const todoCountMap = this.getTodoCountMap()

      const days = []
      for (let i = 0; i < 42; i++) {
        let cellYear = year
        let cellMonth = month
        let dayNum = 0
        let inMonth = true

        if (i < startWeekDay) {
          inMonth = false
          dayNum = prevMonthDays - startWeekDay + i + 1
          if (month === 1) {
            cellYear = year - 1
            cellMonth = 12
          } else {
            cellMonth = month - 1
          }
        } else if (i >= startWeekDay + daysInMonth) {
          inMonth = false
          dayNum = i - (startWeekDay + daysInMonth) + 1
          if (month === 12) {
            cellYear = year + 1
            cellMonth = 1
          } else {
            cellMonth = month + 1
          }
        } else {
          dayNum = i - startWeekDay + 1
        }

        const dateStr = `${cellYear}-${String(cellMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
        days.push({
          day: dayNum,
          date: dateStr,
          inMonth,
          isToday: dateStr === todayStr,
          isSelected: dateStr === selectedDate,
          todoCount: todoCountMap[dateStr] || 0
        })
      }

      this.setData({ calendarDays: days })
    },

    getTodoCountMap() {
      const map = {}
      this.data.todosByDate.forEach(group => {
        map[group.date] = group.todos.length
      })
      return map
    },

    onCalendarDayTap(e) {
      const date = e.currentTarget.dataset.date
      const inMonth = !!e.currentTarget.dataset.inmonth
      if (!inMonth || !date) return
      this.setData({ selectedDate: date })
      this.applyViewFilter()
    },

    // 点击新增日志按钮（同addTodo）
    addLog() {
      this.addTodo()
    },
  
    // 手动切换状态
    onTodoStatusChange(e) {
      const id = e.currentTarget.dataset.id
      const oldStatus = e.currentTarget.dataset.status
      const statusIndex = Number(e.detail.value || 0)
      const statusMap = ['todo', 'doing', 'done']
      const status = statusMap[statusIndex] || 'todo'
      if (status === oldStatus) {
        return
      }

      wx.cloud.callFunction({
        name: 'task_api_main',
        data: { action: 'update', data: { id, status } },
        success: res => {
          if (res.result.success) {
            this.loadTodos()
          } else {
            wx.showToast({ title: res.result.message, icon: 'none' })
          }
        },
        fail: err => {
          wx.showToast({ title: '更新失败', icon: 'none' })
        }
      })
    },
  
    // 删除代办
    deleteTodo(e) {
      const id = e.currentTarget.dataset.id

      wx.showModal({
        title: '确认删除',
        content: '确定要删除这条待办事项吗？',
        success: (res) => {
          if (res.confirm) {
            wx.cloud.callFunction({
              name: 'task_api_main',
              data: { action: 'delete', data: { id } },
              success: res => {
                if (res.result.success) {
                  wx.showToast({ title: '删除成功', icon: 'success' })
                  this.loadTodos()
                } else {
                  wx.showToast({ title: res.result.message, icon: 'none' })
                }
              },
              fail: err => {
                wx.showToast({ title: '删除失败', icon: 'none' })
              }
            })
          }
        }
      })
    }
  })