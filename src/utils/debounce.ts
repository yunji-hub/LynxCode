export function debounce<Args extends any[]>(fn: (...args: Args) => void, delay = 100) {
  let timer: number | undefined;

  const debounced = function <U>(this: U, ...args: Args) {
    const context = this;

    clearTimeout(timer);

    if (delay === 0) {
      fn.apply(context, args);
      return;
    }

    timer = window.setTimeout(() => {
      fn.apply(context, args);
    }, delay);
  };

  debounced.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  return debounced;
}
