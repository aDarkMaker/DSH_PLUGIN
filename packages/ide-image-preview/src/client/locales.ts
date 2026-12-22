export const NS = 'ideImagePreview'

export type Translate = (key: string, params?: Record<string, unknown>) => string

export const zh = {
  renderer: '图片预览',
  fit: '适合窗口',
  actual: '原始尺寸',
  loading: '正在加载图片…',
  failed: '无法显示这张图片',
  retry: '重试',
  controls: '图片缩放',
}

export const en = {
  renderer: 'Image Preview',
  fit: 'Fit',
  actual: 'Actual size',
  loading: 'Loading image…',
  failed: 'This image could not be displayed.',
  retry: 'Retry',
  controls: 'Image zoom',
}

export interface ImageViewerLabels {
  readonly fit: string
  readonly actual: string
  readonly loading: string
  readonly failed: string
  readonly retry: string
  readonly controls: string
}

export function imageViewerLabels(t: Translate): ImageViewerLabels {
  return {
    fit: t('fit'),
    actual: t('actual'),
    loading: t('loading'),
    failed: t('failed'),
    retry: t('retry'),
    controls: t('controls'),
  }
}
