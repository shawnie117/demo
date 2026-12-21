'use strict';
// Derive action and character times from the paid response without regenerating speech.
function makeSegments(chapter,lang,alignment){
 const text=chapter.text[lang];
 if(!alignment||alignment.characters.join('')!==text)throw new Error('Original-text alignment mismatch '+chapter.id+'/'+lang);
 const starts=alignment.character_start_times_seconds,ends=alignment.character_end_times_seconds;
 let offset=0;
 return chapter.segments.map(segment=>{
  const line=segment.text[lang],count=Array.from(line).length;
  const start=starts[offset],end=ends[offset+count-1];
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw new Error('Invalid segment '+segment.id);
  const marker=lang==='mr'?'मध्ये ':'में ';
  let valueIndex=line.indexOf(marker);valueIndex=valueIndex<0?0:valueIndex+marker.length;
  const action=segment.actions.find(c=>c.kind==='type');
  const aliases={
   mr:{'365':'तीनशे पासष्ट','2':'दोन','6':'सहा','18':'अठरा','1500':'पंधराशे','1200':'बाराशे','2000':'दोन हजार','1900':'एकोणीसशे','500':'पाचशे','700':'सातशे','1000':'एक हजार','12/12/2012':'बारा डिसेंबर'},
   hi:{'365':'तीन सौ पैंसठ','2':'दो','6':'छह','18':'अठारह','1500':'पंद्रह सौ','1200':'बारह सौ','2000':'दो हजार','1900':'उन्नीस सौ','500':'पाँच सौ','700':'सात सौ','1000':'एक हजार','12/12/2012':'बारह दिसंबर'}
  };
  const alias=action&&aliases[lang][String(action.value)];
  if(alias&&line.indexOf(alias)>=0)valueIndex=line.indexOf(alias);
  const timeAt=index=>starts[offset+Array.from(line.slice(0,index)).length];
  const result={id:segment.id,start,end,at:timeAt(valueIndex)};
  if(action){
   const value=String(action.value),literal=line.indexOf(value);
   if(literal>=0){
    result.typingTimes=Array.from(value).map((_,i)=>starts[offset+Array.from(line.slice(0,literal)).length+i]);
   }else if(/^\d{10}$/.test(value)){
    const digits=lang==='mr'?['शून्य','एक','दोन','तीन','चार','पाच','सहा','सात','आठ','नऊ']:['शून्य','एक','दो','तीन','चार','पाँच','छह','सात','आठ','नौ'];
    let position=valueIndex;
    result.typingTimes=Array.from(value).map(digit=>{
     const found=line.indexOf(digits[Number(digit)],position);
     if(found<0)throw new Error('Spoken phone digit mismatch '+segment.id+'/'+lang);
     position=found+digits[Number(digit)].length;return timeAt(found);
    });
   }else{
    // Transliterated names, currency words, and descriptions still follow
    // the spoken value phrase, not the length of the whole explanation.
    const rest=line.slice(valueIndex),stop=rest.search(/टाकूया|असे लिहूया|लिहूया|भरूया|लिखते हैं|भरते हैं|रखते हैं/);
    const stopIndex=stop<0?line.length-1:valueIndex+stop;
    const valueEnd=Math.max(result.at+.1,Math.min(end,timeAt(stopIndex)||end));
    result.typingTimes=Array.from(value).map((_,i)=>result.at+(valueEnd-result.at)*i/Math.max(1,value.length));
   }
   result.at=result.typingTimes[0];
  }
  offset+=count+1;return result;
 });
}
module.exports={makeSegments};
