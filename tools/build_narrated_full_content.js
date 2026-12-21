'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const {root,readPlan}=require('./narrated_full_plan');
const file=path.join(root,'_build/assets/js/demo-tour-content.js');
const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox);
const content=sandbox.window.MIB_TOUR_CONTENT;
const partial=process.argv.includes('--partial');
for(const chapter of readPlan()){
  const step=content.full.find(s=>s.id===chapter.id);
  if(!step)throw new Error('Missing screen '+chapter.id);
  step.narratedSegments=chapter.segments;
  step.narration={};
  for(const lang of ['mr','hi']){
    const relative='assets/tour/audio/full-v2/'+lang+'/'+chapter.id;
    const metadata=path.join(root,'_build',relative+'.json');
    if(!fs.existsSync(metadata)){if(partial)continue;throw new Error('Missing recording '+lang+'/'+chapter.id);}
    const timing=JSON.parse(fs.readFileSync(metadata));
    const hash=crypto.createHash('sha256').update(chapter.text[lang]).digest('hex');
    if(hash!==timing.sourceHash||timing.segments.length!==chapter.segments.length)throw new Error('Stale narration '+lang+'/'+chapter.id);
    if(timing.segments.some((s,i)=>s.id!==chapter.segments[i].id||!Number.isFinite(s.at)||s.at<s.start||s.at>s.end))throw new Error('Invalid segment timings '+lang+'/'+chapter.id);
    step.narration[lang]={url:relative+'.mp3?v='+timing.audioHash.slice(0,12),segments:timing.segments};
    step.text[lang]=chapter.text[lang];
  }
  step.narratedSetup=chapter.id==='f07'?[{kind:'type',selector:'#lead_name',value:'Ambar Patil',id:'restore-lead-name'}]:[];
}
fs.writeFileSync(file,'/* Generated: Full narration from FULL_DEMO_NARRATION_REVIEW_MR_HI.md; English and Short Demo retained. */\n(function(w){\n  w.MIB_TOUR_CONTENT = '+JSON.stringify(content,null,2)+';\n})(window);\n');
console.log('Built '+content.full.length+' Full chapters with '+(partial?'available staged':'complete Marathi/Hindi')+' measured narration.');
