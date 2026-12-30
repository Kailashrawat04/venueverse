import { chromium } from "playwright";
import { origin,id } from "./http.mjs";
import assert from "node:assert/strict";
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined});
try {
 const context=await browser.newContext({ignoreHTTPSErrors:true});
 const page=await context.newPage();
 await page.goto(origin+"/api/session");
 const outcome=await page.evaluate(async(show)=>{
  const {csrf}=await (await fetch("/api/session")).json();
  const socket=new WebSocket("wss://"+location.host+"/live?"+show);
  const close=new Promise(resolve=>socket.onclose=e=>resolve(e.code));
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;setTimeout(()=>reject(Error("no socket")),10000)});
  const r=await fetch("/api/session",{method:"DELETE",headers:{"X-CSRF":csrf}});
  return [r.status,await Promise.race([close,new Promise(resolve=>setTimeout(()=>resolve(0),10000))])];
 },id());
 assert.deepEqual(outcome,[200,1008]);
 console.log("PASS logout revoked the open socket (1008)");
}finally{await browser.close()}

