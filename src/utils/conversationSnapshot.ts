import { runtimeText } from '~/locales/runtimeText';
/** Serializable presentation data. File contents remain in the original message
 * and project edits; functions, AbortSignals and live store objects never enter IDB. */
export function snapshotActions(actions: Record<string, any>): Record<string, any> {
  return Object.fromEntries(Object.entries(actions).map(([id, action]) => [id, {
    type: action.type, status: action.status, executed: !!action.executed,
    ...(action.type === 'file' ? {filePath:action.filePath} : {content:String(action.content || '')}),
    ...(action.error ? {error:String(action.error)} : {}),
  }]));
}

export function snapshotConversation(messages: any[], artifacts: Record<string, any>, runtime: any): any[] {
  const result = messages.map((message, index) => {
    const key = message.chat_id || message.id || String(index);
    const runner = artifacts[key]?.runner;
    const copy = {...message};
    if (message.role === 'assistant' && runner) copy.action_states = snapshotActions(runner.actions.get());
    // Keep only the latest runtime snapshot, not one duplicate per old message.
    delete copy.project_runtime;
    return copy;
  });
  if (result.length) result[result.length - 1].project_runtime = {
    diagnostics: JSON.parse(JSON.stringify(runtime.diagnostics || [])),
    terminal: String(runtime.terminal || ''),
  };
  return result;
}

export function historicalActionStatus(saved: any): {status: any; error?: string} | undefined {
  if (!saved || !['pending','running','complete','failed','aborted'].includes(saved.status)) return undefined;
  if (['pending','running'].includes(saved.status)) return {status:'aborted',error:runtimeText('上次执行未完成，重新打开后不会自动重放此历史指令。', 'The previous execution did not finish. This historical command will not be replayed automatically.')};
  return {status:saved.status,...(saved.error ? {error:String(saved.error)} : {})};
}
