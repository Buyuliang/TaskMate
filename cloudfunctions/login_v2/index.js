const cloud = require('wx-server-sdk')
cloud.init()
const DEFAULT_AVATAR_URL = 'https://q1.qlogo.cn/g?b=qq&nk=10000&s=100'

exports.main = async (event) => {
  try {
    if (event && event.action === '__ping__') {
      return {
        success: true,
        message: 'login_v2 alive',
        version: '2026-03-03-v1'
      }
    }

    const wxContext = cloud.getWXContext()
    const db = cloud.database()
    const openid = wxContext.OPENID
    if (!openid) {
      return { success: false, message: '无法获取openid' }
    }

    const userInfo = event && event.userInfo ? event.userInfo : null
    const userResult = await db.collection('users').where({ openid }).get()

    if (userResult.data.length === 0) {
      await db.collection('users').add({
        data: {
          openid,
          nickname: userInfo && userInfo.nickName ? userInfo.nickName : '匿名用户',
          avatarUrl: userInfo && userInfo.avatarUrl ? userInfo.avatarUrl : DEFAULT_AVATAR_URL,
          is_shared: true,
          createTime: new Date()
        }
      })
    } else if (userInfo) {
      await db.collection('users').where({ openid }).update({
        data: {
          nickname: userInfo.nickName || userResult.data[0].nickname,
          avatarUrl: userInfo.avatarUrl || userResult.data[0].avatarUrl || DEFAULT_AVATAR_URL,
          is_shared: true
        }
      })
    }

    const currentUser = await db.collection('users').where({ openid }).get()
    return {
      success: true,
      openid,
      userInfo: currentUser.data[0] || null
    }
  } catch (err) {
    console.error('login_v2 云函数执行错误:', err)
    return {
      success: false,
      message: err.message || 'login_v2 云函数执行失败'
    }
  }
}
