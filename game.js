import {CurvePath,CubicBezierCurve3,Vector3} from 'three'
export const deals=['casino','cargo','express']
export const junction=s=>s.deal==='express'?-2:-4-(s.seed%4)*.7
export const exit=s=>4+(s.seed%3)
export function taxi(s,g,short){
 const j=short?junction(s):-8
 return [[g,-3.6],[g,-1.6],[j-.45,-1.6],[j,.65]]
}
export const types=[
 ['Jet','#2986ff',62,8],['Commuter','#ff5245',78,10],['Budget','#ffb71c',44,8],['Student','#a663ef',84,13],['Heavy','#10bbaa',75,11]
]
export const gates=s=>s.deal==='cargo'?[-5,-1,3,7]:[-5,-1,3]
export const district=seed=>seed%2?1:-1
export const fix=(seed,side)=>[-19,3,side*(side===district(seed)?10:7)]
const slots=[[-23,4,2],[20,4,-6],[10,4,9],[-8,4,-10],[24,4,8]]
export function detour(p,side){
 const entry=Math.sign(slots[p.slot][2])
 return (side===entry?0:3)+(side===district(p.seed)?1:0)
}
export function startNextShift(s,votes){
 if(s.phase!=='vote')return
 s.deal=deals.slice().sort((a,b)=>votes.filter(v=>v===b).length-votes.filter(v=>v===a).length)[0]
 s.phase='live';s.shift=2;s.time=120;s.next=0
 s.notice=s.deal==='express'?'Express spur • Faster departures, closer arrivals':s.deal==='cargo'?'MegaCargo • Gate D open':'Casino • Express service, restricted approach'
 s.ttl=6
 if(s.deal==='casino')for(const p of s.planes)if(['Inbound','Holding'].includes(p.state)){p.route=-district(s.seed);delete p.path}
}
function spawn(s){
 const slot=slots.findIndex((_,i)=>!s.planes.some(p=>p.slot===i))
 if(slot<0)return
 const n=s.count++,kind=n<3?n:s.deal==='cargo'&&n%3===0?4:(n+Math.floor(n/4))%4
 s.planes.push({id:['SK','FL','BJ','ST','MC'][kind]+(101+n*17),slot,kind,seed:s.seed,route:s.deal==='casino'?-district(s.seed):Math.sign(slots[slot][2]),state:'Inbound',fuel:types[kind][2],age:0,owner:0})
}
export function fresh(seed=1){
 const s={seed,shift:1,time:120,score:0,lives:3,planes:[],count:0,next:18,wake:0,deal:'',phase:'ready',notice:'',ttl:0}
 for(let i=0;i<3;i++)spawn(s)
 return s
}
export const services=['Bags','Fuel','Tug']
export function busy(s){return s.planes.find(p=>['Landing','Departing'].includes(p.state))}
export function command(s,id,action,who,to){
 const p=s.planes.find(p=>p.id===id)
 if(!p||!['ready','live'].includes(s.phase))return
 if(p.owner&&p.owner!==who)return 'Another controller has this flight'
 const active=['Inbound','Holding'].includes(p.state)
 if(action==='draw'&&active){
 if(!Array.isArray(to)||!to.length||to.length>10||!to.every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)&&Math.abs(a[0])<=34&&Math.abs(a[1])<=19))return 'Invalid path'
 const side=to.at(-1)[1]<0?-1:1
 if(s.deal==='casino'&&side===district(s.seed))return 'Approach closed'
 p.route=side;p.path=to;return
 }
 if(action==='taxi'&&p.state==='At gate'){
 p.short=!!to;return
 }
 if(action==='route'&&active){
 if(![-1,1].includes(to)||s.deal==='casino'&&to===district(s.seed))return 'Approach closed'
 p.route=to;delete p.path
 return
 }
 if(action==='service'&&p.state==='At gate'){
 if(p.remaining||p.step>=services.length)return 'Already assigned'
 if(s.planes.some(a=>a.remaining&&a.step===p.step))return services[p.step]+' crew busy'
 p.remaining=p.duration=s.deal==='casino'?1.5:3
 }else if(action==='clear'){
 if(p.state==='At gate'&&p.step<services.length)return 'Finish ground service first'
 if(!active&&p.state!=='At gate')return 'Already cleared'
 if(busy(s))return 'Runway occupied'
 if(!active&&s.planes.some(a=>a.state==='Taxiing'))return 'Taxiway occupied'
 if(s.wake>0&&p.kind!==4)return 'Wait for the wake to clear'
 if(active){
 const gate=gates(s).find(x=>(to===undefined||to===x)&&!s.planes.some(a=>a.gate===x))
 if(gate===undefined)return to===undefined?'Gates full! Launch a departure':'Gate unavailable'
 p.gate=gate;p.entryAge=p.age;p.start=position(p);p.roll=exit(s)
 p.duration=types[p.kind][3]+detour(p,p.route)+Math.min(7,Math.max(0,curve(p).getLength()-43)/8)
 p.state='Landing'
 }else{
 p.track=taxi(s,p.gate,p.short);p.duration=p.short?(s.deal==='express'?5:6.5):8
 p.state='Departing'
 }
 p.age=0
 }else if(action==='hold'&&active){
 if(p.state==='Holding')return 'Already holding'
 p.state='Holding'
 }else if(action==='divert'&&active){
 p.start=position(p);p.state='Diverting';p.age=0;s.score-=50
 }else return 'Flight already committed'
 p.owner=0;s.phase='live'
}
function award(s,p,points){
 s.score+=points;s.notice=p.id+'  +'+points;s.ttl=2
}
export function tick(s,dt){
 if(s.phase==='vote'){s.voteTime=Math.max(0,s.voteTime-dt);return}
 if(s.phase==='ready')for(const p of s.planes)p.age+=dt
 if(s.phase!=='live')return
 s.time=Math.max(0,s.time-dt);s.ttl-=dt;s.wake=Math.max(0,s.wake-dt)
 if((s.next-=dt)<=0&&s.planes.length<5){spawn(s);s.next=s.deal==='express'?10:s.shift===2?12:16}
 s.planes=s.planes.filter(p=>{
 p.age+=dt
 if(p.remaining){
 p.remaining=Math.max(0,p.remaining-dt)
 if(!p.remaining)p.step++
 }
 if(['Inbound','Holding'].includes(p.state)){
 p.fuel-=dt*(p.state==='Holding'?.74:1)
 if(p.fuel<=0){s.lives--;s.notice=p.id+' out of fuel!';s.ttl=3;return false}
 }
 if(p.state==='Diverting'&&p.age>=3)return false
 if(p.state==='Landing'&&p.age>=p.duration){
 p.state='Taxiing';p.age=0;award(s,p,p.kind===4?200:100)
 if(p.kind===4)s.wake=6
 }else if(p.state==='Taxiing'&&p.age>4){p.state='At gate';p.age=0;p.step=0}
 else if(p.state==='Departing'&&p.age>=p.duration){award(s,p,75);if(p.kind===4)s.wake=6;return false}
 return true
 })
 if(s.lives<=0||s.time<=0&&s.shift===2)s.phase='over'
 else if(s.time<=0){s.phase='vote';s.voteTime=15}
}
const line=(a,b,k)=>a.map((x,i)=>x+(b[i]-x)*k)
// Keep significant turns, independent of the frequency of pointer events.
export function simplify(samples,tolerance=.85){
 const indices=[0,samples.length-1]
 while(indices.length<11){
 let best=tolerance,insert,index
 for(let j=1;j<indices.length;j++){
 const [x,z]=samples[indices[j-1]],end=samples[indices[j]]
 const dx=end[0]-x,dz=end[1]-z
 for(let i=indices[j-1]+1;i<indices[j];i++){
 const [u,v]=samples[i],t=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz||1)))
 const d=Math.hypot(u-x-t*dx,v-z-t*dz)
 if(d>best){best=d;insert=j;index=i}
 }
 }
 if(!insert)break
 indices.splice(insert,0,index)
 }
 return indices.slice(1).map(i=>samples[i])
}
const cache=new WeakMap()
export function curve(p){
 if(p.start&&cache.has(p))return cache.get(p)
 const start=p.start||position(p),a=(p.entryAge??p.age)*.47+p.slot
 const nodes=[new Vector3(...start)]
 const entry=fix(p.seed,p.route)
 const via=p.path?.map(([x,z])=>[x,3.6,z])||[entry]
 if(!p.path&&start[0]<-15){
 // Move the entry west as the orbit nears the marker, leaving room to turn.
 via[0]=[-19-Math.min(8,(-15-start[0])*1.5),3,entry[2]]
 }
 const join=new Vector3(-18,2,.65)
 for(const v of via){
 const q=new Vector3(...v)
 if(q.distanceTo(nodes.at(-1))>1.6&&q.distanceTo(join)>2)nodes.push(q)
 }
 // Avoid a hairpin when a stroke ends on the runway itself.
 if(nodes.length>1&&nodes.at(-1).x>-18&&Math.abs(nodes.at(-1).z-.65)<3)nodes.pop()
 if(nodes.at(-1).x>-21)nodes.push(new Vector3(-24,2.9,p.route*4.5+.65))
 // Round sudden direction reversals by moving the corner onto its inside arc.
 for(let i=1;i<nodes.length-1;i++){
 const q=nodes[i],left=nodes[i-1].clone().sub(q),right=nodes[i+1].clone().sub(q)
 const cut=Math.min(3,left.length()*.35,right.length()*.35)
 const bend=left.normalize().dot(right.normalize())
 if(bend>.1)q.addScaledVector(left,cut*bend*.5).addScaledVector(right,cut*bend*.5)
 }
 nodes.push(join,new Vector3(-8,.38,.65))
 const tangents=nodes.map((q,i)=>{
 if(!i){
 const heading=new Vector3(6.2*Math.cos(a),0,-4.7*Math.sin(a)).normalize()
 return nodes[1].clone().sub(q).normalize().lerp(heading,.28).normalize()
 }
 if(i>=nodes.length-2)return new Vector3(1,-.162,0).normalize()
 const incoming=q.clone().sub(nodes[i-1]).normalize(),outgoing=nodes[i+1].clone().sub(q).normalize()
 const bisector=incoming.clone().add(outgoing)
 if(bisector.length()<.5)return new Vector3(-1,0,0)
 return bisector.normalize()
 })
 const c=new CurvePath()
 for(let i=1;i<nodes.length;i++){
 const u=nodes[i-1],v=nodes[i],h=Math.min(7,u.distanceTo(v)*.39)
 const seg=new CubicBezierCurve3(u,u.clone().addScaledVector(tangents[i-1],h),v.clone().addScaledVector(tangents[i],-h),v)
 seg.arcLengthDivisions=36
 c.add(seg)
 }
 if(p.start)cache.set(p,c)
 return c
}
export function approach(p,t){return curve(p).getPoint(Math.max(0,Math.min(1,t))).toArray()}
export function position(p){
 const t=p.age,g=p.gate
 if(p.state==='Landing'){
 const f=Math.min(1,t/p.duration)
 return f<.75?approach(p,f/.75):line([-8,.38,.65],[p.roll,.38,.65],(f-.75)*4)
 }
 if(p.state==='Taxiing')return t<1?line([p.roll,.38,.65],[p.roll+1,.38,-1.6],t):t<3?line([p.roll+1,.38,-1.6],[g,.38,-1.6],(t-1)/2):line([g,.38,-1.6],[g,.38,-3.6],Math.min(1,t-3))
 if(p.state==='At gate')return [g,.38,-3.6]
 if(p.state==='Departing'){
 const f=t/(p.duration-4)*3
 if(f<3){const i=Math.floor(f),[x,z]=line(p.track[i],p.track[i+1],f-i);return [x,.38,z]}
 const k=t-p.duration+4
 return [p.track[3][0]+k*6,.38+Math.max(0,k-2)**2,.65]
 }
 if(p.state==='Diverting')return line(p.start,[Math.sign(p.start[0])*38,6,16],t/3)
 const [x,y,z]=slots[p.slot],a=t*.47+p.slot
 return [x+6.2*Math.sin(a),y+(p.state==='Holding'?.8:0),z+4.7*Math.cos(a)]
}