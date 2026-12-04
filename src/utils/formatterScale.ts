export const formatterScale = new Intl.NumberFormat('en-US', {
  // 不设置style和currency则不显示货币符号
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatterScaleInteger = new Intl.NumberFormat('en-US', {
  // 不设置style和currency则不显示货币符号
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
