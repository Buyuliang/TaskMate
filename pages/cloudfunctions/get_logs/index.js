const cloud = require('wx-server-sdk')
cloud.init()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const db = cloud.database()

  const logs = await db.collection('logs')
    .where({
      $or: [
        { user: wxContext.OPENID },
        { shared_users: wxContext.OPENID }
      ]
    })
    .orderBy('date', 'desc')
    .get()
  
  return logs
}