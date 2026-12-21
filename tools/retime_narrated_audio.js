'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {root,readPlan}=require('./narrated_full_plan'),{makeSegments}=require('./narration_timing');
let count=0;
for(const chapter of readPlan())for(const lang of ['mr','hi']){
 const file=path.join(root,'_build/assets/tour/audio/full-v2',lang,chapter.id+'.json');
 const rawFile=file.replace(/\.json$/,'.alignment.json'),audioFile=file.replace(/\.json$/,'.mp3');
 if(!fs.existsSync(rawFile)||!fs.existsSync(audioFile))continue;
 const raw=JSON.parse(fs.readFileSync(rawFile));
 const sourceHash=crypto.createHash('sha256').update(chapter.text[lang]).digest('hex');
 if(raw.sourceHash!==sourceHash)throw new Error('Paid recording belongs to different source text: '+lang+'/'+chapter.id);
 const data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{version:1,sourceHash,audioHash:crypto.createHash('sha256').update(fs.readFileSync(audioFile)).digest('hex'),model:'eleven_v4_turbo',voice:'hpp4J3VqNfWAUOO0d1Us',speed:.88,language:lang,creditsEstimated:Math.ceil(Array.from(chapter.text[lang]).length*.5)};
 data.segments=makeSegments(chapter,lang,raw.alignment);
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');count++;
}
console.log('Rebuilt measured character timing for '+count+' recordings; no generation calls.');
require('./refine_narration_boundaries');
