import * as T from 'three'
import {district,gates} from './game.js'

// One instance buffer per shape. Districts are rebuilt only on a seed or contract change.
const cube=new T.BoxGeometry(), crown=new T.IcosahedronGeometry(.5,0)
const paint=new T.MeshLambertMaterial()
const dummy=new T.Object3D(),color=new T.Color()
function place(mesh,i,[x,y,z,w,h,d,c]){
 dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix()
 mesh.setMatrixAt(i,dummy.matrix)
 mesh.setColorAt(i,color.set(c))
}
function instances(group,shape,items){
 const m=new T.InstancedMesh(shape,paint,items.length)
 items.forEach((a,i)=>place(m,i,a))
 group.add(m)
 return m
}
export function buildCity(scene,s){
 let seed=s.seed+1
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const group=new T.Group(),blocks=[],trees=[]
 const box=(...a)=>blocks.push(a)
 const lawn=0x92c976,road=0x526778,ivory=0xfff3ce,blue=0x397698,yellow=0xffcb45
 const tree=(x,z)=>{
 const h=.45+rand()*.42
 box(x,.23,z,.11,.45,.11,0x85553c)
 trees.push([x,h*.68,z,h,h*1.3,h,rand()<.5?0x28956c:0x52af66])
 }
 box(0,-.25,0,100,.35,65,0x73bc89)
 // Blocks occupy a four-unit grid outside the protected apron.
 for(let i=-7;i<=7;i++)for(let j=-4;j<=4;j++){
 const x=i*4,z=j*4
 if(Math.abs(i)<=2&&Math.abs(j)<=1)continue
 box(x,-.04,z,4,.08,4,road)
 box(x,.02,z,3.15,.08,3.15,0xadc3ae)
 const park=rand()<.22
 if(park)box(x,.075,z,3,.015,3,0x77c280)
 const dense=Math.sign(z)===district(s.seed)&&Math.abs(x)>9
 if(!park&&rand()<.27){
 // A larger parcel replaces four houses with an office or a sports court.
 if(dense){
 const h=1.55+rand()*.75
 box(x,h/2,z,2.26,h,1.95,blue)
 for(let k=.28;k<h;k+=.32)box(x,k,z,2.32,.055,2.02,0x94ced7)
 box(x,h,z,2.36,.12,2.09,ivory)
 box(x-.36,h+.14,z,.94,.25,.72,0x7790a3)
 }else{
 box(x,.09,z,2.68,.04,1.68,ivory)
 for(const dx of [-.65,.65])box(x+dx,.12,z,1.23,.03,1.56,0x42a9ac)
 for(const sign of [-1,1]){tree(x+sign,z+1.18);tree(x-sign,z-1.2)}
 }
 continue
 }
 for(const dx of [-.74,.74])for(const dz of [-.74,.74]){
 const a=x+dx,b=z+dz
 if(park||rand()<.18){tree(a,b);tree(a+.34,b-.38);continue}
 const h=.33+rand()*(dense&&Math.abs(x)>12?1.7:.73)
 const c=[0x80a7be,0xeca082,0xf6d998,0xb3b1cc,0x68b9bc][Math.floor(rand()*5)]
 const w=.74+rand()*.48,d=.82+rand()*.34
 box(a+.13,.075,b+.12,w+.18,.02,d+.14,0x7e9c92)
 box(a,.07+h/2,b,w,h,d,c)
 box(a,h+.09,b,w+.06,.09,d+.06,rand()<.48?ivory:c)
 if(rand()>.36)box(a+.08,h+.18,b,w*.58,.12,d*.46,rand()<.5?blue:0x9caebb)
 if(h>1)for(let k=.34;k<h;k+=.42)box(a,k,b+d/2,w*.8,.17,.03,blue)
 }
 }
 // Airport perimeter, service lanes, terminal and two runway turnoffs.
 box(0,0,0,19.2,.08,11.2,lawn)
 // Runway safety area and approach lights.
 for(let n=0;n<11;n++)box(n*1.6-8,.046,3.46,.78,.008,2.02,0x89c170)
 for(const sign of [-1,1])for(let n=0;n<4;n++){
 box(sign*(9.15+.12*n),.14,.65,.06,.09,1.35-.22*n,0xff864f)
 }
 for(let x=-9;x<9;x+=.67)tree(x,4.95+rand()*.34)
 for(let x=-9;x<=9;x+=.72)if(Math.abs(x)>7)tree(x,-5)
 box(0,.06,-3.15,17.4,.06,3.95,0xa3afae)
 box(0,.12,-4.94,12.8,.24,1.02,blue)
 box(0,.63,-4.94,12.8,.8,1.02,blue)
 box(0,1.09,-4.94,13,.16,1.21,ivory)
 for(let x=-6;x<6;x+=.8){
 box(x,1.2,-4.95,.65,.09,.8,0x6eb6ce)
 box(x,.61,-4.4,.08,.86,.08,ivory)
 }
 for(let i=0;i<6;i++)box(-7.4,.2+i*.34,-4.4,.66,.34,.66,i%2?ivory:0xe65144)
 box(-7.4,2.18,-4.4,1.05,.43,1.05,blue)
 box(-7.4,2.46,-4.4,1.16,.14,1.16,ivory)
 for(const x of gates(s)){
 box(x,.105,-3.52,2.67,.03,1.72,0x798a93)
 box(x,.135,-2.54,.066,.025,1.94,yellow)
 for(const dx of [-1.34,1.34])box(x+dx,.13,-3.53,.066,.02,1.74,ivory)
 }
 for(const x of [-8,8]){
 box(x,.09,-.53,1.21,.05,2.3,road)
 box(x,.123,-.53,.06,.01,2.3,yellow)
 }
 box(0,.1,-1.6,17.2,.04,1.12,road)
 box(0,.14,-1.6,16,.02,.06,yellow)
 box(0,.14,.65,18,.06,2.22,0x36485d)
 for(const side of [-1,1]){
 box(0,.184,.65+side*.98,17.9,.02,.054,ivory)
 for(let x=-8.8;x<=8.8;x+=.54)box(x,.2,.65+side*1.15,.08,.08,.08,0xffde65)
 for(let k=-3;k<=3;k++)box(side*8.36,.19,.65+k*.22,.65,.02,.11,ivory)
 }
 for(let x=-7;x<=7;x++)box(x,.19,.65,.55,.02,.066,ivory)
 if(s.deal==='casino'){
 const z=district(s.seed)*6
 box(-11,1.9,z,1.55,3.8,1.45,0x985bad)
 for(let i=1;i<=8;i++)box(-11,i*.49,z,1.64,.1,1.54,0xffbf54)
 }
 instances(group,cube,blocks);instances(group,crown,trees)
 scene.add(group)
 return ()=>{scene.remove(group);group.children.forEach(m=>m.dispose())}
}

