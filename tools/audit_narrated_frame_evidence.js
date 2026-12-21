'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const {readPlan}=require('./narrated_full_plan');
const chapters=readPlan(),expected=chapters.reduce((n,c)=>n+c.segments.length,0);
for(const name of ['narrated-mr','narrated-mr-mobile','narrated-hi']){
 const folder=path.join(__dirname,'live_shots',name),report=JSON.parse(fs.readFileSync(path.join(folder,'report.json')));
 assert(!report.failure,name+' did not complete: '+report.failure);
 assert.equal(report.steps.length,23,name+' chapters');assert.equal(report.frames.length,expected,name+' frames');
 let values=0,dates=0,selections=0;const visualOnly=[];
 for(const chapter of chapters)for(const segment of chapter.segments){
  const frame=report.frames.find(f=>f.id===segment.id);assert(frame,'Missing '+name+'/'+segment.id);
  assert(fs.existsSync(path.join(folder,segment.id+'.png')),'Missing screenshot '+segment.id);
  assert.equal(frame.caption,segment.text[report.lang],'Caption '+segment.id);
  for(const action of segment.actions||[]){
   if(!['type','select','date','dateTime'].includes(action.kind))continue;
   const match=action.selector.match(/#([\w-]+)$/);
   if(!match){visualOnly.push(segment.id+' '+action.selector);continue;}
   const actual=frame.fields[match[1]];assert(actual!==undefined,'Missing field '+name+'/'+segment.id+' '+action.selector);
   if(action.kind==='type'){assert.equal(actual,String(action.value),'Value '+name+'/'+segment.id);values++;}
   else if(action.kind==='select'){assert(actual!==''&&actual!=='0','No selected option '+name+'/'+segment.id);selections++;}
   else {assert(/\d{2}-[\w]+-\d{4}/.test(actual),'Date '+name+'/'+segment.id);dates++;}
  }
 }
 console.log('PASS '+name+': '+expected+' frames, '+values+' exact typed values, '+selections+' selected values, '+dates+' dates.');
 console.log('Visual-only selectors: '+visualOnly.join('; '));
}
