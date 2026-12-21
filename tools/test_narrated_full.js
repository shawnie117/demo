'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const lang=process.argv[2]||'mr',ids=process.argv.slice(3);
const rate=process.env.DEMO_TEST_RATE||'3',mobile=process.env.DEMO_MOBILE==='1';
const capture=process.env.DEMO_CAPTURE_FRAMES==='1';
const output=path.join(__dirname,'live_shots','narrated-'+lang+(mobile?'-mobile':'')+(ids.length?'-'+ids.join('-'):''));
fs.mkdirSync(output,{recursive:true});
const phone='8356919267',wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const expected={
 f02:{pdt_name:'Rat Repellent',pdt_desc:'Rat repellent for pest control',pdt_regular_price:'1500',pdt_comm_price:'1200',pdt_warranty_period:'365',p_noofservices:'2',p_sit:'183',pdt_gst:'18'},
 f03:{amc_name:'General Pest Management',amc_desc:'GPMS AMC for 1 year',amc_duration:'365',amc_noofservices:'6',amc_sit:'61',amc_price:'2000',amc_corporate_price:'1900',amc_gst:'18'},
 f04:{ots_name:'General OTS',ots_type:'One time service',ots_desc:'For cleaning service at one time',ots_gst:'18',price_regular:'500',price_comm:'700'},
 f07:{lead_name:'Ambar Patil',lead_contact:phone,lead_desc:'New amc required',company_name:'ABC Industries'},
 f08:{followup_feedback:'Need Followup',followupfor:'Routine'},
 f10:{cust_name:'Adinath Mhaske',cust_contact:phone,cust_contact_email:'aadinath@gmail.com',alt_cust_contact:phone,cust_gstno:''},
 f13:{followup_feedback:'service pending',followupfor:'Routine'},
 f14:{emp_name:'Prajyot',emp_mob1:phone,emp_joining_date:'12/12/2012'},
 f16:{tkt_title:'Visit for service.'},
 f19:{p_quote_name:'Adinath Mhaske',p_quote_contact:phone,p_quote_subject:'Quotation for general pest management service'}
};
(async()=>{
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
  defaultViewport:mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1440,height:900},args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage(),report={lang,mobile,rate,frames:[],steps:[],errors:[],missing:[]};
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))report.missing.push({status:r.status(),url:r.url()});});
 try{
  await page.goto('http://127.0.0.1:8765/login');await page.type('[name="username"]','demo');await page.type('[name="password"]','demo123');
  await Promise.all([page.waitForNavigation(),page.click('button[type="submit"]')]);
  await page.goto('http://127.0.0.1:8765/vendor/dashboard/tour?tour=full&lang='+lang);
  await page.select('#tour-speed',rate);
  await page.evaluate(()=>{
   const a=document.querySelector('#tour-audio');window.audioSeeks=0;
   a.addEventListener('seeking',()=>window.audioSeeks++);
  });
  await page.waitForFunction(()=>typeof document.querySelector('#tour-start-btn').onclick==='function');
  await page.$eval('#tour-start-btn',button=>button.click());
  await page.waitForFunction(()=>MIB_TOUR.phase!=='idle',{timeout:5000});
  if(ids.length)await page.evaluate(id=>MIB_TOUR.goTo(MIB_TOUR.stepIds().indexOf(id)),ids[0]);
  let current='',started=Date.now(),selection=0,lastSegment=-1,seen=[],captured=new Set();
  for(;;){
   const s=await page.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    // Read the painted layout, after ResizeObserver has followed a caption resize.
    await new Promise(resolve=>setTimeout(resolve,0));
    const t=MIB_TOUR,a=document.querySelector('#tour-audio'),d=document.querySelector('#tour-frame').contentDocument,seg=t.step.narratedSegments&&t.step.narratedSegments[t.segmentIndex];
    return {id:t.step.id,phase:t.phase,error:t.lastError,complete:t.cueComplete,index:t.segmentIndex,segments:t.step.narratedSegments?.length,
      caption:document.querySelector('#tour-caption').textContent,expected:seg?.text[t.lang],time:a.currentTime,playing:t.segmentPlaying,paused:t.paused,audio:a.dataset.recording||a.currentSrc,
      timing:t.step.narration?.[t.lang]?.segments[t.segmentIndex],previousTiming:t.step.narration?.[t.lang]?.segments[t.segmentIndex-1],duration:a.duration,seeks:window.audioSeeks,url:d.location.href,body:d.body?.innerText,
      popups:[...d.querySelectorAll('.datepicker-dropdown,div.datetimepicker:not(.datetimepicker-inline),.bootstrap-datetimepicker-widget,.daterangepicker')].filter(el=>el.getClientRects().length&&d.defaultView.getComputedStyle(el).visibility!=='hidden').map(el=>el.className),
      ring:t.spotlightRect(),target:t.targetRect(),stage:{width:document.querySelector('.tour-stage').clientWidth,height:document.querySelector('.tour-stage').clientHeight},
      actionFields:(seg?.actions||[]).filter(c=>['type','select','date','dateTime'].includes(c.kind)).map(c=>{const el=d.querySelector(c.selector);return {kind:c.kind,selector:c.selector,expected:c.value,label:c.label,value:el?.value,selected:el?.selectedOptions?.[0]?.textContent.trim()};}),
      fields:Object.fromEntries([...d.querySelectorAll('input[id],select[id],textarea[id]')].map(el=>[el.id,el.value])),cues:t.cueLog};
   });
   if(current!==s.id){current=s.id;started=Date.now();lastSegment=-1;seen=[];console.log('START '+current);}
   if(s.error)throw new Error(current+' '+JSON.stringify(s.error));
   if(ids.length&&s.id!==ids[selection])throw new Error('Unexpected chapter '+s.id);
   if(Date.now()-started>240000)throw new Error('Stalled '+current);
   if(s.index>=0){
    assert.equal(s.caption,s.expected,'Spoken segment caption mismatch '+current+'/'+s.index);
    if(s.index!==lastSegment){seen.push(s.index);lastSegment=s.index;}
    assert(s.audio.includes('/full-v2/'+lang+'/'+s.id+'.mp3'),'Wrong recording '+current);
    assert.equal(s.seeks,0,'Sentence playback must never seek or discard recorded speech');
    if(s.ring){
     assert(s.ring.left>=0&&s.ring.top>=0&&s.ring.left+s.ring.width<=s.stage.width+1&&s.ring.top+s.ring.height<=s.stage.height+1,'Highlight outside visible stage '+current+' '+JSON.stringify({ring:s.ring,stage:s.stage,index:s.index}));
     if(s.target&&s.cues.length&&s.cues[s.cues.length-1].finishedAt!==null)assert(Math.abs(s.ring.left-Math.max(0,s.target.left-6))<=2&&Math.abs(s.ring.top-Math.max(0,s.target.top-6))<=2,'Detached highlight '+current+' '+JSON.stringify({ring:s.ring,target:s.target,cue:s.cues[s.cues.length-1]}));
    }
    const lastCue=s.cues[s.cues.length-1];
    if(lastCue&&lastCue.finishedAt!==null)assert.deepEqual(s.popups,[],'Calendar remained open after '+current+'/'+lastCue.selector);
    if(s.playing&&!s.paused)assert(s.time>=(s.previousTiming?.pauseAt??s.timing.start)-.2&&s.time<=(s.timing.pauseAt??s.duration)+.2,'Audio escaped segment '+current+'/'+s.index+' time='+s.time);
    const key=current+'-'+String(s.index+1).padStart(2,'0');
    if(capture&&!captured.has(key)&&s.time>=Math.min(s.duration,s.timing.pauseAt??s.timing.end,s.timing.end)-.08&&(!lastCue||lastCue.finishedAt!==null)){
     for(const field of s.actionFields){
      assert(field.value!==undefined,'Missing narrated field '+key+' '+field.selector);
      if(field.kind==='type')assert.equal(field.value,String(field.expected),'Typed value '+key+' '+field.selector);
      if(field.kind==='select'&&field.label)assert(field.selected?.toLowerCase().includes(field.label.toLowerCase()),'Selected label '+key+' '+field.selector);
     }
     await page.screenshot({path:path.join(output,key+'.png')});
     captured.add(key);report.frames.push({id:key,caption:s.caption,time:s.time,url:s.url,ring:s.ring,target:s.target,fields:s.fields,actionFields:s.actionFields,cues:s.cues.filter(c=>c.segment===s.timing.id)});
    }
   }
   if(s.complete&&s.index===s.segments-1&&s.phase==='narrating'){
    assert.equal(seen.length,s.segments,'Some narration lines did not play '+current);
    if(capture)assert.equal(report.frames.filter(f=>f.id.startsWith(current+'-')).length,s.segments,'Missing end-of-segment frame evidence '+current);
    assert(s.time>=s.duration-.1,'Recording ending was cut off '+current);
    for(const [field,value]of Object.entries(expected[current]||{}))assert.equal(s.fields[field],value,current+' '+field);
    if(current==='f09')assert(s.url.includes('/vendor/dashboard')&&!s.caption.includes('Enquiry'));
    if(current==='f15')assert(/09:00\s*AM/i.test(s.body)&&/06:00\s*PM/i.test(s.body),'Attendance did not reach desktop');
    if(current==='f17'||current==='f18')assert(s.body.includes('Resolved'),'Ticket was not resolved');
    report.steps.push({id:current,segments:seen,url:s.url,fields:s.fields,cues:s.cues});
    await page.screenshot({path:path.join(output,current+'.png')});console.log('PASS '+current+' '+seen.length+' measured segments');
    if(ids.length){selection++;if(selection===ids.length)break;await page.evaluate(id=>MIB_TOUR.goTo(MIB_TOUR.stepIds().indexOf(id)),ids[selection]);}
    else {if(current==='f23')break;await page.evaluate(()=>MIB_TOUR.next());}
   }
   await wait(45);
  }
  if(!ids.length)assert.equal(report.steps.length,23);
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);console.log('PASS '+lang+' full narration audit: '+report.steps.length+' chapters');
 }catch(error){report.failure=error.stack;report.last=await page.evaluate(()=>({id:MIB_TOUR.step.id,index:MIB_TOUR.segmentIndex,body:document.querySelector('#tour-frame').contentDocument.body?.innerText,html:document.querySelector('#tour-frame').contentDocument.querySelector('table')?.outerHTML})).catch(()=>null);await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});console.error('FAIL '+error.message);process.exitCode=1;}
 finally{fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
