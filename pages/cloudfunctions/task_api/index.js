// 云函数入口文件
const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const todosCollection = db.collection('todos')
const usersCollection = db.collection('users')

/**
 * 获取所有允许共享的用户openid列表
 */
async function getSharedUserOpenids() {
  try {
    const result = await usersCollection.where({
      is_shared: true
    }).get()
    return result.data.map(user => user.openid)
  } catch (err) {
    console.error('获取共享用户列表失败:', err)
    return []
  }
}

/**
 * 校验用户是否在允许列表中
 */
async function checkUser(openid) {
  // 需求变更：所有登录用户都有权限
  return !!openid
}

// 云函数入口函数
exports.main = async (event, context) => {
  try {
    const wxContext = cloud.getWXContext()
    const openid = wxContext.OPENID

    if (!openid) {
      return {
        success: false,
        message: '无法获取用户身份信息，请重新登录'
      }
    }

    // 检查用户是否有权限（是否在共享用户列表中）
    const isAuthorized = await checkUser(openid)
    if (!isAuthorized) {
      return {
        success: false,
        message: '您没有权限访问，请联系管理员添加您为共享用户'
      }
    }

    const { action, data } = event

    if (!action) {
      return {
        success: false,
        message: '缺少action参数'
      }
    }

    try {
    switch(action) {
      case '__ping__':
        return {
          success: true,
          message: 'task_api alive',
          version: '2026-03-03-v1'
        }
      case 'list': // 获取代办列表（所有共享用户的待办）
        // 查询全部待办事项
        const res = await todosCollection
          .orderBy('date', 'desc')
          .get()
        return { success: true, todos: res.data }

      case 'add': // 添加代办
        if (!data || !data.title || !data.title.trim()) {
          return { success: false, message: '待办内容不能为空' }
        }
        
        const now = new Date()
        const validDateStr = typeof data.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dateStr)
          ? data.dateStr
          : formatDate(now)
        const targetDate = new Date(`${validDateStr}T12:00:00`)
        try {
          const result = await todosCollection.add({
            data: {
              owner: openid,
              title: data.title.trim(),
              done: false,
              date: targetDate,
              dateStr: validDateStr // 添加日期字符串，方便前端分组
            }
          })
          console.log('添加待办成功:', result)
          return { success: true, id: result._id }
        } catch (addErr) {
          console.error('添加待办数据库操作失败:', addErr)
          return { 
            success: false, 
            message: `添加失败: ${addErr.message || '数据库操作错误'}` 
          }
        }

      case 'update': // 更新代办状态
        await todosCollection.doc(data.id).update({
          data: {
            done: data.done
          }
        })
        return { success: true }

      case 'delete': // 删除代办
        // 只能删除自己的待办
        const todo = await todosCollection.doc(data.id).get()
        if (todo.data && todo.data.owner === openid) {
          await todosCollection.doc(data.id).remove()
          return { success: true }
        } else {
          return { success: false, message: '只能删除自己的待办事项' }
        }

      default:
        return { success: false, message: 'Unknown action: ' + action }
    }
    } catch(innerErr) {
      console.error('task_api 内部执行错误:', innerErr)
      return { 
        success: false, 
        message: innerErr.message || '操作失败，请稍后重试',
        error: innerErr.toString()
      }
    }
  } catch(err) {
    console.error('task_api 云函数执行错误:', err)
    return { 
      success: false, 
      message: err.message || '云函数执行失败，请稍后重试',
      error: err.toString()
    }
  }
}

/**
 * 格式化日期为 YYYY-MM-DD
 */
function formatDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}