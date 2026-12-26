import {permitted,target,trainingField} from "./contract.mjs"
const $=id=>document.getElementById(id)
const store=chrome.storage.session
const {job}=await store.get("job")
let scan=null
function reset(message){
 scan=null
 $("preview").hidden=true
 $("approve").checked=false
 $("apply").disabled=true
 $("status").textContent=message
}
async function inspect(action){
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  if(!tab?.id||tab.url!==target)throw Error()
  const current=(await store.get("job")).job
  if(!permitted(current)||current.nonce!==job.nonce||current.job_version!==job.job_version)throw Error()
  if(action==="fill"&&(!scan||scan.tab!==tab.id||!$("approve").checked))throw Error()
  const [r]=await chrome.scripting.executeScript({target:action==="scan"?{tabId:tab.id}:{tabId:tab.id,documentIds:[scan.document]},func:trainingField,args:[action,scan?.field??null,current.confirmed_fields]})
  if(!r.result)throw Error()
  if(action==="scan"){
   reset("Review the matched empty fields. Rescan each new step.")
   $("mapping").textContent=r.result.map(row=>row.label+" → "+row.value).join(" · ")
   scan={tab:tab.id,document:r.documentId,field:r.result}
   $("preview").hidden=false
  }else reset("Filled and rechecked. No submission.")
 }catch{reset("Stopped. Check the training tab and any partially filled fields before rescanning.")}
}
if(permitted(job)){
 $("job").textContent=job.service_id.toUpperCase()+" · #"+job.job_id.slice(0,6)+" · "+new Date(job.expires_at).toLocaleTimeString()
 $("scan").disabled=false
 reset("Local training form only")
}else reset("No active transfer")
$("scan").onclick=()=>inspect("scan")
$("approve").onchange=()=>{$("apply").disabled=!$("approve").checked}
$("apply").onclick=()=>inspect("fill")
$("clear").onclick=async()=>{await store.remove("job");location.reload()}
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="session"&&changes.job)location.reload()})
