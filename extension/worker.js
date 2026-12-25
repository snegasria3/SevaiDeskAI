import {trusted, permitted} from "./contract.mjs"
const store=chrome.storage.session
let queue=Promise.resolve()
async function handle(m,sender){
 if(!trusted(sender)||m?.v!==1||JSON.stringify(m).length>1024)return {ok:false}
 if(m.type==="PING"&&Object.keys(m).length===2)return {ok:true}
 if(m.type==="CLEAR_JOB"&&Object.keys(m).length===2){
  await store.remove("job")
  return {ok:true}
 }
 if(!permitted(m))return {ok:false}
 const {job,used=[]}=await store.get(["job","used"])
 const recent=used.filter(r=>r.until>Date.now())
 if(recent.length>=100 || recent.some(r=>r.nonce===m.nonce || (r.id===m.job_id&&r.version>m.job_version)) ||
 (job?.job_id===m.job_id && job.job_version>m.job_version))return {ok:false}
 recent.push({nonce:m.nonce,id:m.job_id,version:m.job_version,until:m.expires_at})
 await chrome.alarms.create("ttl-"+m.nonce,{when:m.expires_at})
 await store.set({job:m,used:recent})
 return {ok:true}
}
chrome.runtime.onMessageExternal.addListener((message,sender,reply)=>{
 queue=queue.then(()=>handle(message,sender)).then(reply,()=>reply({ok:false}))
 return true
})
chrome.alarms.onAlarm.addListener(()=>{
 queue=queue.then(async()=>{
  const {job,used=[]}=await store.get(["job","used"])
  if(job&&!permitted(job))await store.remove("job")
  await store.set({used:used.filter(record=>record.until>Date.now())})
 })
})
