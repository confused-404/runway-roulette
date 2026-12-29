import {planCity} from './zoning.js'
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
 box(0,-.25,0,160,.35,95,0x97b982)
 const strip=(a,b,width,y,c)=>{
 const [x,z]=a,[u,v]=b
 box((x+u)/2,y,(z+v)/2,Math.hypot(u-x,v-z)+.08,.026,width,c,Math.atan2(v-z,u-x))
 }
 const plan=planCity(s.seed,s.deal)
 const field=plan.world
 // Continuous ribbons avoid gaps and pileups of boxes along curved roads.
 const verts=[],colors=[],indices=[],tint=new T.Color()
 function ribbon(path,width,height,col){
 const base=verts.length/3
 tint.set(col)
 path.forEach(([x,z],i)=>{
 const a=path[Math.max(0,i-1)],b=path[Math.min(i+1,path.length-1)]
 const dx=b[0]-a[0],dz=b[1]-a[1],k=width*.5/Math.hypot(dx,dz)
 for(const side of [-1,1]){
 verts.push(x-side*dz*k,height,z+side*dx*k);colors.push(tint.r,tint.g,tint.b)
 }
 const j=base+2*i
 if(i)indices.push(j-2,j-1,j,j,j-1,j+1)
 })
 }
 const segment=(x,z,u,v)=>{
 const n=Math.ceil(Math.hypot(u-x,v-z)*1.5)
 return Array.from({length:n+1},(_,i)=>field(x+(u-x)*i/n,z+(v-z)*i/n))
 }
 const river=segment(20,-32,20,32)
 ribbon(river,5.8,-.071,0x72aa82)
 ribbon(river,3.85,-.065,0xe2d6ad)
 ribbon(river,3.52,-.061,0x54b3ba)
 ribbon(river,2.89,-.059,0x439eae)
 for(let v=-28;v<28;v+=.72){
 for(const side of [-1,1]){
 if(Math.abs(v-7)<1||Math.abs(v+7)<1||Math.abs(v-18)<1||Math.abs(v+18)<1)continue
 tree(...field(20+side*(2.25+rand()*.51),v))
 }
 }
 const streets=(path,main=false,bridge=false)=>{
 const width=main?.84:.4
 ribbon(path,width+.23,-.052,bridge?0xe7e0c9:0xc4c6b8)
 ribbon(path,width,-.038,main?0x56656b:0x7d8989)
 if(main){
 ribbon(path,.046,-.03,0xe4d7a5)
 for(let i=1;i<path.length-1;i+=2)ribbon(path.slice(i,i+2),.059,-.029,0x56656b)
 }
 }
 const landColors={core:0xb6b6af,mixed:0xbcc1af,quay:0xb2c9b5,terrace:0xabc290,suburb:0x94b978,greenbelt:0x88b36e,freight:0xa2abac,depot:0xa2abac,yard:0xb8b8a1,square:0x76ab76,park:0x7db581,sports:0x8cbd85,reserve:0x90b97d,casino:0xbfb6ac}
 function fill(boundary,c){
 const first=verts.length/3
 tint.set(c)
 for(const [x,z] of boundary){verts.push(x,-.072,z);colors.push(tint.r,tint.g,tint.b)}
 // Fan from an interior point so curved block edges keep their shape.
 const center=verts.length/3
 const avg=boundary.reduce(([x,z],[a,b])=>[x+a/boundary.length,z+b/boundary.length],[0,0])
 verts.push(avg[0],-.072,avg[1]);colors.push(tint.r,tint.g,tint.b)
 for(let i=0;i<boundary.length;i++)indices.push(center,first+i,first+(i+1)%boundary.length)
 }
 for(const {path,kind} of plan.streets)streets(path,kind!=='local',kind==='bridge')
 const circuits=plan.loops
 for(const z of [-18,-7,7,18]){
 // Pairs of stone abutments frame each bridge.
 for(const x of [17.85,22.15])for(const offset of [-.48,.48]){
 const [a,b]=field(x,z+offset)
 box(a,.05,b,.42,.23,.15,0xded6bb)
 }
 }
 const roofs=[0xae6959,0xc98b6c,0x8c7470,0xd9aa88,0x526d7b]
 function building(u,v,w,d,h,style,angle=0){
 const [x,z]=field(u,v),[a,b]=field(u+.1,v)
 const yaw=angle+Math.atan2(b-z,a-x)
 const part=(dx,dz,y,width,depth,height,c)=>box(x+dx*Math.cos(yaw)-dz*Math.sin(yaw),y,z+dz*Math.cos(yaw)+dx*Math.sin(yaw),width,height,depth,c,yaw)
 part(.14,.15,-.043,w+.28,d+.24,.045,0x6f906f)
 part(0,0,h/2,w,d,h,style===2?0x577f90:0xe4d7be)
 if(style===0){
 const roof=roofs[Math.floor(rand()*roofs.length)]
 part(0,0,h,w+.09,d+.08,.13,roof)
 part(0,0,h+.11,w*.91,d*.62,.13,roof)
 part(0,0,h+.19,w*.79,d*.22,.07,0x965c4e)
 }else{
 part(0,0,h,w+.04,d+.04,.13,style===1?0xc2cfd0:0xe1e5db)
 part(-w*.14,0,h+.12,w*.46,d*.54,.16,0x99a8a8)
 part(w*.28,d*.18,h+.11,.22,.27,.15,0x687982)
 if(style===2)for(let y=.4;y<h-.2;y+=.45)part(0,0,y,w+.04,d+.04,.06,0xb9cfcb)
 }
 }
 for(const {x,z,u,v,use,boundary} of plan.blocks){
 // A local stream keeps other neighborhoods identical after a development.
 seed=(s.seed+1)^Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663)
 const cx=(x+u)/2,mid=(z+v)/2,w=u-x,d=v-z
 fill(boundary,landColors[use])
 const patch=(a,b,width,depth,c,y=-.045)=>{
 const [px,pz]=field(a,b)
 box(px,y,pz,width,.018,depth,c)
 }
 const path=(a,b,e,f)=>ribbon(segment(a,b,e,f),.12,-.012,0xe6d5aa)
 const grove=(a,b,n,r)=>{
 for(let j=0;j<n;j++){
 const t=rand()*Math.PI*2,l=Math.sqrt(rand())*r
 tree(...field(a+Math.cos(t)*l,b+Math.sin(t)*l))
 }
 }
 if(use==='suburb'){
 // A quiet loop has a single connection to the collector, with paired
 // frontages set back from the pavement and a shared garden in the middle.
 const rx=w*.272,rz=d*.279
 const ring=t=>[cx+rx*Math.cos(t),mid+rz*Math.sin(t)]
 const loop=Array.from({length:65},(_,i)=>field(...ring(i*Math.PI/32)))
 streets(loop);circuits.push(loop.slice(0,-1))
 const entry=mid>0?-1:1
 streets(segment(cx,mid+entry*rz,cx,mid+entry*d/2))
 for(const sign of [-1,1]){
 const count=sign===1?17:9
 for(let j=0;j<count;j++){
 const t=j*2*Math.PI/count
 if(sign===1&&Math.sin(t)*entry>.955)continue
 const [a,b]=ring(t),dx=Math.cos(t),dz=Math.sin(t)
 const h=a+sign*dx*1.16,k=b+sign*dz*1.16
 const angle=Math.atan2(rz*dx,-rx*dz)
 path(a,b,h,k)
 building(h,k,.89,.78,.31+rand()*.19,0,angle)
 if(sign===1)tree(...field(h+dx*.68,k+dz*.68))
 }
 }
 grove(cx,mid,8,1.05)
 for(const a of [x+1.6,u-1.6])for(const b of [z+1.6,v-1.6])grove(a,b,6,.76)
 }else if(use==='freight'||use==='depot'||use==='yard'){
 // Larger lots face the airport service road. Leave a truck apron by the docks.
 const active=use!=='yard'
 if(active){
 building(cx+.48,mid,2.4,4.8,.68,1)
 for(let j=-2;j<=2;j++){
 patch(cx-.75,mid+j*.82,.51,.5,0x435768,.05)
 patch(cx-1.29,mid+j*.82,.76,.41,j%2?0xda7753:0xf4e1b8,.15)
 }
 }else{
 for(let j=-3;j<=3;j++)patch(cx,mid+j*.72,3.37,.04,ivory)
 for(let j=0;j<12;j++)patch(cx+(j%3-1)*1.1,mid+(Math.floor(j/3)-1.5)*.72,.77,.38,j%3?0x607687:0xba6b4c,.07)
 }
 }else if(use==='greenbelt'){
 // The western approach is intentionally kept low and open.
 for(let j=0;j<12;j++)grove(x+1.85+rand()*(w-3.7),j%2?z+2:v-2,7,1.06)
 path(x,mid-2,cx,mid+1);path(cx,mid+1,u,mid)
 for(let j=0;j<6;j++)patch(cx-3+j*1.13,.65,.32,.09,ivory,.03)
 }else if(use==='park'||use==='reserve'||use==='square'||use==='casino'){
 path(x,mid,u,mid);path(cx,z,cx,v)
 if(use==='square'){
 patch(cx,mid,1.44,1.44,ivory)
 patch(cx,mid,1.2,1.2,0x4bb3c7,.006)
 for(const a of [x+.86,u-.86])for(const b of [z+.86,v-.86])tree(...field(a,b))
 }else{
 for(const a of [x+1.4,u-1.4])for(const b of [z+1.4,v-1.4])grove(a,b,5,.57)
 if(use==='park'&&w>8){
 const water=Array.from({length:32},(_,i)=>[cx+2*Math.cos(i*Math.PI/16),mid+1.25*Math.sin(i*Math.PI/16)])
 ribbon([...water,water[0]],.25,.005,0xe5ce9c)
 for(let i=-10;i<=10;i++)patch(cx,mid+i*.117,4*Math.sqrt(1-(i/11)**2),.125,0x55abb4,.015)
 }
 }
 }else if(use==='sports'){
 patch(cx,mid,5.04,2.85,ivory)
 for(const sign of [-1,1]){
 patch(cx+sign*1.24,mid,2.4,2.72,0x45946c,-.015)
 patch(cx+sign*2.21,mid,.45,1.1,ivory,.01)
 patch(cx+sign*2.21,mid,.37,.99,0x45946c,.03)
 }
 for(let j=-2;j<=2;j++)tree(...field(cx+j,mid+1.77))
 }else if(use==='core'||use==='mixed'||use==='quay'){
 const downtown=use==='core',quay=use==='quay'
 const cols=w>=4.6?2:1,rows=d>=4.4?2:1
 const step=(w-1.52)/cols,depth=(d-1.55)/rows
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
 const a=x+.76+(i+.5)*step,b=z+.775+(j+.5)*depth
 const h=downtown?1.6+rand()*1.55:quay?.63+rand()*.31:.8+rand()*.56
 building(a,b,step*.85,depth*.82,h,downtown?2:1)
 if(downtown&&h>2.4){
 const [px,pz]=field(a,b)
 box(px,h+.4,pz,.075,.8,.075,0xe2e6e3)
 }
 }
 for(let j=1;j<=3;j++)tree(...field(x+w*j/4,z+.59))
 }else{
 const n=Math.max(2,Math.floor((w-1.1)/1.32)),step=(w-1.35)/n
 for(let i=0;i<n;i++){
 const a=x+.675+step*(i+.5)
 for(const sign of [-1,1]){
 const b=mid+sign*(d/2-1.48)
 path(a,b,a,mid+sign*(d/2-.21))
 building(a,b,step*.79,1,.42+rand()*.2,0)
 }
 tree(...field(a,mid))
 }
 }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(indices)
 const pavement=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 group.add(new T.Mesh(geo,pavement))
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
 return ()=>{scene.remove(group);geo.dispose();pavement.dispose();group.children.forEach(m=>m.dispose?.())}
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