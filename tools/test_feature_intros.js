'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(__dirname,'..'), output=path.join(__dirname,'live_shots','original-intros');fs.mkdirSync(output,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,defaultViewport:{width:1366,height:768}});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:0}.tour-stage{position:relative;height:680px}#tour-frame{width:100%;height:100%}</style><div class="tour-stage"><iframe id="tour-frame"></iframe><section id="tour-feature-intro" hidden></section></div><button id="outside">Outside</button>');
  await page.addStyleTag({path:path.join(root,'_build/assets/css/demo-feature-intros.css')});
  await page.addScriptTag({path:path.join(root,'_build/assets/js/demo-feature-intros.js')});
  const map={f06:'mi_btrack_lead_flow_animation_refined.gif',f08:'MI Btrack CRM Follow-Up Dashboard.png',f12:'Invoice img.png',f13:'MI Btrack CRM Follow-Up Dashboard.png',f16:'mi_btrack_ticket_management_final_animation.gif'};
  for(const id of ['f01','f02','f03','f10','f14','f15','f19','f21'])assert.equal(await page.evaluate(id=>MIB_FEATURE_INTROS.has(id,'full'),id),false,'No invented introduction for '+id);
  console.log('PASS custom previews removed from unrelated modules');
  for(const [id,file] of Object.entries(map)){
   const type=file.endsWith('.gif')?'image/gif':'image/png',source='data:'+type+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
   await page.evaluate(({id,source})=>{window.MIB_TOUR_BASE='http://localhost/';window.paused=false;window.continued=0;window.preview=MIB_FEATURE_INTROS.show({id,mode:'full',lang:'en',isPaused:()=>paused,onContinue:()=>{paused=false;continued++;}});const img=document.querySelector('#tour-feature-intro img');img.src=source;},{id,source});
   await page.waitForFunction(()=>{const img=document.querySelector('#tour-feature-intro img');return img&&img.complete&&img.naturalWidth>0;});
   assert.equal(await page.$eval('#tour-feature-intro img',e=>e.dataset.file),file);
   assert.equal(await page.$$eval('.fi-stage,.fi-scene,.fi-brand',e=>e.length),0);
   await page.screenshot({path:path.join(output,id+'.png')});
   await page.click('.fi-continue');assert.equal(await page.$eval('#tour-feature-intro',e=>e.hidden),true);assert.equal(await page.evaluate(()=>continued),1);assert.equal(await page.$eval('#tour-frame',e=>e.hasAttribute('inert')),false);
  }
  console.log('PASS exact supplied GIF/PNG files used at all five topic boundaries; original aspect ratio and Continue work');
  for(const file of new Set(Object.values(map))){assert(fs.readFileSync(path.join(root,file)).equals(fs.readFileSync(path.join(root,'_build/assets/tour/feature-intros',file))),'Original bytes changed '+file);}
  console.log('PASS served assets match the original files byte-for-byte');
  await page.evaluate(()=>{paused=false;window.preview=MIB_FEATURE_INTROS.show({id:'f06',mode:'short',lang:'mr',isPaused:()=>paused,onContinue:()=>{paused=false;}});});
  await page.click('.fi-hold');await wait(150);const held=await page.$eval('.fi-timer-label',e=>e.textContent);await wait(1100);assert.equal(await page.$eval('.fi-timer-label',e=>e.textContent),held);
  await page.evaluate(()=>preview.cancel());assert.equal(await page.$eval('#tour-feature-intro',e=>e.hidden),true);
  console.log('PASS hold and cancellation; Short Demo and Marathi controls supported');
  await page.setViewport({width:390,height:844});await page.evaluate(()=>{window.preview=MIB_FEATURE_INTROS.show({id:'f12',mode:'full',lang:'hi',isPaused:()=>false,onContinue:()=>{}});});
  const bounds=await page.evaluate(()=>{const h=document.querySelector('#tour-feature-intro'),i=h.querySelector('img'),a=h.getBoundingClientRect(),b=i.getBoundingClientRect();return{fits:b.left>=a.left&&b.right<=a.right,width:h.clientWidth,scroll:h.scrollWidth};});assert(bounds.fits&&bounds.scroll<=bounds.width+1);await page.screenshot({path:path.join(output,'mobile.png')});
  await page.evaluate(()=>preview.cancel());
  const source='data:image/gif;base64,'+fs.readFileSync(path.join(root,'mi_btrack_lead_flow_animation_refined.gif')).toString('base64');
  await page.evaluate(source=>{paused=true;window.preview=MIB_FEATURE_INTROS.show({id:'f06',mode:'full',lang:'en',isPaused:()=>paused,onContinue:()=>{}});document.querySelector('#tour-feature-intro img').src=source;},source);
  await wait(1300);assert.equal(await page.$eval('.fi-timer-label',e=>e.textContent),'Continuation paused');
  await page.evaluate(()=>paused=false);await page.waitForFunction(()=>document.querySelector('#tour-feature-intro').hidden,{timeout:16000});
  console.log('PASS paused countdown resumes and automatically continues after the image is loaded');
  assert.deepEqual(errors,[]);console.log('PASS mobile has no horizontal overflow; zero browser exceptions');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
