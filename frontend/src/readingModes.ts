import type { Mode } from './types'
export const MODES:Mode[]=['light','dark','sepia']
export const modeLabel=(mode:Mode)=>mode==='sepia'?'Eye comfort':mode[0].toUpperCase()+mode.slice(1)
