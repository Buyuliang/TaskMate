const cloud = require('wx-server-sdk')
cloud.init()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const db = cloud.database()

  await db.collection('logs').add({
    data: {
      user: wxContext.OPENID,
      date: event.date,
      content: event.content,
      status: event.content.map(() => false),
      shared_users: event.shared_users || []
    }
  })
  return { success: true }
}