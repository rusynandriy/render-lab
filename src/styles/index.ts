import type { RenderStyle } from '../core/types'
import { lowpoly } from './lowpoly'
import { pbr } from './pbr'
import { realmodels } from './realmodels'
import { photoreal } from './photoreal'
import { cel } from './cel'
import { painterly } from './painterly'
import { matcap } from './matcap'
import { procedural } from './procedural'

export const STYLES: RenderStyle[] = [
  lowpoly,
  pbr,
  realmodels,
  photoreal,
  cel,
  painterly,
  matcap,
  procedural,
]
