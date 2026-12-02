// Builds the real quiz components with a fixture-only Supabase boundary.
// Run with node; open http://localhost:9040. No production APIs are used.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
const {build}=await import(pathToFileURL(process.env.ESBUILD_MODULE).href);
const root=fileURLToPath(new URL('../../../',import.meta.url));
const mockClient=`
export function createClient(){return {
  rpc:async(name,args)=>{const r=await fetch('/fixture-rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args??{})});return r.json();},
  from:()=>({delete:()=>({eq:async(_,id)=>(await fetch('/fixture-delete/'+id,{method:'POST'})).json()})}),
  storage:{from:()=>({upload:async()=>{const r=await fetch('/fixture-upload',{method:'POST'});return r.json();},getPublicUrl:path=>({data:{publicUrl:'/fixture-image.svg?'+path}})})}
};}`;
const result=await build({absWorkingDir:root,stdin:{contents:`import React from 'react'; import {createRoot} from 'react-dom/client'; import {QuizConfig} from './src/components/admin/quiz-config'; import {KnowledgeGate} from './src/components/onboarding/knowledge-gate'; const student=location.pathname==='/student';createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-5xl p-4"><h1 className="mb-6 text-2xl font-bold">${'Onboarding Setup — disposable verification'}</h1>{student?<KnowledgeGate studentId="fixture-student" onboardingToken="fixture-token" onComplete={()=>{window.fixtureCompleted=true;}}/>:<QuizConfig/>}<a className="mt-8 block underline" href="/elsewhere">Leave setup</a></main>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"development"'},plugins:[{name:'fixture-client',setup(b){b.onResolve({filter:/(supabase\/client$|^\.\/client$)/},()=>({path:'fixture-client',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:mockClient,loader:'js'}));}}]});
let questions, calls, failSave=false, failUpload=false;
function reset(){calls=[];failSave=false;failUpload=false;questions=['text_choice','photo_grid'].map((type,index)=>({id:'fixture-'+index,title:index?'Uniform & Appearance':'Patient Confidentiality',rule_text:'Read the policy before answering.',instruction:'Select every policy violation.',question_type:type,is_active:true,sort_order:(index+1)*10,answers:Array.from({length:index?4:3},(_,i)=>({id:`fixture-${index}-answer-${i}`,label:`Review label ${i+1}`,image_url:index?'/fixture-image.svg':null,option_text:index?null:`Choice ${i+1}`,reason:`Explanation ${i+1}`,is_active:index?true:i<2,is_non_compliant:i===0,sort_order:(i+1)*10}))}));}
reset();
const cssDir=new URL('../../../.next/static/css/',import.meta.url);
const cssNames=await readdir(cssDir).catch(()=>[]);
const css=(await Promise.all(cssNames.filter(n=>n.endsWith('.css')).map(n=>readFile(new URL(n,cssDir),'utf8')))).join('\n');
createServer(async(req,res)=>{
 const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
 let body='';for await(const chunk of req)body+=chunk;
 if(req.url==='/fixture-state')return json({questions,calls});
 if(req.url==='/fixture-control'){const options=JSON.parse(body);if(options.reset)reset();if('failSave'in options)failSave=options.failSave;if('failUpload'in options)failUpload=options.failUpload;return json({ok:true});}
 if(req.url.startsWith('/fixture-rpc/')){
   const name=req.url.split('/').pop();calls.push(name);const args=JSON.parse(body);
   if(name==='get_quiz_configuration')return json({data:questions,error:null});
   if(name==='save_quiz_question'){
     if(failSave)return json({data:null,error:{message:'Fixture save failed. Please try again.'}});
     const q=args.p_question;const existing=questions.find(x=>x.id===q.id);const id=q.id??crypto.randomUUID();
     const saved={...q,id,sort_order:existing?.sort_order??Math.max(0,...questions.map(x=>x.sort_order))+10,answers:q.answers.map((a,i)=>({...a,id:a.id??crypto.randomUUID(),sort_order:(i+1)*10}))};
     questions=questions.filter(x=>x.id!==id).concat(saved).sort((a,b)=>a.sort_order-b.sort_order);return json({data:saved,error:null});
   }
   if(name==='reorder_quiz_questions'){questions=args.p_ids.map((id,i)=>({...questions.find(q=>q.id===id),sort_order:(i+1)*10}));return json({data:null,error:null});}
 }
 if(req.url.startsWith('/fixture-delete/')){calls.push('delete');questions=questions.filter(q=>q.id!==req.url.split('/').pop());return json({error:null});}
 if(req.url==='/fixture-upload'){calls.push('upload');await new Promise(r=>setTimeout(r,500));return json({error:failUpload?{message:'Fixture upload failed'}:null});}
 if(req.url.startsWith('/fixture-image.svg')){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="420" height="320"><rect width="420" height="320" fill="#d6e0e5"/><text x="90" y="165" font-size="24">Practice photo</text></svg>');}
 if(req.url==='/bundle.js'){res.setHeader('Content-Type','application/javascript');return res.end(result.outputFiles[0].contents);}
 if(req.url==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css);}
 if(req.url.startsWith('/api/')){calls.push(req.url);return json({success:true,email:'fixture@example.com'});}
 res.setHeader('Content-Type','text/html');res.end('<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
}).listen(9040,'127.0.0.1',()=>console.log('Fixture-only quiz verification: http://localhost:9040'));
