import {createServer} from 'node:http'
import {randomInt} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {fresh,tick,command} from './game.js'
const vite=process.argv[2]==='production'?null:await import('vite').then(v=>v.createServer({server:{middlewareMode:true,hmr:false},appType:'spa'}))
const server=createServer(vite?.middlewares||async function serve(req,res){
 const path=req.url.split('?')[0]
 if(!/^\/(assets\/[\w.-]+)?$/.test(path))return res.writeHead(404).end()
 try{
 const data=await readFile('dist'+(path==='/'?'/index.html':path))
 res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.woff2')?'font/woff2':'text/html')
 res.end(data)
 }catch{res.writeHead(404).end()}
})
const rooms=new Map()
function send(c,data){if(c.readyState===1)c.send(JSON.stringify(data))}
function resolveVote(r){
 if(r.game.phase!=='vote'||(r.game.voteTime>0&&!r.players.every(c=>c.vote)))return
 const votes=r.players.map(c=>c.vote).filter(Boolean)
 r.game.deal=votes.filter(v=>v==='cargo').length>votes.length/2?'cargo':'budget'
 if(r.game.deal==='budget'){r.game.score+=300;r.game.next=0}
 r.game.phase='live'
}
function broadcast(r){
 const data={game:r.game,crew:r.players.map(({id,selected,vote})=>({id,selected,vote}))}
 for(const c of r.players)send(c,data)
}
new WebSocketServer({server,path:'/play',maxPayload:1024}).on('connection',(c,req)=>{
 let code=req.url.split('?')[1]
 if(code==='new'){
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 do{code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')}while(rooms.has(code))
 }else if(!rooms.has(code))return c.close(4004)
 if(!/^[A-Z0-9]{6}$/.test(code))return c.close(4000)
 const r=rooms.get(code)||{players:[],game:fresh()}
 if(r.players.length>=5)return c.close(4001)
 rooms.set(code,r)
 c.selected=r.game.planes[0]?.id; c.id=[1,2,3,4,5].find(i=>!r.players.some(a=>a.id===i))
 r.players.push(c);send(c,{id:c.id,code});broadcast(r)
 c.on('message',raw=>{
 let msg
 try{msg=JSON.parse(raw)}catch{return}
 if(!msg||typeof msg!=='object')return
 const {action,id,to}=msg,s=r.game,p=s.planes.find(a=>a.id===id)
 if(action==='select'&&p)c.selected=id
 else if(action==='vote'&&s.phase==='vote'&&['budget','cargo'].includes(to)){c.vote=to;resolveVote(r)}
 else if(action==='reset'&&s.phase==='over'){r.game=fresh();for(const a of r.players)a.vote=null}
 else if(action==='pause'&&['live','paused'].includes(s.phase))s.phase=s.phase==='live'?'paused':'live'
 else if(action==='pass'&&p&&(!p.owner||p.owner===c.id)){
 const other=r.players.find(a=>a.id===to)
 if(other){p.owner=to;other.selected=id;send(other,{focus:id})}
 }else{
 const error=command(s,id,action,c.id)
 if(error)send(c,{error})
 }
 broadcast(r)
 })
 c.on('close',()=>{
 r.players=r.players.filter(a=>a!==c)
 for(const p of r.game.planes)if(p.owner===c.id)p.owner=0
 if(!r.players.length)rooms.delete(code)
 else{resolveVote(r);broadcast(r)}
 })
})
setInterval(()=>{for(const r of rooms.values()){
 tick(r.game,.1)
 resolveVote(r)
 if(['live','vote'].includes(r.game.phase)||r.last!==r.game.phase)broadcast(r)
 r.last=r.game.phase
}},100)
server.listen(Number(process.env.PORT??5173),'0.0.0.0',()=>console.log('Listening on port '+server.address().port))