// Ambient cars travel along the perimeter streets, independently of network ticks.
// GPU animation keeps the per-frame CPU cost independent of fleet size.
export function traffic(scene){
 const total=320,clock={value:0}
 const mat=new T.MeshLambertMaterial()
 mat.onBeforeCompile=shader=>{
 shader.uniforms.elapsed=clock
 shader.vertexShader='uniform float elapsed;\n'+shader.vertexShader.replace('#include <project_vertex>',`
 vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
 float n=float(gl_InstanceID);
 float dir=mod(n,2.)<1.?1.:-1.;
 float speed=1.15+mod(floor(n/2.),8.)*.075;
 if(n<160.)mvPosition.x=mod(mvPosition.x+32.+dir*elapsed*speed,64.)-32.;
 else mvPosition.z=mod(mvPosition.z+20.+dir*elapsed*speed,40.)-20.;
 mvPosition=modelViewMatrix*mvPosition;
 gl_Position=projectionMatrix*mvPosition;`)
 }
 const cars=new T.InstancedMesh(cube,mat,total)
 for(let i=0;i<total;i++){
 const k=i%160,axis=i<160,lane=Math.floor(k/2)%8
 const cross=(lane<4?-1:1)*((axis?6:10)+4*(lane%4))+(i%2?.17:-.17)
 const along=(Math.floor(k/16)+.5+Math.sin(k)*.24)*(axis?6.4:4)-(axis?32:20)
 place(cars,i,[axis?along:cross,.13,axis?cross:along,axis?.4:.18,.18,axis?.18:.4,[0xffc747,0xf27966,0xf5f4ed,0x4cc8ec,0x243959][i%5]])
 }
 cars.frustumCulled=false
 scene.add(cars)
 return t=>clock.value=t
}