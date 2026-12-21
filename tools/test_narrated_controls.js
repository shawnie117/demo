'use strict';
const assert=require('assert'),puppeteer=require('puppeteer-core');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/login');await page.type('[name="username"]','demo');await page.type('[name="password"]','demo123');
  await Promise.all([page.waitForNavigation(),page.click('button[type="submit"]')]);
  await page.goto('http://127.0.0.1:8765/vendor/dashboard/tour?tour=full&lang=mr');await page.$eval('#tour-start-btn',button=>button.click());
  await page.evaluate(()=>MIB_TOUR.goTo(6));
  await page.waitForFunction(()=>{const input=document.querySelector('#tour-frame').contentDocument.querySelector('#lead_contact');return MIB_TOUR.segmentIndex===1&&input&&input.value.length>=2&&input.value.length<9;},{timeout:60000});
  const sample=()=>page.evaluate(()=>({time:document.querySelector('#tour-audio').currentTime,index:MIB_TOUR.segmentIndex,value:document.querySelector('#tour-frame').contentDocument.querySelector('#lead_contact')?.value,paused:MIB_TOUR.paused}));
  await page.locator('#tour-play').click();await page.waitForFunction(()=>MIB_TOUR.paused);const frozen=await sample();await wait(1000);const after=await sample();
  assert(frozen.paused,'Pause button did not pause');
  assert.equal(after.value,frozen.value,JSON.stringify({frozen,after}));assert.equal(after.index,frozen.index);assert(Math.abs(after.time-frozen.time)<.12);
  await page.locator('#tour-play').click();await page.waitForFunction(()=>document.querySelector('#tour-frame').contentDocument.querySelector('#lead_contact')?.value==='8356919267');
  console.log('PASS digit-by-digit phone typing and audio pause/resume together');
  await page.locator('#tour-replay').click();await page.waitForFunction(()=>MIB_TOUR.segmentIndex===0&&MIB_TOUR.segmentPlaying);
  assert.equal((await sample()).value,'');console.log('PASS Replay restores blank phone and matching first sentence');
  await page.select('#tour-language','hi');await page.waitForFunction(()=>MIB_TOUR.lang==='hi'&&MIB_TOUR.segmentIndex===0&&MIB_TOUR.segmentPlaying);
  assert(await page.$eval('#tour-audio',a=>a.dataset.recording.includes('/hi/f07.mp3')));console.log('PASS language switch selects measured Hindi narration');
  await page.locator('#tour-control').click();const manual=await sample();await wait(800);assert(Math.abs((await sample()).time-manual.time)<.12);
  await page.locator('#tour-control').click();await page.waitForFunction(()=>!MIB_TOUR.manual&&MIB_TOUR.segmentIndex===0&&MIB_TOUR.segmentPlaying);console.log('PASS Take control freezes tour; Return restarts the scene');
  await page.locator('#tour-prev').click();await page.waitForFunction(()=>MIB_TOUR.step.id==='f06'&&MIB_TOUR.segmentPlaying);console.log('PASS Previous restores its own scene and recording');
  await page.setRequestInterception(true);page.on('request',request=>request.url().includes('/full-v2/hi/f03.mp3')?request.respond({status:404,body:'missing'}):request.continue());
  await page.evaluate(()=>MIB_TOUR.goTo(2));await page.waitForFunction(()=>MIB_TOUR.phase==='error');
  assert(await page.$eval('#tour-error',e=>getComputedStyle(e).display!=='none'));assert(!await page.$eval('#tour-audio',a=>!a.paused));
  console.log('PASS missing recording stops audio and displays recovery');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
