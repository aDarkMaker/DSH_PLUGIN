export const NS = 'pluginMarkdownInput'

export const zh = {
  placeholderDefault: '输入任务…',
  placeholderUnavailable: '当前无法输入',
  placeholderChooseWorkspace: '选择工作区开始',
  editorLabel: '消息编辑器',
  send: '发送',
  sending: '正在发送',
  stop: '停止生成',
  fileUploading: '文件仍在上传，完成后再发送。',
}

export const en: Record<keyof typeof zh, string> = {
  placeholderDefault: 'Write a task…',
  placeholderUnavailable: 'Message input is unavailable here',
  placeholderChooseWorkspace: 'Choose a workspace to begin',
  editorLabel: 'Message editor',
  send: 'Send',
  sending: 'Sending',
  stop: 'Stop generation',
  fileUploading: 'Files are still uploading. Send after they finish.',
}
