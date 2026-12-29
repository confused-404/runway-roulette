import * as T from 'three'
import {district,gates,exit,junction} from './game.js'

// One instance buffer per shape. Districts are rebuilt only on a seed or contract change.
const cube=new T.BoxGeometry(), crown=new T.IcosahedronGeometry(.5,0)
const paint=new T.MeshLambertMaterial()
const dummy=new T.Object3D(),color=new T.Color()
function place(mesh,i,[x,y,z,w,h,d,c,angle=0]){
 dummy.rotation.y=-angle;dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix()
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
 box(0,-.25,0,160,.35,95,0x819d7b)
 const strip=(a,b,width,y,c)=>{
 const [x,z]=a,[u,v]=b
 box((x+u)/2,y,(z+v)/2,Math.hypot(u-x,v-z)+.08,.026,width,c,Math.atan2(v-z,u-x))
 }
 // Voronoi districts. The central site reserves the airfield envelope.
 const sites=[[0,0],[22,0],[-22,0],[0,14],[0,-14]]
 for(let i=0;i<1200;i++){
 const x=rand()*94-47,z=rand()*58-29
 if(x*x+z*z<22*Math.abs(x)+14*Math.abs(z))continue
 const gap=3.6+rand()*3
 if(sites.every(([u,v])=>Math.hypot(x-u,z-v)>gap))sites.push([x,z])
 }
 const circuits=[]
 for(const site of sites){
 const [cx,cz]=site
 let poly=[[-50,-32],[50,-32],[50,32],[-50,32]]
 for(const [u,v] of sites){
 const side=([x,z])=>(x-(cx+u)/2)*(u-cx)+(z-(cz+v)/2)*(v-cz)
 const next=[]
 for(let i=0;i<poly.length;i++){
 const a=poly[i],b=poly[(i+1)%poly.length],f=side(a),g=side(b)
 if(f<=0)next.push(a)
 if((f<=0)!==(g<=0))next.push(a.map((n,j)=>n+(b[j]-n)*f/(f-g)))
 }
 poly=next
 }
 if(poly.length<3)continue
 circuits.push(poly)
 const park=rand()<.13,dense=cz*district(s.seed)>0&&Math.abs(cx-9)<14
 for(let i=0;i<poly.length;i++){
 const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
 if(len<.1)continue
 const angle=Math.atan2(dz,dx),width=len>5?.87:len>3?.55:.36
 strip(a,b,width+.16,-.044,0xadb39e);strip(a,b,width,-.013,0x586469)
 if(width>.7)strip(a,b,.028,.006,0xdac998)
 if(site===sites[0])continue
 const lots=Math.max(1,Math.floor(len/(1.15+rand())))
 for(let j=0;j<lots;j++){
 const t=(j+.5)/lots,dist=width/2+.83
 const x=a[0]+dx*t-dz/len*dist,z=a[1]+dz*t+dx/len*dist
 const w=Math.min(2,len/lots*.81),d=.65+rand()*.66
 const radius=Math.hypot(w,d)/2+.3
 if(!poly.every(([px,pz],k)=>{
 const [qx,qz]=poly[(k+1)%poly.length]
 return (qx-px)*(z-pz)-(qz-pz)*(x-px)>=radius*Math.hypot(qx-px,qz-pz)
 }))continue
 if(park||rand()<.19){tree(x,z);continue}
 const h=.34+rand()*(dense?2.15:.85)
 box(x,.02,z,w+.22,.06,d+.2,0xabb0a1,angle)
 box(x,h/2+.05,z,w,h,d,dense?0x78949b:0xb6aa98,angle)
 box(x,h+.09,z,w+.06,.1,d+.06,[0xdad7c6,0x909da1,0xba826a,0xc5b9aa][Math.floor(rand()*4)],angle)
 if(h>1)box(x,h+.2,z,w*.47,.2,d*.47,0x697f86,angle)
 }
 }
 if(site!==sites[0])for(let i=0;i<4;i++)tree(cx+rand()-.5,cz+rand()-.5)
 }
 configureTraffic(circuits)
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
 for(const [x,offset] of [[-8,-.45],[junction(s),-.45],[exit(s),1]]){
 strip([x,.65],[x+offset,-1.6],.87,.086,road)
 strip([x,.65],[x+offset,-1.6],.06,.112,yellow)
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
 const z=district(s.seed)*10
 box(-19,1.9,z,1.55,3.8,1.45,0x985bad)
 for(let i=1;i<=8;i++)box(-19,i*.49,z,1.64,.1,1.54,0xffbf54)
 }
 instances(group,cube,blocks);instances(group,crown,trees)
 scene.add(group)
 return ()=>{scene.remove(group);group.children.forEach(m=>m.dispose())}
}

// Each row samples an actual road circuit at equal arc-length intervals.
const tracks=new T.DataTexture(new Float32Array(128*320*4),128,320,T.RGBAFormat,T.FloatType)
function configureTraffic(paths){
 const data=tracks.image.data
 for(let i=0;i<320;i++){
 const points=paths[i%paths.length].map(([x,z])=>new T.Vector2(x,z))
 const loop=new T.CurvePath()
 points.forEach((p,j)=>loop.add(new T.LineCurve(p,points[(j+1)%points.length])))
 for(let j=0;j<128;j++){
 const p=loop.getPoint(j/128)
 data.set([p.x,p.y,loop.getLength(),0],(128*i+j)*4)
 }
 }
 tracks.needsUpdate=true
}
export function traffic(scene){
 const clock={value:0},mat=new T.MeshLambertMaterial()
 mat.onBeforeCompile=shader=>{
 shader.uniforms.elapsed=clock;shader.uniforms.roads={value:tracks}
 shader.vertexShader='uniform float elapsed; uniform sampler2D roads;\\n'.replace('\\n','\n')+shader.vertexShader.replace('#include <project_vertex>',`
 int id=gl_InstanceID;
 float len=texelFetch(roads,ivec2(0,id),0).z;
 float t=128.*fract(float(id)*.617+elapsed*1.38/len);
 vec2 a=texelFetch(roads,ivec2(int(t),id),0).xy;
 vec2 b=texelFetch(roads,ivec2((int(t)+1)%128,id),0).xy;
 vec2 dir=normalize(b-a);
 vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
 mvPosition.xz=mix(a,b,fract(t))+dir*mvPosition.x+vec2(-dir.y,dir.x)*(mvPosition.z+.09);
 mvPosition=modelViewMatrix*mvPosition;
 gl_Position=projectionMatrix*mvPosition;`)
 }
 const cars=new T.InstancedMesh(cube,mat,320)
 for(let i=0;i<320;i++)place(cars,i,[0,.085,0,.31,.13,.14,[0xffca55,0xd76350,0xe8e4dc,0x448bb2,0x243959][i%5]])
 cars.frustumCulled=false;scene.add(cars)
 return t=>clock.value=t
}