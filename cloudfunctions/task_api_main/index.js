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
      return {
        success: false,
        code: 'NO_PERMISSION',
        openid,
        message: '您没有权限访问，请联系管理员添加您为共享用户'
      }
    }

    const action = event && event.action
    const data = event && event.data
    if (!action) {
      return { success: false, message: '缺少action参数' }
    }

    switch (action) {
      case '__ping__':
        return { success: true, message: 'task_api_main alive', version: '2026-03-03-v1' }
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
        const status = normalizeStatus(data && data.status)
        const now = new Date()
        const validDateStr = typeof data.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dateStr)
          ? data.dateStr
          : formatDate(now)
        const targetDate = new Date(`${validDateStr}T12:00:00`)
        const result = await todosCollection.add({
          data: {
            owner: openid,
            title: data.title.trim(),
            status,
            date: targetDate,
            dateStr: validDateStr
          }
        })
        return { success: true, id: result._id }
      }
      case 'update': {
        if (!data || !data.id) {
          return { success: false, message: '缺少待办ID' }
        }
        const updateData = {}
        if (typeof data.status === 'string') {
          const status = normalizeStatus(data.status)
          updateData.status = status
        } else if (typeof data.done === 'boolean') {
          updateData.status = data.done ? 'done' : 'todo'
        }

        if (!Object.keys(updateData).length) {
          return { success: false, message: '缺少可更新字段' }
        }

        const current = await todosCollection.doc(data.id).get()
        if (!current || !current.data) {
          return { success: false, message: '待办不存在或已被删除' }
        }
        const currentStatus = normalizeStatus(current.data.status || (current.data.done ? 'done' : 'todo'))
        if (updateData.status === currentStatus) {
          return { success: true, skipped: true }
        }

        await todosCollection.doc(data.id).update({ data: updateData })
        return { success: true }
      }
      case 'delete': {
        if (!data || !data.id) {
          return { success: false, message: '缺少待办ID' }
        }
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
    console.error('task_api_main 云函数执行错误:', err)
    if (isDuplicateKeyError(err)) {
      return {
        success: false,
        code: 'DUPLICATE_KEY',
        message: '写入重复数据：请检查 todos 集合唯一索引（建议取消 status/done 的唯一约束），或先清理重复数据后重试'
      }
    }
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

function normalizeStatus(status) {
  if (status === 'todo' || status === 'doing' || status === 'done') {
    return status
  }
  return 'todo'
}

function isDuplicateKeyError(err) {
  if (!err) return false
  const msg = String(err.message || err.errMsg || '').toLowerCase()
  return msg.includes('duplicate') || msg.includes('e11000') || msg.includes('重复')
}
