export const target="http://127.0.0.1:4174/browser-form.html"
const sources=["http://127.0.0.1:8172","http://127.0.0.1:8173","http://127.0.0.1:5173"]
export function trusted(sender){
 return sender.frameId===0 && sources.includes(sender.origin) && [sender.origin+"/",sender.origin+"/#centre"].includes(sender.url)
}
const services=["tn-rev-103","tnpsc","tn-rev-201","dge-sslc","tn-rev-501","tn-emp-503"]
const opaque=v=>typeof v==="string" && /^[a-zA-Z0-9_-]{32}$/.test(v)
export function permitted(m, now=Date.now()){
 return !!m && m.v===1 && m.type==="SET_JOB" && Object.keys(m).length===9 &&
 opaque(m.job_id) && opaque(m.nonce) && Number.isSafeInteger(m.job_version) && m.job_version>0 &&
 services.includes(m.service_id) && m.target_origin==="http://127.0.0.1:4174" &&
 Number.isSafeInteger(m.expires_at) && m.expires_at>now && m.expires_at<=now+900000 &&
 m.confirmed_fields?.applicant_name==="SAMPLE KAVIN" && Object.entries(m.confirmed_fields).every(([key,value])=>
 key==="applicant_name" || (key==="dob" && value==="2000-01-02" && ["tn-rev-103","tn-rev-201","tn-emp-503"].includes(m.service_id)) || (key==="service"&&value===m.service_id))
}

// Serialized by chrome.scripting. Always rediscover and validate before writing.
export function trainingField(action,expected,values){
 if(location.href!=="http://127.0.0.1:4174/browser-form.html"||window.top!==window)return null
 const rules={
  applicant_name:["Applicant name","text",["applicant","person"],["SAMPLE KAVIN"]],
  dob:["Date of birth","date",["when"],["2000-01-02"]],
  service:["Service","select-one",["service"],["tn-rev-103","tnpsc","tn-rev-201","dge-sslc","tn-rev-501","tn-emp-503"]]
 }
 function resolve(key){
  const [label,type,ids]=rules[key]
  const options=[...document.querySelectorAll("input,select")].filter(el=>el.name===key||[...(el.labels??[])].some(l=>l.textContent.trim()===label))
  if(options.length!==1)return null
  const el=options[0]
  if(el.name!==key||!ids.includes(el.id)||el.type!==type||el.labels?.length!==1||el.labels[0].textContent.trim()!==label||
   el.matches(":disabled")||el.readOnly||el.value||el.autocomplete!=="off"||el.placeholder||
   el.closest("[hidden],[inert],[aria-hidden=true]")||el.hasAttribute("aria-label")||el.hasAttribute("aria-labelledby")||
   !el.checkVisibility({opacityProperty:true,visibilityProperty:true})||el.getBoundingClientRect().width<11||el.getBoundingClientRect().height<11||
   document.querySelectorAll("#"+el.id).length!==1)return null
  if(type==="select-one"&&[...el.options].filter(o=>!o.disabled&&!o.hidden&&o.value===values[key]&&o.text===values[key]).length!==1)return null
  return el
 }
 const map=[]
 for(const [key,[label,, ,allowed]] of Object.entries(rules)){
  if(!Object.hasOwn(values,key)||!allowed.includes(values[key]))continue
  const el=resolve(key)
  if(el)map.push({key,id:el.id,label,value:values[key]})
 }
 if(!map.length)return null
 if(action==="scan")return map
 if(action!=="fill"||!Array.isArray(expected)||map.length!==expected.length||map.some((r,i)=>Object.keys(r).some(k=>r[k]!==expected[i]?.[k])))return null
 for(const row of map){
  const el=resolve(row.key)
  if(!el||el.id!==row.id)return null
  const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto,"value").set.call(el,row.value)
  for(const type of ["input","change"])el.dispatchEvent(new Event(type,{bubbles:true}))
 }
 return map.every(r=>document.getElementById(r.id)?.value===r.value)?map:null
}
