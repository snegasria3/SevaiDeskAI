import {test} from "node:test"
import assert from "node:assert/strict"
import {trusted,permitted} from "../contract.mjs"

const origin="http://127.0.0.1:8173"
const sender={origin,url:origin+"/#centre",frameId:0}
const job={type:"SET_JOB",v:1,job_id:"a".repeat(32),job_version:3,nonce:"b".repeat(32),
  service_id:"tnpsc",expires_at:301000,target_origin:"http://127.0.0.1:4174",
  confirmed_fields:{applicant_name:"SAMPLE KAVIN"}}

test("only top-level paired workspace URLs",()=>{
  assert.ok(trusted(sender))
  for(const change of [{frameId:1},{origin:"https://example.invalid"},{url:origin+"/other"},{url:origin+"/?redirect=x"}])
    assert.equal(trusted({...sender,...change}),false)
})
test("only allowlisted synthetic fields, services and fixture",()=>{
  assert.ok(permitted(job,1000))
  for(const change of [{service_id:"other"},{target_origin:origin},{extra:true},{nonce:""},
    {job_version:0},{confirmed_fields:{applicant_name:"Different"}},
    {confirmed_fields:{...job.confirmed_fields,otp:"ignored"}}])
    assert.equal(permitted({...job,...change},1000),false)
})
test("refuse expired or long-lived transfers",()=>{
  assert.equal(permitted(job,301000),false)
  assert.equal(permitted({...job,expires_at:901001},1000),false)
})

test("bind dropdown and synthetic date to the reviewed service",()=>{
  const service_id="tn-rev-201"
  const fields={...job.confirmed_fields,service:service_id,dob:"2000-01-02"}
  const valid=confirmed_fields=>permitted({...job,service_id,confirmed_fields},1000)
  assert.ok(valid(fields))
  assert.equal(valid({...fields,dob:"2000-02-30"}),false)
  assert.equal(valid({...fields,service:"tnpsc"}),false)
  assert.equal(permitted({...job,confirmed_fields:{...fields,service:"tnpsc"}},1000),false)
})
