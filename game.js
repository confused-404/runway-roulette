export const types=[
 ['Jet','#2986ff',62,8],['Commuter','#ff5245',78,10],['Budget','#ffb71c',44,8],['Student','#a663ef',84,13],['Heavy','#10bbaa',75,11]
]
const slots=[[-15,3.6,-.7],[13,2.6,4.1],[3.9,2.7,11.6],[-11,2.3,-6],[-5,2,10]]
function spawn(s){
 const slot=slots.findIndex((_,i)=>!s.planes.some(p=>p.slot===i))
 if(slot<0)return
 const n=s.count++,kind=n<3?n:s.deal==='cargo'&&n%3===0?4:s.deal==="budget"&&n%2===0?2:(n+Math.floor(n/4))%4
 s.planes.push({id:['SK','FL','BJ','ST','MC'][kind]+(101+n*17),slot,kind,state:'Inbound',fuel:types[kind][2],age:0,owner:0})
}
export function fresh(){
 const s={time:240,score:0,lives:3,planes:[],count:0,next:18,wake:0,deal:'',phase:'ready',notice:'',ttl:0}
 for(let i=0;i<3;i++)spawn(s)
 return s
}
export const services=['Bags','Fuel','Tug']
export function busy(s){return s.planes.find(p=>['Landing','Departing'].includes(p.state))}
export function command(s,id,action,who){
 const p=s.planes.find(p=>p.id===id)
 if(!p||!['ready','live'].includes(s.phase))return
 if(p.owner&&p.owner!==who)return 'Another controller has this flight'
 const active=['Inbound','Holding'].includes(p.state)
 if(action==='service'&&p.state==='At gate'){
 if(p.remaining||p.step>=services.length)return 'Already assigned'
 if(s.planes.some(a=>a.remaining&&a.step===p.step))return services[p.step]+' crew busy'
 p.remaining=3
 }else if(action==='clear'){
 if(p.state==='At gate'&&p.step<services.length)return 'Finish ground service first'
 if(!active&&p.state!=='At gate')return 'Already cleared'
 if(busy(s))return 'Runway occupied'
 if(s.wake>0&&p.kind!==4)return 'Wait for the wake to clear'
 if(active){
 const gate=[-3,1,5].find(x=>!s.planes.some(a=>a.gate===x))
 if(gate===undefined)return 'Gates full! Launch a departure'
 p.gate=gate;p.start=position(p);p.state='Landing'
 }else p.state='Departing'
 p.age=0
 }else if(action==='hold'&&active){
 if(p.state==='Holding')return 'Already holding'
 p.state='Holding';p.age=0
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
 if(s.phase!=='live')return
 s.time=Math.max(0,s.time-dt);s.ttl-=dt;s.wake=Math.max(0,s.wake-dt)
 if(!s.deal&&s.time<=180){s.phase='vote';s.voteTime=15;return}
 if((s.next-=dt)<=0&&s.planes.length<5){spawn(s);s.next=s.time<120?11:16}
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
 if(p.state==='Landing'&&p.age>=types[p.kind][3]){
 p.state='Taxiing';p.age=0;award(s,p,p.kind===4?200:100)
 if(p.kind===4)s.wake=6
 }else if(p.state==='Taxiing'&&p.age>4){p.state='At gate';p.age=0;p.step=0}
 else if(p.state==='Departing'&&p.age>=8){award(s,p,75);if(p.kind===4)s.wake=6;return false}
 return true
 })
 if(s.time<=0||s.lives<=0)s.phase='over'
}
export function approach([x,y,z],t){
 const u=1-t
 return [u*u*u*x+3*u*u*t*(x>0?x-3:x-1)+3*u*t*t*(-14)-8*t*t*t,u*y+.38*t,u*u*z+(.65)*(1-u*u)]
}
export function position(p){
 const t=p.age, gate=p.gate
 const line=(a,b,k)=>a.map((x,i)=>x+(b[i]-x)*k)
 if(p.state==='Landing'){
 const f=t/types[p.kind][3]
 return f<.6?approach(p.start,f/.6):line([-8,.38,.65],[7,.38,.65],(f-.6)/.4)
 }
 if(p.state==='Taxiing')return t<1.5?line([7,.38,.65],[7,.38,-2.6],t/1.5):line([7,.38,-2.6],[gate,.38,-2.6],(t-1.5)/2.5)
 if(p.state==='At gate')return [gate,.38,-2.6]
 if(p.state==='Departing')return t<2?line([gate,.38,-2.6],[-6,.38,-2.6],t/2):t<3?line([-6,.38,-2.6],[-6,.38,.65],t-2):[-6+(t-3)*4.6,.38+Math.max(0,t-5)**2*.55,.65]
 if(p.state==='Diverting')return line(p.start,[Math.sign(p.start[0])*24,6,13],t/3)
 const [x,y,z]=slots[p.slot],a=t*(p.state==='Holding'?.65:.19)
 return [x+Math.sin(a)*1.15,y+(p.state==='Holding'?.8:0),z+1.1*(Math.cos(a)-1)]
}
