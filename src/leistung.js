import {QUALITY} from './world.js'

// Erst nach mehreren Sekunden umstellen, damit einzelne Ladepausen keinen Wechsel auslösen.
export function quality(renderer){
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
 const software=info&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
 const small=software||navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4
 const levels=[{...QUALITY.niedrig,lod:1.15,scale:.45,cloud:.16,steps:15,houses:1800,trees:1200,parked:12,bloom:0,blur:0},QUALITY.niedrig,QUALITY.mittel,QUALITY.hoch]
 let elapsed,frames,level,automatic,world
 function set(i){
  level=i
  world.setQuality(levels[i]);frames=elapsed=0
 }
 return {
  init(w,choice){
   world=w;automatic=choice==='auto'
   set(automatic?(software?0:small?1:2):['','niedrig','mittel','hoch'].indexOf(choice))
  },
  sample(dt){
   if(!automatic)return
   elapsed+=dt;frames++
   if(elapsed<3)return
   const fps=frames/elapsed
   if(fps<48&&level>0)set(level-1)
   else if(fps>58&&elapsed>9&&level<(small?1:3))set(level+1)
   else if(fps<=58||elapsed>10)frames=elapsed=0
  }
 }
}
