import type { FolderColor } from './types'

/** back, front, light, tint */
export const folderColors: Record<FolderColor, [string, string, string, string]> = {
  amber: ['#a88962', '#927456', '#c4a989', '#f5f1eb'],
  blue: ['#7188aa', '#617795', '#9eb0c7', '#eff2f6'],
  purple: ['#9383ab', '#7b6f91', '#b2a7c5', '#f2eff5'],
  green: ['#779b8d', '#648778', '#9fbbad', '#ecf2ef'],
  coral: ['#b88e83', '#a6756b', '#d0aaa0', '#f6efed'],
  gray: ['#808187', '#68696f', '#a5a5aa', '#f2f2f3'],
}
