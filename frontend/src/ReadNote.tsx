import {useEffect,useState} from "react"
import {api,type Language,type Job} from "./api"

type Extraction={source:"income"|"intake";page:number;mode:string;values:{name:string|null;dob:string|null;monthly:number|null}}

export function ReadNote({job,lang}:{job:Job;lang:Language}){
 const [file,setFile]=useState<File>()
 const [available,setAvailable]=useState(false)
 const [consent,setConsent]=useState(false)
 const [reading,setReading]=useState(false)
 const [result,setResult]=useState<Extraction>()
 const [error,setError]=useState(false)
 const t=(ta:string,en:string)=>lang==="ta"?ta:en
 const path="jobs/"+job.id
 useEffect(()=>{api<{documents:boolean}>("assistant/capabilities").then(r=>setAvailable(r.documents)).catch(()=>setAvailable(false))},[])
 async function read(remote:boolean){
 if(!file||reading)return
 setReading(true);setError(false);setResult(undefined)
 try{
 const res=await api<Extraction>(path+"/read-note?version="+job.version+(remote?"&mode=sarvam&consent=true":""),{method:"POST",body:file,signal:AbortSignal.timeout(100000)})
 setResult(res)
 }catch{setError(true)}finally{setReading(false)}
 }
 return <details className="note">
 <summary>{t("மாதிரி PDF படிக்க","Read a sample PDF")}</summary>
 <p>{t("கீழே உள்ள பயிற்சிக் கோப்பை மட்டும் பதிவிறக்கி, மாற்றாமல் தேர்ந்தெடுக்கவும்.","Download the training note below and choose that unchanged file. Never select a personal document.")}</p>
 <a href={"/api/"+path+"/studio/sample/income?version="+job.version} download>{t("வருமான மாதிரி PDF","Get sample income PDF")} ↓</a>
 <input type="file" aria-label={t("மாதிரி PDF","Sample PDF")} accept="application/pdf" disabled={reading} onChange={e=>{setFile(e.target.files?.[0]);setResult(undefined);setConsent(false);setError(false)}}/>
 <button disabled={!file||reading} onClick={()=>read(false)}>{t("உள்ளூரில் படி","Read locally")}</button>
 {available&&<><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t("இந்தப் பயிற்சி PDF-ஐ Sarvam-க்கு அனுப்ப ஒப்புக்கொள்கிறேன். கோப்பும் முடிவும் இயல்பாக 45 நாட்கள் சேமிக்கப்படும். இங்கு நீக்கினாலும் அங்கு நீங்காது.","I consent to send this synthetic PDF to Sarvam. The default retention for files and results is 45 days. Local deletion does not remove vendor copies.")}</label>
 <button disabled={!file||reading||!consent} onClick={()=>read(true)}>Document AI · Extract</button></>}
 <div aria-live="polite">{reading?t("படிக்கிறது…","Reading…"):error?t("அசல் மாதிரிக் கோப்புடன் உள்ளூரில் மீண்டும் முயலவும்.","Try the original sample with the local reader."):result&&<p>{result.mode==="local"?t("உள்ளூர்","Local"):"Sarvam"} · {t("பக்கம்","Page")} {result.page} · {t("உறுதிப்படுத்தப்படவில்லை","Unconfirmed")}<br/>{result.values.name??"—"} · {result.values.dob??"—"} · ₹{result.values.monthly??"—"}</p>}</div>
 </details>
}
