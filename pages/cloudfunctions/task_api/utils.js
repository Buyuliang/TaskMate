// 简单工具函数，可以扩展权限验证等逻辑
function isValidTitle(title) {
    return typeof title === 'string' && title.length <= 100
  }
  
  module.exports = {
    isValidTitle
  }