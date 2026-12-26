export const target="http://127.0.0.1:4174/browser-form.html"
const sources=["http://127.0.0.1:8172","http://127.0.0.1:8173","http://127.0.0.1:5173"]
export function trusted(sender){
 return sender.frameId===0 && sources.includes(sender.origin) && [sender.origin+"/",sender.origin+"/#centre"].includes(sender.url)
}
const opaque=v=>typeof v==="string" && /^[a-zA-Z0-9_-]{32}$/.test(v)
export function permitted(m, now=Date.now()){
 return !!m && m.v===1 && m.type==="SET_JOB" && Object.keys(m).length===9 &&
 opaque(m.job_id) && opaque(m.nonce) && Number.isSafeInteger(m.job_version) && m.job_version>0 &&
 ["tn-rev-103","tnpsc"].includes(m.service_id) && m.target_origin==="http://127.0.0.1:4174" &&
 Number.isSafeInteger(m.expires_at) && m.expires_at>now && m.expires_at<=now+900000 &&
 m.confirmed_fields?.applicant_name==="SAMPLE KAVIN" && Object.keys(m.confirmed_fields).length===1
}

// Serialized by chrome.scripting. This function has no dependency on its enclosing module.
export function trainingField(action,expectedId,value){
 if(location.href!=="http://127.0.0.1:4174/browser-form.html"||window.top!==window)return null
 const matches=[...document.querySelectorAll('input')].filter(el=>{
  const label=el.labels?.length===1?el.labels[0].textContent.trim():""
  return el.type==="text" && el.name==="applicant_name" && ["applicant","person"].includes(el.id) &&
  label==="Applicant name" && !el.matches(":disabled") && !el.readOnly && !el.value &&
  el.autocomplete==="off" && !el.placeholder && !el.closest("[hidden],[inert],[aria-hidden=true]") &&
  !el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby") &&
  el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && el.getBoundingClientRect().width>10 &&
  el.getBoundingClientRect().height>10
 })
 if(matches.length!==1)return null
 const el=matches[0]
 if(action==="scan")return el.id
 if(action!=="fill"||expectedId!==el.id||value!=="SAMPLE KAVIN")return null
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,value)
 for(const type of ["input","change"])el.dispatchEvent(new Event(type,{bubbles:true}))
 return el.isConnected && el.value===value && document.getElementById(expectedId)===el ? el.id:null
}
