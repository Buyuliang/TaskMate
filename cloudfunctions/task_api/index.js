const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const todosCollection = db.collection('todos')
const usersCollection = db.collection('users')

async function getSharedUserOpenids() {
  try {
    const result = await usersCollection.where({ is_shared: true }).get()
    return result.data.map((user) => user.openid)
  } catch (err) {
    console.error('获取共享用户列表失败:', err)
    return []
  }
}

async function checkUser(openid) {
  // 需求变更：所有登录用户都有权限
  return !!openid
}

exports.main = async (event) => {
  try {
    const wxContext = cloud.getWXContext()
    const openid = wxContext.OPENID

    if (!openid) {
      return { success: false, message: '无法获取用户身份信息，请重新登录' }
    }

    const isAuthorized = await checkUser(openid)
    if (!isAuthorized) {
      return { success: false, message: '您没有权限访问，请联系管理员添加您为共享用户' }
    }

    const action = event && event.action
    const data = event && event.data
    if (!action) {
      return { success: false, message: '缺少action参数' }
    }

    switch (action) {
      case '__ping__': {
        return {
          success: true,
          message: 'task_api alive',
          version: '2026-03-03-v1'
        }
      }
      case 'list': {
        const res = await todosCollection
          .orderBy('date', 'desc')
          .get()
        return { success: true, todos: res.data }
      }
      case 'add': {
        if (!data || !data.title || !data.title.trim()) {
          return { success: false, message: '待办内容不能为空' }
        }
        const now = new Date()
        const validDateStr = typeof data.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dateStr)
          ? data.dateStr
          : formatDate(now)
        const targetDate = new Date(`${validDateStr}T12:00:00`)
        const result = await todosCollection.add({
          data: {
            owner: openid,
            title: data.title.trim(),
            done: false,
            date: targetDate,
            dateStr: validDateStr
          }
        })
        return { success: true, id: result._id }
      }
      case 'update': {
        await todosCollection.doc(data.id).update({ data: { done: data.done } })
        return { success: true }
      }
      case 'delete': {
        const todo = await todosCollection.doc(data.id).get()
        if (todo.data && todo.data.owner === openid) {
          await todosCollection.doc(data.id).remove()
          return { success: true }
        }
        return { success: false, message: '只能删除自己的待办事项' }
      }
      default:
        return { success: false, message: `Unknown action: ${action}` }
    }
  } catch (err) {
    console.error('task_api 云函数执行错误:', err)
    return {
      success: false,
      message: err.message || '云函数执行失败，请稍后重试'
    }
  }
}

function formatDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
