(function () {
	let postMesageOrigin = '*';
  let referrer = document.referrer ? new URL(document.referrer).origin : '*';
  postMesageOrigin = referrer;

	console.error = (function(original) {
		return function(...args) {
			window.parent && window.parent.postMessage({
				type: "iframe_runtime_console_error",
				error: {
					message: args[0]?.message || args[0],
					stack: args[0]?.stack || args,
				},
			},
			postMesageOrigin);
			original.apply(console, args)
		}
	})(console.error);
	console.warn = (function(original) {
		return function(...args) {
			window.parent && window.parent.postMessage({
				type: "iframe_runtime_console_error",
				error: {
					message: args[0]?.message || args[0],
					stack: args[0]?.stack || args,
				},
			},
			"*");
			original.apply(console, args)
		}
	})(console.warn);
	// console.log = (function(original) {
	// 	return function(...args) {
	// 		window.parent && window.parent.postMessage({
	// 			type: "iframe_runtime_console_log",
	// 			error: {
	// 				message: args[0]?.message || args[0],
	// 				stack: args[0]?.stack || args,
	// 			},
	// 		},
	// 		postMesageOrigin);
	// 		original.apply(console, args)
	// 	}
	// })(console.log);
	window.onerror = function(message, source, lineno, colno, error) {
		window.parent && window.parent.postMessage({
			type: "iframe_runtime_error",
			error: {
				message,
				source,
				lineno,
				colno,
				stack: error?.stack
			},
		},
		postMesageOrigin)
	};
	// 内容加载成功 发送消息给父级
  window.parent && window.parent.postMessage({ type: 'IFRAME_LOAD_SUCCESS' }, postMesageOrigin);
})()