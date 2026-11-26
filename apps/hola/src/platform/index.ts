import { desktopPlatform } from './desktop'
import type { PlatformAdapter } from './types'
import { webPlatform } from './web'

/** Single selection point for the build target (§3.4 of the standard). */
export const platform: PlatformAdapter =
  import.meta.env.VITE_PLATFORM === 'desktop' ? desktopPlatform : webPlatform

export type { PlatformAdapter } from './types'
