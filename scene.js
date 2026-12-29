import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const scene = new T.Scene(), camera = new T.OrthographicCamera(-18,18,10,-10,.1,120)
const lowGraphics = new URLSearchParams(location.search).get('graphics') === 'low'
const renderer = new T.WebGLRenderer({antialias:!lowGraphics,canvas:document.querySelector('#world')})
renderer.shadowMap.enabled=!lowGraphics
renderer.shadowMap.type=T.PCFShadowMap
renderer.setPixelRatio(lowGraphics ? .75 : Math.min(devicePixelRatio,2))
camera.position.set(-23,41,40)
camera.lookAt(0,0,0)
camera.updateMatrixWorld()
const sun=new T.DirectionalLight(0xfff2d9,2.05)
sun.position.set(-12,24,8)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-19,right:19,top:16,bottom:-16,near:.1,far:65})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.025
sun.shadow.bias=-.0002
scene.add(sun,new T.HemisphereLight(0xfffaff,0xb8cdf8,1.74))
const island=new T.Group()
scene.add(island)
let seed=45
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const pi=Math.PI, white=0xfff9e7, red=0xf34235, ink=0x183451, glass=0x2484aa, gold=0xffb41c
const materials=new Map()
function mesh(g,geo,c,x,y,z){
 if(!materials.has(c))materials.set(c,c.isMaterial?c:new T.MeshStandardMaterial({color:c,roughness:.83,flatShading:true}))
 const m=new T.Mesh(geo,materials.get(c))
 m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);return m
}
const box=(g,c,x,y,z,w,h,d,r=0)=>mesh(g,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z)
const ball=(g,c,x,y,z,w,h=w,d=w,n=1)=>mesh(g,new T.IcosahedronGeometry(1,n).scale(w,h,d),c,x,y,z)
const cyl=(g,c,x,y,z,r,h,b=r,n=16)=>mesh(g,new T.CylinderGeometry(r,b,h,n),c,x,y,z)
function group(g,x,y,z){const a=new T.Group();a.position.set(x,y,z);g.add(a);return a}
function batch(g){
 g.updateMatrixWorld()
 const byMat=new Map()
 g.traverse(o=>{
 if(!o.isMesh)return
 const a=byMat.get(o.material)||[]
 const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 a.push(geo.applyMatrix4(o.matrixWorld))
 byMat.set(o.material,a)
 })
 g.clear()
 byMat.forEach((a,c)=>mesh(g,mergeGeometries(a),c,0,0,0))
}
function texture(w,h,paint){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 paint(canvas.getContext('2d'))
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex
}
function flat(g,map,x,y,z,w,d,unlit=false){
 const mat=new (unlit?T.MeshBasicMaterial:T.MeshStandardMaterial)({map,transparent:true})
 const p=mesh(g,new T.PlaneGeometry(w,d),mat,x,y,z)
 p.rotation.x=-pi/2;p.castShadow=false;return p
}
const water=texture(2048,2048,c=>{
 const grad=c.createRadialGradient(1024,1024,140,1024,1024,1120)
 grad.addColorStop(0,'#48e4d7');grad.addColorStop(.45,'#19b4d5');grad.addColorStop(.78,'#149ed2');grad.addColorStop(1,'#147dc4')
 c.fillStyle=grad;c.fillRect(0,0,2048,2048)
 for(let i=0;i<4600;i++){
 c.fillStyle=rand()<.5?'#f2ffff25':'#0074ac12'
 c.beginPath();c.ellipse(rand()*2048,rand()*2048,3+rand()*22,1+rand()*4,-.1,0,pi*2);c.fill()
 }
})
scene.background=new T.Color(0x147dc4)
const ocean=flat(scene,water,0,-.77,0,64,64,true)
ocean.rotation.order='YXZ';ocean.rotation.y=-.522
const coast=[]
for(let i=0;i<144;i++){
 const a=i*pi/72, l=Math.sin(7*a)*.24+Math.sin(13*a)*.16+rand()*.22
 const x=Math.cos(a),z=Math.sin(a)
 coast.push([Math.sign(x)*Math.abs(x)**.64*(12+l),Math.sign(z)*Math.abs(z)**.72*(6+l)-.4])
}
function layer(s,y,h,color){
 const shape=new T.Shape(coast.map(([x,z])=>new T.Vector2(x*s,-z*s)))
 const geo=new T.ExtrudeGeometry(shape,{depth:h,bevelThickness:.09,bevelSize:.08,bevelSegments:2})
 mesh(island,geo,color,0,y-h,0).rotation.x=-pi/2
}
layer(1.145,-.84,.08,0x69e5d7)
layer(1.084,-.818,.08,0xdcffed)
layer(1.066,-.58,.5,0xfbd38a)
layer(1.024,-.28,.4,0xe3ae62)
layer(1,-.11,.45,0x83cd46)
const runway=texture(2048,320,c=>{
 c.fillStyle='#485367';c.fillRect(0,0,2048,320)
 c.fillStyle='#f9faf3'
 for(let i=0;i<2;i++){
 c.fillRect(12,15,2024,6)
 c.fillRect(12,299,2024,6)
 for(let j=0;j<8;j++)c.fillRect(42,43+j*30,113,17)
 c.save();c.translate(224,160);c.rotate(pi/2);c.font='bold 100px sans-serif';c.textAlign='center';c.fillText(i?'27':'09',0,35);c.restore()
 for(let j=0;j<2;j++)c.fillRect(365,58+j*174,107,30)
 c.translate(2048,320);c.rotate(pi)
 }
 for(let j=0;j<13;j++)c.fillRect(293+j*116,154,70,12)
})
box(island,0x758596,0,.012,.65,21.25,.08,3.42,.04)
flat(scene,runway,0,.06,.65,21,3.2)
for(let i=-10;i<=10;i++)for(const side of [-1,1]){
 const z=.65+side*1.71
 cyl(island,ink,i,.095,z,.075,.13)
 cyl(island,i*i>=81?red:0xffef82,i,.183,z,.067,.075)
}
box(island,0x96a3ad,1,.008,-3.1,13,.06,3.3)
for(const x of [-6,7]){
 box(island,0x727e8a,x,.023,-1.75,1.6,.06,2.3)
 box(island,gold,x,.055,-1.75,.062,.01,2.15)
}
box(island,gold,.5,.052,-2.8,13,.013,.07)
for(let x=-4;x<=6;x+=2){
 box(island,white,x,.05,-3.45,.046,.01,1.28)
 box(island,gold,x+1,.05,-3.35,.055,.01,1)
}
// Seaside terminal and glazed concourse
for(let i=0;i<3;i++){
 const x=-1+i*2.33
 box(island,white,x,.62,-4.96,2.32,1.23,1.82,.09)
 box(island,glass,x,.72,-4.03,2.24,.85,.1)
 for(let j=-2;j<3;j++)box(island,ink,x+j*.46,.72,-3.96,.05,.86,.04)
 box(island,0x1582a5,x,1.24,-4.96,2.36,.18,2.08,.06)
 box(island,white,x,1.39,-4.96,2.32,.23,2.12,.08)
 for(let j=-1;j<=1;j++)box(island,0x55c7e5,x+j*.49,1.52,-4.99,.41,.07,1.42,.03)
 box(island,white,x,.36,-3.68,.65,.64,.8,.05)
 box(island,ink,x,.42,-3.25,.58,.48,.14)
}
const tower=group(island,-4,0,-4.4)
cyl(tower,ink,0,.19,0,.89,.38,1,10)
cyl(tower,white,0,1.48,0,.51,2.5,.76,10)
for(let i=0;i<3;i++)cyl(tower,red,0,.65+i*.72,0,.72-i*.073,.34,.75-i*.073,10)
cyl(tower,ink,0,2.81,0,1.16,.24,.8,10)
cyl(tower,0x36bbdc,0,3.34,0,1.14,.86,.92,10)
for(let i=0;i<10;i++){
 const a=i*pi/5
 box(tower,ink,1.04*Math.sin(a),3.34,1.04*Math.cos(a),.095,.97,.095).rotation.set(.24,a,0,'YXZ')
}
cyl(tower,white,0,3.84,0,1.25,.17,1.28,10)
cyl(tower,red,0,4.06,0,.65,.31,1.2,10)
cyl(tower,white,0,4.28,0,.29,.18,.35)
cyl(tower,ink,0,4.75,0,.04,1)
ball(tower,red,0,5.29,0,.13)
function palm(g,x,y,z,s){
 const p=group(g,x,y,z);p.scale.setScalar(s);p.rotation.y=rand()*6
 for(let i=0;i<5;i++)cyl(p,i%2?0xa05b36:0xbd763d,i*i*.014,.18+i*.32,0,.115,.36,.157,7).rotation.z=-i*.045
 for(let i=0;i<8;i++){
 const a=group(p,.26,1.6,0);a.rotation.y=i*2.4
 const leaf=i%2?0x68be2d:0x219849
 ball(a,leaf,.41,.13+i%2*.12,0,.61,.12,.235,0).rotation.z=.36
 ball(a,leaf,.94,.09+i%2*.15,0,.49,.09,.19,0).rotation.z=-.59
 }
 for(let i=0;i<3;i++)ball(p,0x884222,.15+i*.14,1.53,.14,.142)
}
for(const [x,z,s] of [[-10,-2.1,1],[-8.4,-3.9,.77],[-6.6,-4.6,.93],[6,-4.6,.93],[8.5,-3.6,1.17],[10,-2.3,.76],[-9.6,3.25,.58],[-6,4.15,.9],[2.8,4.7,.97],[8.6,3.4,.8],[9.9,2.83,.65]])palm(island,x,0,z,s)
for(let i=0;i<180;i++){
 const [x,z]=coast[Math.floor(rand()*144)]
 if(Math.abs(z)<2.8)continue
 const s=.12+rand()*.38
 ball(island,[0x339747,0x55b735,0xa6db3c,0x8b9393][i%4],x*.935,s*.28,z*.92,s*1.23,s,s,0)
}
for(let i=0;i<160;i++){
 const x=rand()*18-9,z=2.6+rand()*1.6
 ball(island,i%3?0x9cd641:0x61b534,x,.003,z,.06+rand()*.2,.015,.09,0)
}
const sock=group(island,-2,0,3.75)
cyl(sock,white,0,1,0,.045,2)
cyl(sock,red,0,.13,0,.26,.25)
for(let i=0;i<5;i++)cyl(sock,i%2?white:red,.13+i*.238,2-i*.044,0,.216-i*.026,.25,.24-i*.026).rotation.z=-1.76
for(const [x,z] of [[5,3.6],[-7.6,-2.2],[5,-3.55]]){
 box(island,gold,x,.24,z,.96,.39,.49,.06)
 box(island,glass,x+.17,.51,z,.46,.28,.44,.04)
 box(island,white,x+.17,.68,z,.5,.065,.5)
 for(const a of [-.3,.3])for(const b of [-.25,.25])cyl(island,ink,x+a,.16,z+b,.137,.09).rotation.x=pi/2
}
for(const [x,z,s] of [[-10,-11,1.12],[-1,13,.9],[13,7,1],[-16,5,.66],[14,-9,.94]]){
 cyl(island,0x90f4e3,x,-.77,z,2.34*s,.05,2.5*s)
 cyl(island,0xffda86,x,-.63,z,1.77*s,.29,2*s)
 cyl(island,0x8dda44,x,-.44,z,1.4*s,.25,1.66*s)
 palm(island,x,-.3,z,s);palm(island,x+s,-.3,z,.63*s)
}
// Soft contact shadows keep small scenery anchored to the grass.
const shade=texture(64,64,c=>{
 const grad=c.createRadialGradient(32,32,0,32,32,32)
 grad.addColorStop(0,'#10343380');grad.addColorStop(1,'#10343300')
 c.fillStyle=grad;c.fillRect(0,0,64,64)
})
const shadowMat=new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false})
const shadows=new T.Group()
for(const obj of island.children){
 if(obj.position.y>.45||(!obj.isGroup&&obj.geometry.type!=='IcosahedronGeometry'))continue
 const size=obj.isGroup?2.7:obj.position.y*12
 const disk=mesh(shadows,new T.PlaneGeometry(size,size),shadowMat,obj.position.x,-.006,obj.position.z)
 disk.rotation.x=-pi/2
}
batch(shadows)
shadows.children[0].castShadow=false
scene.add(shadows)
batch(island)
const boats=[]
for(const [x,z] of [[-3,-11],[10,10],[-13,6]]){
 const g=group(scene,x,-.72,z)
 g.rotation.y=.4
 ball(g,white,0,0,0,.89,.23,.34)
 ball(g,red,0,.09,0,.8,.2,.31)
 cyl(g,ink,0,.85,0,.025,1.6)
 for(const side of [-1,1]){
 const shape=new T.Shape()
 shape.moveTo(.05*side,.37);shape.lineTo(.71*side,.37);shape.lineTo(.05*side,side===1?1.18:1.57)
 mesh(g,new T.ShapeGeometry(shape),new T.MeshStandardMaterial({color:side===1?gold:white,side:T.DoubleSide}),0,0,0)
 }
 boats.push(g)
}
import {types,position,approach} from './game.js'
function airplane(color){
 const g=new T.Group()
 ball(g,white,0,0,0,1.39,.46,.45,2)
 ball(g,color,-.85,.02,0,.63,.39,.375,2)
 ball(g,ink,.88,.18,0,.36,.236,.362,2)
 ball(g,white,1.05,-.025,0,.37,.3,.345,2)
 box(g,color,-1.01,.53,0,.5,.95,.13,.064).rotation.z=.39
 for(const s of [-1,1]){
 const wing=box(g,white,-.1,0,s*.92,.64,.145,1.85,.07)
 wing.rotation.y=-s*.33
 box(g,color,-.39,.075,s*1.74,.58,.22,.26,.065).rotation.y=-s*.33
 box(g,color,-1.16,.13,s*.48,.37,.12,.89,.055).rotation.y=-s*.33
 for(let i=0;i<5;i++)ball(g,ink,.55-i*.24,.137,s*(.433-(.55-i*.24)**2*.12),.072,.089,.035)
 cyl(g,color,.25,-.15,s*.93,.205,.66).rotation.z=pi/2
 cyl(g,white,.58,-.15,s*.93,.21,.09).rotation.z=pi/2
 cyl(g,ink,.63,-.15,s*.93,.149,.015).rotation.z=pi/2
 }
 batch(g);scene.add(g);return g
}
const fleet=new Map()
const guide=[]
for(let i=0;i<42;i++){
 const dot=ball(scene,new T.MeshBasicMaterial({color:0xfffef3}),0,0,0,.083)
 dot.castShadow=false;guide.push(dot)
}
const ring=mesh(scene,new T.RingGeometry(1.84,1.935,80),new T.MeshBasicMaterial({color:0xffe548,side:T.DoubleSide}),0,0,0)
ring.rotation.x=-pi/2;ring.castShadow=false
const clouds=[]
for(const [x,z] of [[-19,10],[13,14],[13,-10],[-21,-4],[-3,-15],[3,18]]){
 const g=group(scene,x,3,z)
 for(let i=0;i<10;i++)ball(g,0xf6ffff,rand()*4,rand()*.6,rand()*1.8,.9+rand()*.7,.84,1.23,2)
 g.userData.base=x;clouds.push(g)
}
const vehicles=[gold,0x26c5ce,red].map((color,i)=>{
 const g=group(scene,0,0,0)
 box(g,color,0,.22,0,1.05,.28,.52,.06)
 box(g,white,.32,.49,0,.36,.32,.5,.06)
 box(g,glass,.32,.52,0,.37,.15,.51)
 if(i===1)ball(g,white,-.22,.47,0,.35,.23,.23)
 if(i===0)for(const x of [-.34,-.07])box(g,ink,x,.48,0,.22,.25,.38,.04)
 for(const x of [-.31,.31])for(const z of [-.25,.25])ball(g,ink,x,.14,z,.13,.13,.07)
 return g
})
const canvas=renderer.domElement
let zoom=1,panX=0,panY=0
function updateView(){
 const w=innerWidth/zoom,h=innerHeight/zoom
 const clamp=(x,max)=>Math.max(-max,Math.min(x,max))
 panX=clamp(panX,(innerWidth-w)/2)
 panY=clamp(panY,(innerHeight-h)/2)
 camera.setViewOffset(innerWidth,innerHeight,(innerWidth-w)/2+panX,(innerHeight-h)/2+panY,w,h)
 canvas.style.cursor=zoom>1?'grab':'default'
}
window.addEventListener('wheel',e=>{
 if(document.querySelector('dialog[open]')||e.ctrlKey)return
 const old=zoom
 zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),1,2.5)
 panX+=(e.clientX-innerWidth/2)*(1/old-1/zoom)
 panY+=(e.clientY-innerHeight/2)*(1/old-1/zoom)
 updateView()
})
canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
canvas.onpointermove=e=>{
 if(!canvas.hasPointerCapture(e.pointerId))return
 panX-=e.movementX/zoom;panY-=e.movementY/zoom;updateView()
}
canvas.ondblclick=()=>{zoom=1;updateView()}
function resize(){
 const ratio=innerWidth/innerHeight,w=Math.max(35,ratio*20.5)
 ocean.scale.setScalar(Math.max(1,w/ratio/40,w/57))
 camera.left=-w/2;camera.right=w/2;camera.top=w/ratio/2;camera.bottom=-camera.top
 updateView()
 renderer.setSize(innerWidth,innerHeight)
}
resize();window.addEventListener('resize',resize)
let previousFrame
export function render(planes,selected,now,label){
 vehicles.forEach((g,i)=>{
 const p=planes.find(a=>a.remaining&&a.step===i)
 g.visible=!!p
 if(!p)return
 const f=Math.min(1,p.remaining*1.6,(3-p.remaining)*1.6)
 g.position.set(T.MathUtils.lerp(-6+i*2,p.gate-1,f),.05,-1.4-.55*f)
 })
 const frames=previousFrame===undefined?1:(now-previousFrame)*60
 previousFrame=now
 for(const [id,g] of fleet)if(!planes.some(p=>p.id===id)){
 scene.remove(g);g.children.forEach(m=>m.geometry.dispose());fleet.delete(id)
 }
 ring.visible=false
 let dots=0
 for(const p of planes){
 const target=position(p),air=['Holding','Inbound'].includes(p.state)
 let g=fleet.get(p.id)
 if(!g){
 g=airplane(types[p.kind][1]);fleet.set(p.id,g)
 g.position.set(...target)
 g.rotation.y=[-.37,2.65,2.91,-.65,1][p.slot]
 }
 const pos=new T.Vector3(...target)
 let angle=g.rotation.y
 if(air){
 pos.y+=.12*Math.sin(now*2+p.slot)
 g.rotation.z=.045*Math.sin(now*2+p.slot)
 if(p.state==='Holding')angle=p.age*.65
 }else{
 const next=position({...p,age:p.age+.01})
 if(Math.abs(next[0]-target[0])+Math.abs(next[2]-target[2])>.001)angle=Math.atan2(target[2]-next[2],next[0]-target[0])
 g.rotation.z=0
 }
 g.rotation.y+=(1-.86**frames)*Math.atan2(Math.sin(angle-g.rotation.y),Math.cos(angle-g.rotation.y))
 g.position.lerp(pos,1-.76**frames)
 const size=Math.min(1,.52+Math.max(0,pos.y-.4)*.24)*(p.kind===4?1.16:1)
 g.scale.setScalar(size)
 if(p.id===selected){
 ring.visible=true;ring.position.copy(g.position);ring.position.y-=.32;ring.scale.setScalar(size)
 if(air){
 dots=Math.min(42,Math.floor(Math.hypot(target[0]+8,target[2]-.65)*2.8))
 for(let i=0;i<dots;i++)guide[i].position.set(...approach(target,(i+(now*2%1))/dots))
 }
 }
 const v=g.position.clone().project(camera)
 label(p,(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2,size*zoom*innerWidth/(camera.right*2))
 }
 guide.forEach((d,i)=>d.visible=i<dots)
 clouds.forEach((g,i)=>g.position.x=g.userData.base+.65*Math.sin(now*.18+i))
 boats.forEach((g,i)=>g.rotation.z=.1*Math.sin(now*1.7+i))
 renderer.render(scene,camera)
}
