import {parcel} from './lots.js'
import {masterPlan} from './planning.js'
import {drawAirport} from './airport-model.js'
import * as T from 'three'


// One instance buffer per shape. Districts are rebuilt only on a seed or contract change.
const cube=new T.BoxGeometry(), crown=new T.IcosahedronGeometry(.5,0)
const paint=new T.MeshLambertMaterial()
let riverPoint,hasDepot,trackSeed
const concessions=Array.from({length:16},()=>new T.Vector4())
const parcels={value:0}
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
 const master=masterPlan(s),plan=master.city
 const {owns,boxes}=master.footprint
 parcels.value=boxes.length
 boxes.forEach((bounds,i)=>concessions[i].fromArray(bounds))
 const box=(...a)=>{
 if(a[1]>-.1&&owns([a[0],a[2]],Math.min(1.5,Math.max(a[3],a[5])*.48)))return
 blocks.push(a)
 }
 const lawn=0x92c976,road=0x526778,ivory=0xfff3ce,blue=0x397698,yellow=0xffcb45
 const tree=(x,z,h=.45+rand()*.42,c=rand()<.5?0x28956c:0x52af66)=>{
 if(owns([x,z],.46)||master.cap([x,z],h*.5)<1.33*h)return
 box(x,.23,z,.11,.45,.11,0x85553c)
 trees.push([x,h*.68,z,h,h*1.3,h,c])
 }
 box(0,-.25,0,160,.35,95,0x97b982)

 const field=plan.world
 riverPoint=z=>field(20,z)[0]
 hasDepot=plan.zoneAt(13,3)==='depot'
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
 const landColors={core:0xb6b6af,mixed:0xbcc1af,quay:0xb2c9b5,terrace:0xabc290,suburb:0x94b978,estates:0x9bbb70,greenbelt:0x88b36e,freight:0xa2abac,depot:0xa2abac,yard:0xb8b8a1,square:0x76ab76,park:0x7db581,sports:0x8cbd85,reserve:0x90b97d,casino:0xbfb6ac}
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
 // Mark the crossings on the airport boulevard, outside the junction box.
 for(const x of [-11,11])for(const z of [-7,7])for(const dir of [-1,1]){
 for(let k=-2;k<=2;k++){
 box(x+dir*.69,-.008,z+k*.14,.19,.016,.069,0xe7dfc9)
 box(x+k*.14,-.008,z+dir*.69,.069,.016,.19,0xe7dfc9)
 }
 }
 for(const z of [-18,-7,7,18]){
 // Pairs of stone abutments frame each bridge.
 for(const x of [17.85,22.15])for(const offset of [-.48,.48]){
 const [a,b]=field(x,z+offset)
 box(a,.05,b,.42,.23,.15,0xded6bb)
 }
 }
 for(const block of plan.blocks){
  fill(block.boundary,landColors[block.use])
  const {plants,details,walks,locals}=parcel(plan,block)
  for(const p of plants)tree(...p)
  for(const p of details)box(...p)
  for(const p of walks)ribbon(...p)
  for(const p of locals)streets(p)
 }
 for(const {plot,h,style,mast} of master.buildings){
 const {at:[x,z],w,d,yaw}=plot
 const part=(dx,dz,y,width,depth,height,c)=>blocks.push([x+dx*Math.cos(yaw)-dz*Math.sin(yaw),y,z+dz*Math.cos(yaw)+dx*Math.sin(yaw),width,height,depth,c,yaw])
 part(.12+h*.12,.11+h*.09,-.043,w+.16+h*.2,d+.13+h*.15,.045,style===0?0x77966d:0x87918b)
 part(0,0,h/2,w,d,h,style===2?0x577f90:0xe4d7be)
 if(style===0){
 const roof=plot.roof
 part(0,0,h,w+.09,d+.08,.13,roof)
 part(0,0,h+.11,w*.91,d*.62,.13,roof)
 part(0,0,h+.19,w*.79,d*.22,.07,0x965c4e)
 }else{
 const cap=style===2?0xd3e5df:plot.roof
 part(0,0,h,w+.04,d+.04,.13,cap)
 if(style===2){
 part(.03,0,h+.21,w*.76,d*.78,.38,0x527888)
 part(.03,0,h+.43,w*.78,d*.8,.09,cap)
 }
 const ridge=style===2?.45:0
 part(-w*.14,0,h+.12+ridge,w*.46,d*.54,.16,0x99a8a8)
 part(w*.28,d*.18,h+.11+ridge,.22,.27,.15,0x687982)
 if(mast)part(0,0,h+.4,.075,.075,.8,0xe2e6e3)
 if(style===2)for(let y=.4;y<h-.2;y+=.45)part(0,0,y,w+.04,d+.04,.06,0xb9cfcb)
 }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(indices)
 const pavement=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 group.add(new T.Mesh(geo,pavement))
 // Boardwalk and short fingers of the freight quay.
 for(const z of [-4,-2.5,-1]){
 const x=riverPoint(z)
 box(x+1.91,.004,z,1.22,.1,.23,0xb9976b)
 box(x+1.34,.071,z,.13,.16,.23,0xf5e6c8)
 }
 if(trackSeed!==s.seed){configureTraffic(circuits,plan.haul);trackSeed=s.seed}
 drawAirport(master,(...args)=>blocks.push(args))
 instances(group,cube,blocks);instances(group,crown,trees)
 scene.add(group)
 return ()=>{scene.remove(group);geo.dispose();pavement.dispose();group.children.forEach(m=>m.dispose?.())}
}

