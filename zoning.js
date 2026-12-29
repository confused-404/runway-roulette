// Logical parcels live in planning coordinates. Only waterfront lots bend with
// the river. The old survey meets the newer airport grid at a diagonal.
export function planCity(seed,deal=''){
 const enabled=id=>Array.isArray(deal)?deal.includes(id):deal===id
 const side=seed%2?1:-1
 const phase=(seed*0.61803398875%1)*Math.PI*2
 const core=seed%3===0?2:7
 const split=-24+(Math.floor(seed/7)%3)
 const east=28.5+(Math.floor(seed/11)%3)*.5
 const clamp=t=>Math.max(0,Math.min(1,t))
 const bank=z=>2.1*Math.sin(z*.19+phase)+.44*Math.sin(z*.38+phase)
 function world(x,z){
 const riverWeight=clamp((x-11)/5.5)*clamp((34-x)/10)
 const oldSurvey=clamp((-x-11)/8)*clamp((side*z-7)/10)
 return [x+bank(z)*riverWeight-3.4*oldSurvey,z]
 }
 const streets=[],blocks=[],loops=[]
 const line=(a,b)=>{
 const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*1.5)
 return Array.from({length:n+1},(_,i)=>world(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))
 }
 const road=(a,b,kind='local')=>streets.push({kind,path:line(a,b)})
 function block(x,z,u,v,use){
 const corners=[[x,z],[u,z],[u,v],[x,v]]
 const boundary=corners.flatMap((a,i)=>line(a,corners[(i+1)%4]).slice(0,-1))
 const id='parcel:'+x+','+z
 const residential=['terrace','suburb','mixed','estates'].includes(use)
 const height={core:3.65,mixed:1.68,casino:4.1,quay:1.3,freight:1,depot:1,terrace:.88,suburb:.83,estates:1}[use]??.38
 blocks.push({id,x,z,u,v,use,boundary,residential,height})
 loops.push(boundary)
 }
 // A small set of trunk routes connects the bridges, airfield and city center.
 const trunks=[-18,-7,7,18]
 for(const z of trunks){
 road([-48,z],[16.5,z],'avenue')
 road([16.5,z],[23.5,z],'bridge')
 road([23.5,z],[48,z],'avenue')
 }
 for(const x of [-48,-35,-11,11,16.5,23.5,35,48]){
 road([x,-30],[x,30],Math.abs(x)===11||Math.abs(x)===35?'avenue':'local')
 }
 // A district owns its internal street spacing. Only collectors continue
 // across district boundaries. Blocks share streets instead of duplicating them.
 function grid(xs,zs,land){
 for(const x of xs.slice(1,-1))road([x,zs[0]],[x,zs.at(-1)])
 for(const z of zs.slice(1,-1))road([xs[0],z],[xs.at(-1),z])
 for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
 const x=xs[i-1],u=xs[i],z=zs[j-1],v=zs[j]
 block(x,z,u,v,land((x+u)/2,(z+v)/2,i,j))
 }
 }
 for(const sign of [-1,1]){
 const rows=(...zs)=>zs.map(z=>sign*z).sort((a,b)=>a-b)
 if(sign===side){
 const spine=seed%3===0?[-11,-6,-2,2,6,11]:[-11,-5,0,4,7.5,11]
 grid(spine,rows(7,10.5,14.5,18),(x,z,i,j)=>{
 if(i===2&&j===2)return 'square'
 return Math.hypot(x-core,z-side*12)<5.5?'core':'mixed'
 })
 grid([-35,-29,-23,-17,-11],rows(7,12.5,18),(x,z,i,j)=>{
 if(i===3&&Math.abs(z)<12)return enabled('casino')?'casino':'reserve'
 return i===4?'mixed':'terrace'
 })
 }else{
 grid([-35,split,-11],rows(7,18),()=> 'suburb')
 grid([-11,-3,4,11],rows(7,12,18),(x,z,i,j)=>i===1&&Math.abs(z)<12?'sports':i===3?'mixed':'terrace')
 }
 grid([11,16.5],rows(7,12,18),()=>sign===side?'mixed':'park')
 grid([23.5,35],rows(7,18),()=>sign===side?'suburb':'park')
 grid([-35,-25,-15,-5,5,11,16.5],rows(18,24,30),(x,z)=>Math.abs(x-core)<8&&sign===side?'mixed':'terrace')
 grid([23.5,35],rows(18,30),()=> 'suburb')
 }
 grid([-35,split,-11],[-7,7],(x,z,i)=>i===1?'suburb':enabled('estates')?'estates':'greenbelt')
 grid([11,16.5],[-7,0,7],(x,z,i,j)=>j===1?'freight':enabled('cargo')?'depot':'yard')
 grid([23.5,east,35],[-7,0,7],(x,z,i)=>i===1?'quay':'mixed')
 for(const xs of [[-48,-35],[35,48]])grid(xs,[-30,-18,-7,7,18,30],()=> 'suburb')
 for(const z of [-30,30]){
 road([-48,z],[16.5,z]);road([23.5,z],[48,z])
 }
 // Through traffic follows long avenues, including crossings of the river.
 for(const [x,u] of [[-35,-11],[-11,11],[11,35],[-35,35]]){
 for(const [z,v] of [[-18,-7],[7,18],[-7,7]]){
 const corners=[[x,z],[u,z],[u,v],[x,v]]
 const route=corners.flatMap((a,i)=>line(a,corners[(i+1)%4]).slice(0,-1))
 loops.push(route,route.slice().reverse())
 }
 }
 // The depot brings trucks between the quay and the airport. Use the
 // outer bridge for inbound traffic and the inner one for the return.
 const quay=[[11,-7],[23.5,-7],[23.5,7],[11,7]]
 const haul=quay.flatMap((a,i)=>line(a,quay[(i+1)%4]).slice(0,-1))
 const zoneAt=(x,z)=>blocks.find(b=>x>=b.x&&x<b.u&&z>=b.z&&z<b.v)?.use
 return {seed,side,core,world,line,blocks,streets,loops,haul,zoneAt}
}