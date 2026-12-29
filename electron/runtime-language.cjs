let language = 'zh_CN';
function setLanguage(value) { if (typeof value === 'string' && value.length < 32) language = value; }
function runtimeText(chinese, english) { return language.toLowerCase().startsWith('zh') ? chinese : english; }
module.exports = {setLanguage, runtimeText};
