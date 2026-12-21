'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {root,readPlan}=require('./narrated_full_plan');
const {makeSegments}=require('./narration_timing');
const args=process.argv.slice(2);
const arg=(name,fallback)=>{const i=args.indexOf('--'+name);return i<0?fallback:args[i+1];};
const langs=arg('lang','mr,hi').split(',');
const ids=arg('ids','').split(',').filter(Boolean);
const chapters=readPlan().filter(c=>!ids.length||ids.includes(c.id));
const output=path.resolve(arg('output',path.join(root,'_build/assets/tour/audio/full-v2')));
const model='eleven_v4_turbo',voice='hpp4J3VqNfWAUOO0d1Us';
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const cost=text=>Math.ceil(Array.from(text).length*.5);
const pending=[];
for(const lang of langs){
  if(!['mr','hi'].includes(lang))throw new Error('Only Marathi and Hindi are in this recording plan.');
  for(const c of chapters){
    const file=path.join(output,lang,c.id+'.json');
    if(fs.existsSync(file)){
      const old=JSON.parse(fs.readFileSync(file));
      if(old.sourceHash!==hash(c.text[lang]))throw new Error('Stale recording '+lang+'/'+c.id+'; keep it backed up and use a fresh output folder.');
      if(fs.existsSync(path.join(output,lang,c.id+'.mp3')))continue;
    }
    if(fs.existsSync(path.join(output,lang,c.id+'.alignment.json')) && fs.existsSync(path.join(output,lang,c.id+'.mp3'))){
      throw new Error('Paid recording retained for '+lang+'/'+c.id+'. Run tools/retime_narrated_audio.js to recover its metadata before generating again.');
    }
    pending.push({lang,chapter:c,credits:cost(c.text[lang])});
  }
}
console.log(JSON.stringify({mode:args.includes('--go')?'generate':'plan',chapters:chapters.length,clips:pending.length,estimatedCredits:pending.reduce((n,p)=>n+p.credits,0),model,voice,speed:.88,output}));
if(!args.includes('--go'))process.exit(0);

async function main(){
  const pool=[];
  const keys=(process.env.ELEVENLABS_API_KEYS||process.env.ELEVENLABS_API_KEY||'').split(',').map(k=>k.trim()).filter(Boolean);
  if(!keys.length)throw new Error('Provide ElevenLabs credentials through the environment.');
  for(let i=0;i<keys.length;i++){
    const response=await fetch('https://api.elevenlabs.io/v1/user/subscription',{headers:{'xi-api-key':keys[i]},signal:AbortSignal.timeout(20000)});
    if(!response.ok){console.log('Key '+(i+1)+' unavailable: HTTP '+response.status);continue;}
    const q=await response.json();pool.push({key:keys[i],number:i+1,left:q.character_limit-q.character_count,before:q.character_count,estimated:0});
  }
  if(pool.reduce((n,k)=>n+Math.max(0,k.left-120),0)<pending.reduce((n,p)=>n+p.credits,0))throw new Error('Insufficient available quota for this batch. No audio was requested.');
  for(const task of pending){
    const {chapter:c,lang,credits}=task,text=c.text[lang];
    let response,holder;
    for(;;){
      holder=pool.find(k=>k.left>=credits+120);
      if(!holder)throw new Error('No account has enough quota for '+lang+'/'+c.id);
      response=await fetch('https://api.elevenlabs.io/v1/text-to-speech/'+voice+'/with-timestamps?output_format=mp3_44100_128',{
        method:'POST',headers:{'xi-api-key':holder.key,'content-type':'application/json'},signal:AbortSignal.timeout(120000),
        body:JSON.stringify({text,model_id:model,language_code:lang,apply_text_normalization:'off',voice_settings:{stability:.62,similarity_boost:.75,style:0,use_speaker_boost:true,speed:.88}})
      });
      if([401,403,429].includes(response.status)){console.log('Key '+holder.number+' unavailable for generation: HTTP '+response.status);holder.left=0;continue;}
      if(!response.ok)throw new Error('Generation '+lang+'/'+c.id+' failed: HTTP '+response.status+' '+(await response.text()).slice(0,160));
      break;
    }
    const result=await response.json(),alignment=result.alignment;
    const folder=path.join(output,lang);fs.mkdirSync(folder,{recursive:true});
    // Persist the paid response before inspecting timings: a validation failure
    // must not cause a second paid request just to recover the same recording.
    fs.writeFileSync(path.join(folder,c.id+'.mp3'),Buffer.from(result.audio_base64,'base64'));
    fs.writeFileSync(path.join(folder,c.id+'.alignment.json'),JSON.stringify({sourceHash:hash(text),alignment}));
    if(!alignment||alignment.characters.join('')!==text)throw new Error('Original-text alignment mismatch for '+lang+'/'+c.id+'; paid response retained.');
    const segments=makeSegments(c,lang,alignment);
    const data={version:1,sourceHash:hash(text),audioHash:hash(fs.readFileSync(path.join(folder,c.id+'.mp3'))),model,voice,speed:.88,language:lang,segments,creditsEstimated:credits};
    fs.writeFileSync(path.join(folder,c.id+'.json'),JSON.stringify(data,null,2)+'\n');
    holder.left-=credits;holder.estimated+=credits;
    console.log('OK '+lang+'/'+c.id+' '+segments.length+' segments; '+credits+' estimated credits; account '+holder.number);
    await pause(400);
  }
  for(const holder of pool){
    const response=await fetch('https://api.elevenlabs.io/v1/user/subscription',{headers:{'xi-api-key':holder.key},signal:AbortSignal.timeout(20000)});
    if(response.ok){const q=await response.json();console.log(JSON.stringify({account:holder.number,estimatedSpent:holder.estimated,measuredChange:q.character_count-holder.before,remaining:q.character_limit-q.character_count}));}
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
