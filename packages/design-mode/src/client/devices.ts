export interface DeviceViewport {
  readonly width: number
  readonly height: number
}

export interface DevicePreset extends DeviceViewport {
  readonly id: string
  readonly label: string
}

export const DEVICE_PRESETS: readonly DevicePreset[] = [
  { id: 'iphone-14-pro', label: 'iPhone 14 Pro', width: 393, height: 852 },
  { id: 'iphone-se', label: 'iPhone SE', width: 375, height: 667 },
  { id: 'pixel-7', label: 'Pixel 7', width: 412, height: 915 },
  { id: 'ipad-mini', label: 'iPad mini', width: 768, height: 1024 },
  { id: 'laptop', label: 'Laptop', width: 1280, height: 800 },
  { id: 'desktop', label: 'Desktop', width: 1440, height: 900 },
]
