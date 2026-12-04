export const checkTypeAndContentMatchInActions = (firstObj: any, secondObj: any) => {
  if (firstObj && secondObj) {
    const targetType = firstObj.action.type;
    const targetContent = firstObj.action.content;

    if (targetType === 'start') {
      for (const key in secondObj) {
        if (secondObj[key].type === 'start') {
          return true;
        }
      }
    } else if (targetType === 'shell') {
      for (const key in secondObj) {
        const currentItem = secondObj[key];
        if (currentItem.type === 'shell' && targetContent.startsWith('npm install') && currentItem.content.startsWith('npm install')) {
          return true;
        }
      }
    }
    return false;
  }
  return false;
};
