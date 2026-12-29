import test from 'node:test'
import assert from 'node:assert/strict'
import {planCity} from './zoning.js'

test('zoning keeps the airport clear and supplies continuous road circuits',()=>{
 for(let seed=0;seed<60;seed++){
 const city=planCity(seed)
 assert.equal(city.zoneAt(0,0),undefined)
 assert.equal(city.streets.filter(s=>s.kind==='bridge').length,4)
 for(const route of [...city.loops,city.haul]){
 assert.ok(route.length>3)
 for(let j=0;j<route.length;j++){
 const [x,z]=route[j],[u,v]=route[(j+1)%route.length]
 assert.ok(Math.abs(x)>=10||Math.abs(z)>=6)
 assert.ok(Math.hypot(x-u,z-v)<1)
 }
 }
 const zones=new Set(city.blocks.map(b=>b.use))
 for(const kind of ['suburb','greenbelt','core','mixed','freight','quay','reserve'])assert.ok(zones.has(kind))
 }
})
test('a contract redevelops only its own parcel without moving the streets',()=>{
 for(const seed of [14,21,32]){
 const base=planCity(seed)
 for(const [deal,oldUse,newUse] of [['casino','reserve','casino'],['cargo','yard','depot']]){
 const after=planCity(seed,deal)
 assert.deepEqual(after.streets,base.streets)
 const changed=after.blocks.filter((b,i)=>b.use!==base.blocks[i].use)
 assert.equal(changed.length,1)
 const b=changed[0]
 assert.equal(base.zoneAt((b.x+b.u)/2,(b.z+b.v)/2),oldUse)
 assert.equal(b.use,newUse)
 }
 }
})