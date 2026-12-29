// Generates one German MP3 per course item with ElevenLabs, for each voice.
// Voices used: f=v3V1d2rk6528UrLKRuy8 (Susi), m=aTTiK3YzK3dXETpuDE2h (Ben), model eleven_multilingual_v2.
// Usage: [COURSE=kueche] EL_MODEL=eleven_multilingual_v2 node scripts/make-audio.mjs <voiceKey>=<voiceId> [<voiceKey>=<voiceId> ...]
// The API key is added to requests by the session's proxy (network secret), so none is read here.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const MODEL=process.env.EL_MODEL||'eleven_turbo_v2_5';
// COURSE is the course folder relative to the repo root (default: the restaurant course at the root).
const ROOT=new URL(`../${process.env.COURSE?process.env.COURSE.replace(/\/?$/,'/'):''}`,import.meta.url);
const html=readFileSync(new URL('index.html',ROOT),'utf8');
const src=html.slice(html.indexOf('const UNITS=['),html.indexOf('\n];',html.indexOf('const UNITS=['))+3);
const N=(g,w,en,pl,tip)=>({k:'n',g,w,de:g+' '+w,en,pl,tip});
const P=(de,en,tip,alt)=>({k:'p',de,en,tip,alt});
const S=(de,en,tip)=>({k:'s',de,en,tip});
const G=(q,a,o,en,why)=>({k:'g',q,a,o,en,why,de:q.replace('___',a)});
const UNITS=new Function('N','P','S','G',src+'return UNITS;')(N,P,S,G);
const hash=s=>{let x=5381;for(const c of s)x=((x*33)^c.codePointAt(0))>>>0;return x.toString(36)};
const items=UNITS.flatMap(u=>u.items.map(it=>({id:u.id+'_'+hash(it.de),de:it.de})));

// Text the voice reads instead, where the written form is misread (numbers).
const SAY={'Das macht 34 Euro.':'Das macht vierunddreißig Euro.','200 Gramm Mehl':'zweihundert Gramm Mehl'};
const voices=process.argv.slice(2).map(a=>a.split('='));
if(!voices.length){console.error('give voiceKey=voiceId pairs');process.exit(1)}
let made=0,skipped=0;
for(const [key,vid] of voices){
  const dir=new URL(`audio/${key}/`,ROOT);mkdirSync(dir,{recursive:true});
  for(const it of items){
    const out=new URL(`${it.id}.mp3`,dir);
    if(existsSync(out)){skipped++;continue}
    const body=JSON.stringify({text:SAY[it.de]||it.de,model_id:MODEL,language_code:'de',voice_settings:{stability:0.6,similarity_boost:0.8,speed:0.95}});
    for(let t=1;;t++){
      try{
        execFileSync('curl',['-sS','--fail-with-body','-X','POST',
          `https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_64`,
          '-H','Content-Type: application/json','-H','xi-api-key: placeholder',
          '--data-binary','@-','-o',out.pathname],{input:body,stdio:['pipe','inherit','inherit']});
        made++;break;
      }catch(e){if(t>=4)throw e;execFileSync('sleep',[String(2**t)])}
    }
  }
}
writeFileSync(new URL('audio/manifest.json',ROOT),JSON.stringify({model:MODEL,voices:Object.fromEntries(voices.map(v=>[v[0],v[1]])),count:items.length}));
console.log(`made ${made}, already there ${skipped}, items ${items.length}`);
