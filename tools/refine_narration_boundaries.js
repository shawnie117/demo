'use strict';
// Analyze existing recordings; no generation calls and no changes to MP3 bytes.
const fs=require('fs'),path=require('path'),cp=require('child_process');
const {root}=require('./narrated_full_plan');
let boundaries=0,quiet=0;
for(const lang of ['mr','hi'])for(let number=1;number<=23;number++){
 const id='f'+String(number).padStart(2,'0');
 const prefix=path.join(root,'_build/assets/tour/audio/full-v2',lang,id);
 const data=JSON.parse(fs.readFileSync(prefix+'.json'));
 const pcm=cp.execFileSync('ffmpeg',['-v','error','-i',prefix+'.mp3','-ac','1','-ar','16000','-f','s16le','pipe:1'],{maxBuffer:20*1024*1024});
 const size=160,frames=[];
 for(let offset=0;offset+size*2<=pcm.length;offset+=size*2){
  let sum=0;for(let i=0;i<size;i++){const sample=pcm.readInt16LE(offset+i*2)/32768;sum+=sample*sample;}
  frames.push(Math.sqrt(sum/size));
 }
 for(let i=0;i<data.segments.length;i++){
  const s=data.segments[i],next=data.segments[i+1];
  if(!next){s.pauseAt=null;continue;}
  boundaries++;
  const target=(s.end+next.start)/2;
  const from=Math.max(s.start+.1,s.end-.16),to=Math.min(next.end,next.start+.16);
  let best=null,run=-1;
  for(let f=Math.floor(from*100);f<=Math.ceil(to*100);f++){
   if(frames[f]!==undefined&&frames[f]<.0035){if(run<0)run=f;}
   else if(run>=0){
    const duration=(f-run)*.01,mid=(f+run)*.005;
    if(duration>=.04&&(!best||Math.abs(mid-target)<Math.abs(best.mid-target)))best={mid,duration};
    run=-1;
   }
  }
  // No quiet gap: let the recording continue naturally. Do not manufacture
  // an interruption in speech just to force an extra reading pause.
  s.pauseAt=best?Number(best.mid.toFixed(3)):null;
  if(best)quiet++;
 }
 data.continuous=true;
 fs.writeFileSync(prefix+'.json',JSON.stringify(data,null,2)+'\n');
}
console.log('Measured '+quiet+' quiet gaps across '+boundaries+' sentence boundaries; remaining boundaries play continuously. MP3 files unchanged.');
