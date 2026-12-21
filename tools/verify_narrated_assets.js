'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process'),vm=require('vm');
const {root,readPlan,phone}=require('./narrated_full_plan');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'_build/assets/js/demo-tour-content.js'),'utf8'),sandbox);
const content=sandbox.window.MIB_TOUR_CONTENT;
assert.equal(content.full.length,23);let recordings=0,segments=0;
for(const chapter of readPlan()){
 const step=content.full.find(s=>s.id===chapter.id);assert(step,'Missing screen '+chapter.id);
 for(const lang of ['mr','hi']){
  const prefix=path.join(root,'_build/assets/tour/audio/full-v2',lang,chapter.id);
  const timing=JSON.parse(fs.readFileSync(prefix+'.json'));
  assert.equal(timing.sourceHash,hash(chapter.text[lang]),'Script drift '+lang+'/'+chapter.id);
  assert.equal(timing.audioHash,hash(fs.readFileSync(prefix+'.mp3')),'Audio drift '+lang+'/'+chapter.id);
  assert.equal(step.text[lang],chapter.text[lang]);assert.equal(timing.segments.length,chapter.segments.length);
  let lastEnd=-1;
  assert.equal(timing.continuous,true,'Missing continuous-playback metadata '+lang+'/'+chapter.id);
  assert.equal(JSON.stringify(step.narration[lang].segments),JSON.stringify(timing.segments),'Embedded timings differ '+lang+'/'+chapter.id);
  for(const s of timing.segments){
   assert(s.start>=lastEnd-.01&&s.end>s.start,s.id+' times');lastEnd=s.end;
   if(s.pauseAt!==null)assert(Number.isFinite(s.pauseAt)&&s.pauseAt>s.start,s.id+' quiet boundary');
   if(s.typingTimes){assert(s.typingTimes.every((t,i)=>t>=s.start&&t<=s.end&&(i===0||t>=s.typingTimes[i-1])),s.id+' character times');}
  }
  cp.execFileSync('ffmpeg',['-v','error','-i',prefix+'.mp3','-f','null','-'],{stdio:['ignore','ignore','pipe']});
  recordings++;segments+=timing.segments.length;
 }
}
console.log('PASS '+recordings+' recordings decode; all '+segments+' sentence timings match scripts and audio hashes');
const backup=path.join(root,'artifacts/audio-before-narrated-full-20261017/audio');let backedUp=0;
function checkBackup(dir,relative=''){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const name=path.join(relative,entry.name),file=path.join(dir,entry.name);
  if(entry.isDirectory())checkBackup(file,name);else{
   assert.equal(hash(fs.readFileSync(file)),hash(fs.readFileSync(path.join(root,'_build/assets/tour/audio',name))),'Old audio changed '+name);backedUp++;
  }
 }
}
if(fs.existsSync(backup)){checkBackup(backup);console.log('PASS all '+backedUp+' original audio-pack files match the backup');}
const oldSandbox={window:{}};
vm.runInNewContext(cp.execFileSync('git',['show','HEAD:_build/assets/js/demo-tour-content.js'],{cwd:root,encoding:'utf8',maxBuffer:2000000}),oldSandbox);
assert.equal(JSON.stringify(content.short),JSON.stringify(oldSandbox.window.MIB_TOUR_CONTENT.short).replace(/4515554454|4578325451|4152488895|2254632584|8546951251/g,phone));
for(const step of content.full)assert.equal(step.text.en,oldSandbox.window.MIB_TOUR_CONTENT.full.find(s=>s.id===step.id).text.en);
console.log('PASS Short Demo changed only for the requested phone number; English narration retained');
console.log('PASS all 23 Full Demo screens remain included, including Team Reports');