// Each row samples an actual road circuit at equal arc-length intervals.
const tracks=new T.DataTexture(new Float32Array(128*320*4),128,320,T.RGBAFormat,T.FloatType)
function configureTraffic(paths,haul){
 const data=tracks.image.data
 // Sample each unique road loop once. Advance a single segment pointer
 // instead of scanning the entire loop again for each texel of every car.
 const rows=new Map()
 for(let i=0;i<320;i++){
 const path=i<12?haul:paths[(i-12)%paths.length]
 if(rows.has(path)){
 const start=rows.get(path)
 data.copyWithin(i*512,start,start+512)
 continue
 }
 rows.set(path,i*512)
 const lengths=[0]
 for(const [j,p] of path.entries()){
 const q=path[(j+1)%path.length]
 lengths.push(lengths.at(-1)+Math.hypot(q[0]-p[0],q[1]-p[1]))
 }
 const length=lengths.at(-1)
 let n=0
 for(let j=0;j<128;j++){
 const d=j*length/128
 while(n<path.length-1&&d>=lengths[n+1])n++
 const f=(d-lengths[n])/(lengths[n+1]-lengths[n]||1)
 const a=path[n],b=path[(n+1)%path.length]
 const index=(128*i+j)*4
 data[index]=a[0]+(b[0]-a[0])*f
 data[index+1]=a[1]+(b[1]-a[1])*f
 data[index+2]=length
 }
 }
 tracks.needsUpdate=true
}
export function traffic(scene){
 const clock={value:0},mat=new T.MeshLambertMaterial()
 mat.onBeforeCompile=shader=>{
 shader.uniforms.elapsed=clock;shader.uniforms.roads={value:tracks};shader.uniforms.concessions={value:concessions};shader.uniforms.parcels=parcels
 shader.vertexShader='uniform vec4 concessions[16]; uniform int parcels; uniform float elapsed; uniform sampler2D roads;\\n'.replace('\\n','\n')+shader.vertexShader.replace('#include <project_vertex>',`
 int id=gl_InstanceID;
 float len=texelFetch(roads,ivec2(0,id),0).z;
 float t=128.*fract(float(id)*.617+elapsed*(id<12?1.9:1.38)/len);
 vec2 a=texelFetch(roads,ivec2(int(t),id),0).xy;
 vec2 b=texelFetch(roads,ivec2((int(t)+1)%128,id),0).xy;
 vec2 dir=normalize(b-a);
 vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
 mvPosition.xz=mix(a,b,fract(t))+dir*mvPosition.x+vec2(-dir.y,dir.x)*(mvPosition.z+.09);
 for(int i=0;i<parcels;i++){
 vec4 bounds=concessions[i];
 vec2 center=mix(a,b,fract(t));
 if(all(greaterThanEqual(center,bounds.xy-.25))&&all(lessThanEqual(center,bounds.zw+.25)))mvPosition.y-=1.;
 }
 mvPosition=modelViewMatrix*mvPosition;
 gl_Position=projectionMatrix*mvPosition;`)
 }
 const cars=new T.InstancedMesh(cube,mat,320)
 for(let i=0;i<320;i++)place(cars,i,[0,.085,0,.31,.13,.14,[0xffca55,0xd76350,0xe8e4dc,0x448bb2,0x243959][i%5]])
 cars.frustumCulled=false;scene.add(cars)
 const vessels=new T.InstancedMesh(cube,paint,48)
 vessels.frustumCulled=false
 scene.add(vessels)
 let depot
 return t=>{
 clock.value=t
 if(!riverPoint)return
 if(depot!==hasDepot){
 depot=hasDepot
 for(let i=0;i<12;i++)place(cars,i,[0,.09,0,depot?.64:.38,.16,.18,depot?0xf19741:0xe8e4dc])
 cars.instanceMatrix.needsUpdate=cars.instanceColor.needsUpdate=true
 }
 let count=0
 for(let i=0;i<6;i++){
 const sign=i%2?1:-1
 const z=sign*((t*.92+i*9.7)%56-28)
 const x=riverPoint(z)+sign*.64
 const angle=Math.atan2(sign,sign*(riverPoint(z+.5)-riverPoint(z-.5)))
 // Keep every layer between the water surface and the bridge deck.
 const piece=(along,across,length,width,height,c,turn=0)=>{
 const a=x+along*Math.cos(angle)-across*Math.sin(angle)
 const b=z+along*Math.sin(angle)+across*Math.cos(angle)
 place(vessels,count++,[a,height,b,length,.002,width,c,angle+turn])
 }
 piece(0,0,1.52,.46,-.056,0x254454)
 piece(.75,0,.18,.32,-.056,0xd4e4d5)
 piece(-.52,0,.33,.39,-.052,0xfff5dc)
 for(let j=0;j<3;j++)piece(-.19+j*.31,0,.26,.33,-.052,[0xe79054,0x5593ad,0xe9c27a][(i+j)%3])
 for(const side of [-1,1])piece(-1.12,side*.27,.74,.06,-.056,0xc1eddf,-side*.21)
 }
 vessels.instanceMatrix.needsUpdate=true
 }

}