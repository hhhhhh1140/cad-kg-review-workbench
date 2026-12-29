import {openPDF,renderPage,imageOf,extract,recognizeRegionCrop} from './recognition.js?v=20261216a';
import {
  STANDARDS_INDEX, REVIEW_STATES, FUNCTIONAL_ROLES,
  buildEDM, runDesignReview, evaluateShaftHoleFit, evaluateToleranceStackup, runVersionDiffReview, exportReviewMarkdown,
  formatDimLimitDesc, computeCompletenessReport, fmtMm, fmtSignedMm
} from './review-engine.js?v=20261227a';
import { exportSubgraphAsJsonLd, exportSubgraphAsTurtle } from './ontology-kg.js?v=20261227a';
import { createKGExplorer } from './kg-explorer.js?v=20261216a';
import {
  LLM_PROVIDER_PRESETS, loadLLMConfig, saveLLMConfig, clearLLMConfig, isLLMConfigured,
  buildDrawingSystemPrompt, captureDrawingImagesForVLM, callLLMChat,
  discoverMcpTools, runAgenticLLMChat,
  runVlmFallbackExtraction, recognizeRegionWithVLM, renderChatMarkdown,
  assessSemanticMatchHealth, loadLearnedAliasProfiles, saveLearnedAliasRule,
  clearLearnedAliasProfiles, applyLearnedAliases, runSemanticNormalizationWithLLM
} from './llm-assistant.js?v=20261227a';
import {
  parseStepModel, stepDataToWorkbenchItems, parseDfmPresentation,
  runThreeSourceCrossCheck, compareStepModels, createStepWireframeViewer
} from './step-analyzer.js?v=20261218a';
import {
  detectOntologyGaps, recallEpisodicPrecedents, fetchMemoryStatus,
  submitFeedbackEvent, requestMemoryDecay, requestPropose,
  requestSandbox, requestApprove, requestReject, buildFeedbackJsonlText
} from './memory-engine.js?v=20261218a';

const $=id=>document.getElementById(id);
const patterns={
  shield:'M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6z M8 12l3 3 5-6',
  audit:'M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  upload:'M12 16V3m-5 5 5-5 5 5 M4 15v5h16v-5',
  download:'M12 3v13m-5-5 5 5 5-5 M4 16v5h16v-5',
  scan:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5 M7 12h10 M12 7v10',
  file:'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
  expand:'M4 9V4h5M4 4l6 6m10 5v5h-5m5 0-6-6',
  fit:'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4 M8 9h8v6H8z',
  minus:'M5 12h14',
  plus:'M12 5v14M5 12h14',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
  search:'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  target:'M12 2v4m10 6h-4m-6 10v-4M2 12h4 M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  chevron:'m6 9 6 6 6-6',
  ruler:'m3 15 12-12 6 6L9 21z M12 6l3 3m-6 0 2 2m-5 1 3 3',
  notes:'M5 3h14v18H5z M8 8h8m-8 4h8m-8 4h5',
  history:'M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v5l4 2',
  tag:'M3 3h8l10 10-8 8L3 11z M7 7h.1',
  check:'m4 12 5 5L20 6',
  close:'m6 6 12 12M6 18 18 6'
};
const icon=k=>'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+patterns[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(fragment(icon(el.dataset.icon))));
function fragment(s){const t=document.createElement('template');t.innerHTML=s;return t.content;}

const cats=['基本信息','料号变体','尺寸与公差','技术要求','版本记录','其他标注'];
const catIcons=['file','tag','ruler','notes','history','tag'];
const catColors=['#356844','#5d54a4','#689f38','#2e7d8a','#c6842f','#75877a'];

const SAMPLES={
  flange:{key:'6b6c28e529942e8c735645da36d74424a0db9b76846d86dc030f59a652f565c0',json:'sample/flange-housing.json',pdf:'sample/flange-housing.pdf'},
  shaftV1:{key:'19cc4b650beb47395303ab96e0c9d5f627af44f6d77851b040c71f5132ed9a6a',json:'sample/motor-shaft-v1.json',pdf:'sample/motor-shaft-v1.pdf'},
  shaftV2:{key:'11e7007e59f5fb9cbac5e8842778610c20ba447185fb031efb4c49c3376fc346',json:'sample/motor-shaft-v2.json',pdf:'sample/motor-shaft-v2.pdf'},
  bore:{key:'eb8b6f4e48fe607d99bf71a2f33bfd5b7f4fb4a27d2dd91623b464f498ba2b65',json:'sample/bearing-bore.json',pdf:'sample/bearing-bore.pdf'},
  plate:{key:'907531414b5ec8f6b5d9e9cc832bc5080add7e390609f005e42f10a9734f18f7',json:'sample/sample.json',pdf:'sample/mounting-plate.pdf'}
};
const sampleCache=new Map();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let data={name:'',pages:[],items:[]},sample,key='',pdf=null,img=null,fileBlob=null,removed=new Set(),fileURLs=[],busy=false;
let preflight=null,currentEDM=null,currentReview=null,currentCompleteness=null,currentMatchHealth=null,semBarDismissed=false;
let roleOverrides={},ruleExceptions={},relationConfirmations={},manualDecisions={};
let rightMode='review',reviewFilter='issues',selectedReviewId=null,showCoverage=true;
let mateDoc=null,diffOtherDoc=null,fitPool={shafts:[],holes:[]};
let activeStepData=null,activeStepCompareData=null,activeDfmData=null,currentThreeSource=null,stepViewerInstance=null;
let activeStepPullAxis=null,activeStepColorMode='cad';
let memoryState=null,currentDetectedGaps=[],currentRecalledPrecedents=[];
const DEMO_CFG_KEY='tuxi_demo_config_v1';
const DEMO_PRESETS={
  client_showcase:{
    active_preset:'client_showcase',
    brand_title:'图析 · Engineering Agent',
    brand_subtitle:'2D / 3D 智能审图 · IOF/QUDT 工程本体 · 研发设计评审工作台',
    hero_title:'2D / 3D CAD 智能评审 · 工业本体图谱与 AI 工程助手',
    hero_desc:'上传 2D 工程图或 3D STEP 数模，自动完成国标/企标规范审核、3D B-Rep 拔模壁厚 DFM 分析、IOF/QUDT 工程知识图谱多跳推理与历史判例召回。',
    visible_tabs:{report:true,kggraph:true,ontology:true,step3d:true,memory:false,tools:false,completeness:false,edm:false,rules:false},
    hide_demo_hint_banner:true,clean_topbar:true,hide_raw_memory_logs:true,hide_ambiguous_unknowns_in_client_mode:false,hide_settings_button_in_kiosk:false
  },
  memory_showcase:{
    active_preset:'memory_showcase',
    brand_title:'图析 · Engineering Agent',
    brand_subtitle:'2D / 3D 智能审图 · IOF/QUDT 工程本体 · 记忆与自迭代闭环',
    hero_title:'2D / 3D CAD 智能评审 · 工业本体图谱与受控自迭代平台',
    hero_desc:'融合 2D/3D 智能审图、IOF/QUDT 模块化本体、情景记忆判例召回与三道沙箱门禁受控演进，实现越用越准且 100% 可审计的工业工程智能体。',
    visible_tabs:{report:true,kggraph:true,ontology:true,step3d:true,memory:true,tools:false,completeness:false,edm:false,rules:false},
    hide_demo_hint_banner:true,clean_topbar:true,hide_raw_memory_logs:true,hide_ambiguous_unknowns_in_client_mode:false,hide_settings_button_in_kiosk:false
  },
  engineer_full:{
    active_preset:'engineer_full',
    brand_title:'图析',
    brand_subtitle:'CAD 工程图智能解析 · V2.1 知识图谱与大模型审图工作台（完整研发模式）',
    hero_title:'上传 CAD 图纸 · 自动解析审核 · 知识图谱联动与 AI 问答',
    hero_desc:'支持拖入 2D 工程图 PDF / 扫描件 / 3D STEP / 模具 DFM，完整展示提取完整度、EDM 明细、1D 尺寸链、规则全集、记忆反馈日志与四级模糊兜底救援。',
    visible_tabs:{report:true,kggraph:true,ontology:true,step3d:true,memory:true,tools:true,completeness:true,edm:true,rules:true},
    hide_demo_hint_banner:false,clean_topbar:false,hide_raw_memory_logs:false,hide_ambiguous_unknowns_in_client_mode:false,hide_settings_button_in_kiosk:false
  }
};
let demoConfig=structuredClone(DEMO_PRESETS.client_showcase);
let stackupLinks=[
  {label:'壳体内腔总宽 (增环)',sign:1,nominalMm:30.0,upperDevMm:0.15,lowerDevMm:-0.15,tolSource:'GB/T 1804-m'},
  {label:'转子叠片厚度 (减环)',sign:-1,nominalMm:24.0,upperDevMm:0.10,lowerDevMm:-0.10,tolSource:'显式公差'},
  {label:'波形垫圈压缩厚 (减环)',sign:-1,nominalMm:5.75,upperDevMm:0.08,lowerDevMm:-0.05,tolSource:'显式公差'}
];
let kgExplorer=null,llmConfig=loadLLMConfig(),chatHistories=new Map(),chatAbortCtrl=null;
let enhancedPaperView=false,autoRoiOcrPending=false;

let page=1,selected=null,filter='all',opened=new Set([cats[0],cats[1]]),limits={},marks=true,boxing=false,drag=null;
let z=1,dx=0,dy=0,base=1,pageSeq=0,docSeq=0,showTimer;

function toast(s){$('toast').textContent=s;$('toast').style.display='block';clearTimeout(showTimer);showTimer=setTimeout(()=>$('toast').style.display='none',4500);}
const idb=new Promise((resolve,reject)=>{const req=indexedDB.open('drawing-desk-review',1);req.onupgradeneeded=()=>req.result.createObjectStore('drawings');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
idb.catch(()=>{});
async function dbRead(k){const db=await idb;return new Promise((res,rej)=>{const r=db.transaction('drawings').objectStore('drawings').get(k);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
async function persist(){
  if(!key)return;
  const docKey=key,record={items:structuredClone(data.items),removed:[...removed],name:data.name,blob:fileBlob,roleOverrides,ruleExceptions,relationConfirmations,manualDecisions};
  try{const db=await idb;await new Promise((res,rej)=>{const t=db.transaction('drawings','readwrite');const s=t.objectStore('drawings');s.put(record,docKey);s.put(docKey,'current');t.oncomplete=res;t.onabort=t.onerror=()=>rej(t.error);});}
  catch{toast('浏览器未能保存本次更改，请导出报告留存。');}
}

async function fetchPresetJson(name){
  if(!sampleCache.has(name)){
    const res=await fetch(SAMPLES[name].json);
    if(!res.ok)throw Error('样图未就绪');
    sampleCache.set(name,await res.json());
  }
  return sampleCache.get(name);
}
async function loadPreset(name){
  sample=await fetchPresetJson(name);
  const dl=$('samplePdfLink');if(dl){dl.href=SAMPLES[name].pdf;dl.hidden=false;}
  return SAMPLES[name].key;
}
function isPresetKey(k){return Object.values(SAMPLES).some(s=>s.key===k);}
function syncPresetState(docKey){
  const entry=Object.entries(SAMPLES).find(([,v])=>v.key===docKey);
  const dl=$('samplePdfLink');if(dl){if(entry){dl.href=entry[1].pdf;dl.hidden=false;}else dl.hidden=true;}
  const hint=$('demoHintBar');if(hint)hint.hidden=!entry||Boolean(demoConfig?.hide_demo_hint_banner);
  if($('samplePicker'))$('samplePicker').value=entry?entry[0]:'';
}

function setBusy(flag,msg=''){
  busy=flag;for(const id of ['recognize','upload','add','export','exportMd','exportKgJson','samplePicker','quickCvEnhanceBtn','quickVlmExtractBtn']){if($(id))$(id).disabled=flag;}
  $('progress').hidden=!flag;$('list').inert=flag;$('editor').inert=flag;$('reviewList').inert=flag;
  if(flag){$('progressText').textContent=msg;$('progress').querySelector('progress').value=0;}
}
function progress(msg,fraction){$('progressText').textContent=msg;$('progress').querySelector('progress').value=Math.round(fraction*100);}
function teardown(){fileURLs.forEach(URL.revokeObjectURL);fileURLs=[];if(img)URL.revokeObjectURL(img.src);if(pdf)pdf.destroy().catch(()=>{});}

function toggleAiDock(forceState=null){
  const dock=$('aiDock'),handle=$('aiDockHandle');
  if(!dock)return false;
  const open=forceState===null?!dock.classList.contains('open'):Boolean(forceState);
  dock.classList.toggle('open',open);
  if(handle)handle.setAttribute('aria-expanded',String(open));
  if(open)renderChatMessages();
  return open;
}

function switchRightMode(mode){
  if(mode==='chat'){toggleAiDock(true);return;}
  rightMode=mode;
  for(const [m,btnId,paneId] of [['review','modeReview','reviewPane'],['extract','modeExtract','extractPane']]){
    const btn=$(btnId),pane=$(paneId);
    if(btn){btn.classList.toggle('active',mode===m);btn.setAttribute('aria-selected',String(mode===m));}
    if(pane)pane.hidden=mode!==m;
  }
  $('add').hidden=mode!=='extract';
  $('viewModeLabel').textContent=mode==='review'
    ?'图纸问题定位（点击右侧或下方问题自动缩放）'
    :'图纸提取明细定位';
  paintMarks();
}
$('modeExtract').onclick=()=>switchRightMode('extract');
$('modeReview').onclick=()=>switchRightMode('review');

function activateReportTab(tab,scroll=false){
  document.querySelectorAll('[data-reptab]').forEach(x=>{
    const on=x.dataset.reptab===tab;
    x.classList.toggle('active',on);
    x.setAttribute('aria-selected',String(on));
  });
  for(const t of ['report','kggraph','ontology','completeness','edm','step3d','memory','tools','rules']){
    const el=$('tab-'+t);if(el)el.hidden=t!==tab;
  }
  if(tab==='kggraph')setTimeout(()=>kgExplorer?.resizeAndFit(),80);
  if(tab==='step3d')setTimeout(()=>mountStep3dViewerIfNeeded(),40);
  if(tab==='memory')refreshMemoryStatus();
  if(scroll)$('reportSection')?.scrollIntoView({behavior:'smooth',block:'start'});
}

// Report Section Tabs
document.querySelector('.reptabs').onclick=e=>{
  const b=e.target.closest('[data-reptab]');if(!b)return;
  activateReportTab(b.dataset.reptab,false);
};

async function startDoc(file,docKey,record,initial=false){
  let newPdf=null,newImg=null,pages=[];
  const presetEntry=Object.entries(SAMPLES).find(([,v])=>v.key===docKey);
  if(presetEntry&&!file){
    await loadPreset(presetEntry[0]);
    pages=structuredClone(sample.pages);
  }else if(!file){
    throw Error('历史缓存图纸已失效，请重新上传');
  }else if(file.type==='application/pdf'||/\.pdf$/i.test(file.name??record?.name)){
    newPdf=await openPDF(new Uint8Array(await file.arrayBuffer()));
    try{for(let i=1;i<=newPdf.numPages;i++){const p=await newPdf.getPage(i),v=p.getViewport({scale:1});pages.push({width:v.width,height:v.height});}}
    catch(e){await newPdf.destroy();throw e;}
  }else{newImg=await imageOf(file);pages=[{width:newImg.naturalWidth,height:newImg.naturalHeight,image:newImg.src}];}
  docSeq++;teardown();pdf=newPdf;img=newImg;key=docKey;fileBlob=file||null;preflight=null;
  syncPresetState(docKey);
  const useSavedItems=record?.items&&(!isPresetKey(key)||record.items.some(i=>i.edited)||(record.removed?.length>0));
  data={name:file?.name||record?.name||sample.name,pages,items:useSavedItems?record.items:(initial&&isPresetKey(key)?structuredClone(sample.items):[])};
  removed=new Set(useSavedItems?(record?.removed??[]):[]);
  roleOverrides=record?.roleOverrides||{};
  ruleExceptions=record?.ruleExceptions||{};
  relationConfirmations=record?.relationConfirmations||{};
  manualDecisions=record?.manualDecisions||{};
  selected=null;selectedReviewId=null;page=1;filter='all';limits={};opened=new Set([cats[0],cats[1]]);
  $('search').value='';$('editor').hidden=true;cancelBox();$('filename').textContent=data.name;
  const isPDF=isPresetKey(key)||!!pdf;
  $('fileinfo').textContent=[isPDF?'PDF 工程图纸':'图纸图像',pages.length+' 页',!file&&isPresetKey(key)?'示例图纸':(file.size/1048576).toFixed(2)+' MB'].join(' · ');
  await showPage(1);renderList();await persist();
}

async function showPage(n){
  if(!data.pages[n-1])return;
  page=n;const seq=++pageSeq,p=data.pages[n-1];$('pageno').textContent=n+' / '+data.pages.length;
  $('prev').disabled=n===1;$('next').disabled=n===data.pages.length;
  if(!p.image&&pdf){
    const canvas=await renderPage(await pdf.getPage(n),3800);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));canvas.width=canvas.height=0;
    if(seq!==pageSeq)return;
    p.image=URL.createObjectURL(blob);fileURLs.push(p.image);
  }
  if(seq!==pageSeq)return;
  $('paper').src=p.image;fit();
}
function fit(){z=1;dx=dy=0;layout();}
function layout(){
  const p=data.pages[page-1];if(!p)return;
  const v=$('viewport'),s=$('sheet');
  base=Math.min((v.clientWidth-36)/p.width,(v.clientHeight-76)/p.height);
  if(base<=0)return;
  const w=p.width*base*z,h=p.height*base*z;
  dx=Math.max(-w/2,Math.min(w/2,dx));dy=Math.max(-h/2,Math.min(h/2,dy));
  s.style.width=w+'px';s.style.height=h+'px';s.style.left=((v.clientWidth-w)/2+dx)+'px';s.style.top=((v.clientHeight-h)/2+dy)+'px';
  $('zoom').textContent=Math.round(z*100)+'%';$('less').disabled=z<=.5;$('more').disabled=z>=20;
  paintMarks();
}
function zoomTo(value,point){
  const v=$('viewport'),ratio=Math.min(20,Math.max(.5,value))/z;
  const x=point?point[0]-v.clientWidth/2:0,y=point?point[1]-v.clientHeight/2:0;
  dx=x-(x-dx)*ratio;dy=y-(y-dy)*ratio;z*=ratio;layout();
}
function boxStyle(b){return 'left:'+b[0]*100+'%;top:'+b[1]*100+'%;width:'+b[2]*100+'%;height:'+b[3]*100+'%';}

function paintCoverageOverlay(){
  const co=$('covOverlay');if(!co)return;
  if(!showCoverage||boxing||!currentCompleteness||!data.items.length){co.replaceChildren();return;}
  const zonesHtml=currentCompleteness.zones.map(z=>
    `<div class="covzone" style="--zc:${z.color};${boxStyle(z.box)}"><span class="covzone-tag">${esc(z.label)} · ${z.count}项</span></div>`
  ).join('');
  const rels=currentCompleteness.relations.filter(r=>r.page===page);
  let svgHtml='';
  if(rels.length){
    const paths=rels.map(r=>{
      const x1=(r.fromBox[0]+r.fromBox[2]/2)*1000,y1=(r.fromBox[1]+r.fromBox[3]/2)*1000;
      const x2=(r.toBox[0]+r.toBox[2]/2)*1000,y2=(r.toBox[1]+r.toBox[3]/2)*1000;
      const mx=(x1+x2)/2,my=(y1+y2)/2-22;
      const stroke=r.kind==='gdt_datum'?'#2c6e3b':(r.status==='unconfirmed'?'#2c6ab0':'#5c8d3e');
      const dash=r.kind==='gdt_datum'?'':'6 4';
      return `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="2" stroke-opacity="0.72" ${dash?`stroke-dasharray="${dash}"`:''}/>`
        +`<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="3.5" fill="${stroke}"/>`
        +`<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.5" fill="${stroke}"/>`;
    }).join('');
    svgHtml=`<svg class="covsvg" viewBox="0 0 1000 1000" preserveAspectRatio="none">${paths}</svg>`;
  }
  co.innerHTML=zonesHtml+svgHtml;
}

function paintMarks(){
  paintCoverageOverlay();
  const o=$('overlay');if(!marks||boxing){o.replaceChildren();return;}
  const w=$('sheet').offsetWidth,h=$('sheet').offsetHeight;
  if(rightMode==='review'&&currentReview){
    const revItems=currentReview.results.filter(r=>r.page===page&&r.box);
    const rank={FAIL:0,UNKNOWN:1,WARNING:2,PASS:3,APPROVED_EXCEPTION:4,NOT_APPLICABLE:5};
    const sorted=[...revItems].sort((a,b)=>(rank[a.status]??9)-(rank[b.status]??9));
    const occupied=[],html=[];
    for(const r of sorted){
      const b=r.box,curr=selectedReviewId===r.id,cx=(b[0]+b[2]/2)*w,cy=(b[1]+b[3]/2)*h;
      const cls='rev-'+(r.status==='FAIL'&&r.advisoryOnly?'WARNING':r.status);
      if(!curr&&z<1.7){
        if(r.status==='PASS'&&occupied.length>=4)continue;
        if(occupied.some(([x,y])=>Math.abs(cx-x)<w*.10&&Math.abs(cy-y)<h*.10))continue;
        occupied.push([cx,cy]);
      }
      const tag=r.ruleId.replace(/^R-/,''),attrs='data-revid="'+esc(r.id)+'" title="'+esc('['+r.status+'] '+r.title+' · '+r.actualValue)+'"';
      if(!curr&&z<1.7)html.push('<button class="cluster '+cls+'" '+attrs+' style="left:'+((b[0]+b[2]/2)*100)+'%;top:'+(b[1]*100)+'%">'+esc(tag)+'</button>');
      else html.push('<button class="box '+cls+' '+(curr?'current':'')+'" '+attrs+' data-tag="'+esc(r.status+' · '+r.ruleId+' '+r.title)+'" style="'+boxStyle(b)+'"></button>');
    }
    o.innerHTML=html.join('');
    return;
  }

  const ordered=data.items.filter(i=>i.page===page&&i.box),occupied=[];
  const html=[];for(const item of ordered){
    const b=item.box,curr=selected===item.id,cx=(b[0]+b[2]/2)*w,cy=(b[1]+b[3]/2)*h;
    if(!curr&&z<1.7){
      if(occupied.some(([x,y])=>Math.abs(cx-x)<w*.13&&Math.abs(cy-y)<h*.13)||occupied.length>=14)continue;
      occupied.push([cx,cy]);
    }
    const tag=String(data.items.indexOf(item)+1).padStart(2,'0'),attrs='data-id="'+esc(item.id)+'" title="'+esc(item.label+' · '+item.value)+'"';
    if(!curr&&z<1.7)html.push('<button class="cluster" '+attrs+' style="left:'+((b[0]+b[2]/2)*100)+'%;top:'+(b[1]*100)+'%">'+tag+'</button>');
    else html.push('<button class="box '+(curr?'current':'')+'" '+attrs+' data-tag="'+esc(tag+' · '+item.label)+'" style="'+boxStyle(b)+'"></button>');
  }
  o.innerHTML=html.join('');
}

// --- Core Review Computation & Detailed Report Rendering ---
function recomputeReviewAndEDM(){
  currentEDM=buildEDM(data,preflight,roleOverrides);
  currentReview=runDesignReview(currentEDM,{exceptions:ruleExceptions,manualDecisions});
  currentCompleteness=computeCompletenessReport(currentEDM,currentReview,preflight,{
    mateLoaded:!!mateDoc,
    diffLoaded:!!diffOtherDoc,
    roleOverrides,
    relationConfirmations
  });
  const pf=$('preflightBadge');
  if(pf&&data.items.length){
    const m=currentEDM.L2_Specifications.metadata;
    pf.hidden=false;
    pf.textContent=`${currentEDM.L1_Observation.primaryMode} · ${m.sheetSize||'自适应'}`;
  }else if(pf)pf.hidden=true;

  const alerts=(currentReview.counts.FAIL||0)+(currentReview.counts.WARNING||0)+(currentReview.counts.UNKNOWN||0);
  $('auditAlertCount').textContent=alerts;
  $('repDocLabel').textContent=data.name?`当前审核对象：${data.name}（提取 ${data.items.length} 项）`:'';
  $('exportMd').disabled=busy||!data.items.length;
  if($('exportKgJson'))$('exportKgJson').disabled=busy||!data.items.length;
  if($('compTabBadge'))$('compTabBadge').textContent=data.items.length?`${currentCompleteness.overallExtractionPct}%`:'—';
  if($('ontTabBadge')){
    const sg=currentEDM?.L6_Ontology?.subgraph;
    $('ontTabBadge').textContent=(data.items.length&&sg)?`${sg.edgeCount}关系`:'—';
  }
  if($('kgGraphTabBadge')){
    const sg=currentEDM?.L6_Ontology?.subgraph;
    $('kgGraphTabBadge').textContent=(data.items.length&&sg)?`263+${sg.nodeCount}`:'263';
  }
  if($('chatContextBadge')){
    $('chatContextBadge').textContent=data.items.length
      ?`已挂载：${data.name.slice(0,18)} (${data.items.length}项 · ${alerts}待关注)`
      :'待上传图纸（可问答通用规范）';
  }

  paintCoverageOverlay();
  currentMatchHealth=assessSemanticMatchHealth(data.items,currentEDM);
  if($('aiNormalizeBtn'))$('aiNormalizeBtn').disabled=busy||!data.items.length;
  renderQualityRescueBar();
  renderSemanticMatchBar();
  renderReviewPane();
  renderPulseBar();
  renderDetailedReport();
  renderOntologyPanel();
  renderCompletenessPanel();
  renderEDMPanel();
  renderStep3dPanel();
  renderMemoryPanel();
  populateFitSelectors();
  renderDiffPanel();
  kgExplorer?.updateFromEDM(data.items.length?currentEDM:null);
}

function renderQualityRescueBar(){
  const bar=$('qualityRescueBar');if(!bar)return;
  const qd=currentEDM?.L1_Observation?.qualityDiagnostics||preflight?.qualityDiagnostics;
  const sparse=(!!pdf||!!img)&&!isPresetKey(key)&&data.items.length>0&&data.items.length<5;
  const zeroItems=(!!pdf||!!img)&&!isPresetKey(key)&&data.items.length===0&&!busy;
  if(!qd?.needsFallback&&!sparse&&!zeroItems){bar.hidden=true;return;}
  bar.hidden=false;
  const issues=qd?.issues?.length?qd.issues.join('；'):(zeroItems?'未检出有效文字流（疑似纯图像扫描件或严重模糊）':`仅提取到 ${data.items.length} 条记录，可能存在转曲或扫描模糊漏检`);
  $('rescueBarTitle').textContent=`图纸质量/图层诊断预警（清晰度 ${qd?.sharpnessScore??'—'}/100）：${issues}`;
  $('rescueBarDesc').textContent='备用方案已就绪：① 本地 CV 超采样锐化+去底灰切片重解析；② 调用多模态大模型 (VLM) 视觉兜底提取；③ 开启画布增强并直接框选关键公差 3× 精识。';
}

function renderSemanticMatchBar(){
  const bar=$('semanticMatchBar');if(!bar)return;
  const h=currentMatchHealth;
  if(!h||!data.items.length||!h.needsNormalization||semBarDismissed){bar.hidden=true;return;}
  bar.hidden=false;
  const badge=$('semMatchBadge');
  if(badge)badge.textContent=`🧩 语义匹配度 ${h.matchScorePct}%`;
  const title=$('semBarTitle');
  if(title)title.textContent=`检测到跨厂标/异构画法导致匹配度偏低（${h.reasons.join('；')}）`;
  const desc=$('semBarDesc');
  const aliasCnt=loadLearnedAliasProfiles().length;
  if(desc)desc.textContent=`点击「✨ 一键 AI 语义归类」，仅发送纯文本条目（约 1~2k tokens）完成跨厂商槽位映射与参数分组，100% 保留原图精准坐标框；本地已累计沉淀 ${aliasCnt} 条厂标别名记忆。`;
}

function renderPulseBar(){
  const bar=$('extractPulseBar');if(!bar)return;
  if(!data.items.length||!currentCompleteness){bar.hidden=true;return;}
  bar.hidden=false;
  const cp=currentCompleteness,spec=currentEDM.L2_Specifications,m=spec.metadata;
  const pct=cp.overallExtractionPct;
  const circ=2*Math.PI*22,off=circ*(1-pct/100);
  const coreHit=[m.partName,m.drawingNo||m.partCode,m.material,m.scale||data.items.some(i=>/页次/.test(i.label)),m.revision].filter(Boolean).length;
  const vs=cp.vecStats;
  const noiseInfo=vs?`已滤噪 <strong>${(vs.borderFiltered||0)+(vs.triangleFiltered||0)+(vs.duplicateFiltered||0)}</strong> 处`:`关联线 <strong>${cp.relations.length}</strong> 条`;
  bar.innerHTML=`
    <div class="pulse-left">
      <div class="ringwrap">
        <svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="22" fill="none" stroke="#364f50" stroke-width="5"/><circle cx="27" cy="27" r="22" fill="none" stroke="#d0ef92" stroke-width="5" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
        <b>${pct}%</b>
      </div>
      <div>
        <span class="pulse-title">当前图纸信息提取完整度：${pct}%（覆盖 ${cp.zones.length} 大功能分区 · 提取 ${data.items.length} 项结构化标注）</span>
        <span class="pulse-sub">原图已叠加区域覆盖框与公差-基准关系连线，下方同时透明区分「PDF已提取 / 待角色确认 / 需外部补充」三层边界</span>
      </div>
    </div>
    <div class="pulse-pills">
      <span class="ppill">标题栏 <strong>${coreHit}/5</strong></span>
      <span class="ppill">尺寸解析 <strong>${spec.dimensions.length}</strong> 项</span>
      <span class="ppill">GD&amp;T <strong>${spec.gdts.length}</strong> · 基准 <strong>${spec.datumsDefined.length}</strong></span>
      <span class="ppill">技术要求拆解 <strong>${cp.structuredNotes.length}</strong> 条</span>
      <span class="ppill">${noiseInfo}</span>
    </div>
    <button class="pulse-cta" id="jumpCompletenessBtn">查看完整度全景图 →</button>`;
  $('jumpCompletenessBtn').onclick=()=>document.querySelector('[data-reptab="completeness"]')?.click();
}

function renderCompletenessPanel(){
  const el=$('completenessPanel');if(!el)return;
  if(!data.items.length||!currentCompleteness){
    el.innerHTML='<div class="blank">上传并解析 PDF 图纸后，这里会生成当前图纸的区域提取完整度、分类构成环形图、技术要求语义拆解表与八大评审维度就绪度视图。</div>';
    return;
  }
  const cp=currentCompleteness,items=data.items;
  const pct=cp.overallExtractionPct;
  const bigC=2*Math.PI*38,bigOff=bigC*(1-pct/100);

  // Category Donut Chart SVG
  const byCat=cats.map((c,i)=>({name:c,color:catColors[i],n:items.filter(x=>x.category===c).length}));
  const dC=2*Math.PI*50;
  let acc=0;
  const segs=byCat.filter(x=>x.n>0).map(x=>{
    const len=dC*(x.n/items.length);
    const s=`<circle cx="66" cy="66" r="50" fill="none" stroke="${x.color}" stroke-width="18" stroke-dasharray="${len.toFixed(1)} ${(dC-len).toFixed(1)}" stroke-dashoffset="${(-acc).toFixed(1)}"/>`;
    acc+=len;
    return s;
  }).join('');

  const vs=cp.vecStats;
  const ls=vs?.lineStats;
  const funnelHtml=vs
    ? `<div class="vecfunnel">
        <div class="vfbox"><small>矢量图元解析量</small><b>${(vs.hLines+vs.vLines+vs.rects+vs.circles+vs.slants).toLocaleString()}</b></div>
        <div class="vfbox"><small>重复图层文字滤除</small><b>${vs.duplicateFiltered||0} 处</b></div>
        <div class="vfbox"><small>图框边标与 △ 滤除</small><b>${(vs.borderFiltered||0)+(vs.triangleFiltered||0)} 处</b></div>
      </div>
      ${ls?`<div class="linegrid">
        <div class="linebox"><small>粗实线 (轮廓候选)</small><b>${ls.thick.toLocaleString()}</b></div>
        <div class="linebox"><small>细实线 (尺寸/引线)</small><b>${ls.thin.toLocaleString()}</b></div>
        <div class="linebox"><small>虚线/点划线 (中心/隐藏)</small><b>${ls.dashed.toLocaleString()}</b></div>
        <div class="linebox"><small>箭头/三角图元候选</small><b>${ls.arrows.toLocaleString()}</b></div>
        <div class="linebox"><small>45°剖面线候选</small><b>${ls.hatch.toLocaleString()}</b></div>
        <div class="linebox"><small>未覆盖微笔划 (待复核)</small><b>${vs.strokesUncovered??0}</b></div>
      </div>`:''}`
    : `<div class="vecfunnel">
        <div class="vfbox"><small>结构化尺寸覆盖</small><b>${currentEDM.L2_Specifications.dimensions.length} 项</b></div>
        <div class="vfbox"><small>图面功能分区识别</small><b>${cp.zones.length} 个分区</b></div>
        <div class="vfbox"><small>公差↔基准/特征连线</small><b>${cp.relations.length} 条关系</b></div>
      </div>`;

  const viewChipsHtml=cp.viewsDetected?.length
    ? `<div class="viewchips">${cp.viewsDetected.map(v=>`<button class="viewchip" data-comp-item="${esc(v.itemId||'')}" title="点击定位视图标识">📐 ${esc(v.kind)} ${esc(v.name)}${v.localScale?` · 局部比例 ${esc(v.localScale)}`:''}</button>`).join('')}</div>`
    : '';

  const noteRows=cp.structuredNotes.length
    ? cp.structuredNotes.map(n=>`<tr data-comp-item="${esc(n.id)}" title="点击在原图中定位该技术要求条款">
        <td><code>${n.clauseNo!=null?'#'+n.clauseNo:'条款'}</code></td>
        <td><span class="rulecode">${esc(n.reqType)}</span><div style="font-size:11px;color:#5a6c5e;margin-top:2px">对象：${esc(n.target)}</div></td>
        <td><b>${esc(n.parameters)}</b>${n.unit&&n.unit!=='—'?` <span class="mpill" style="margin-left:4px">${esc(n.unit)}</span>`:''}<div style="font-size:11.5px;color:#627266;margin-top:2px">${esc(n.raw)}</div></td>
        <td><div>${esc(n.condition)}</div><small style="color:#2b6332;font-weight:600">验收：${esc(n.acceptance)}</small></td>
        <td>${esc(n.standardRef)}</td>
        <td><div>${esc(n.scope)}</div><small style="color:#7d5717">${esc(n.processStage)}</small></td>
      </tr>`).join('')
    : '<tr><td colspan="6">当前图纸未检测到《技术要求》段落条款</td></tr>';

  const caRows=(cp.coverageAssertions||[]).map(ca=>`<tr>
      <td><b>${esc(ca.zone)}</b></td>
      <td>${esc(ca.method)}</td>
      <td>${esc(ca.readability)}</td>
      <td><span class="capill ${esc(ca.assertion)}">${esc(ca.assertionLabel)}</span></td>
      <td>${esc(ca.evidence)}</td>
    </tr>`).join('');

  const relRows=(cp.relationRecords||[]).map(rr=>{
    const isCfm=rr.status==='confirmed';
    const stText=rr.status==='confirmed'?'已确认闭环':(rr.status==='conflict'?'存在冲突':'候选待确认');
    const stCls=rr.status==='confirmed'?'PASS':(rr.status==='conflict'?'FAIL':'UNKNOWN');
    return `<tr data-comp-item="${esc(rr.itemId||'')}" title="点击定位关系源标注">
      <td><span class="rulecode">${esc(rr.relType)}</span></td>
      <td><b>${esc(rr.sourceText)}</b> → ${esc(rr.targetText)}</td>
      <td>${esc(rr.method)}<div style="font-size:11px;color:#637367;margin-top:2px">${esc(rr.ambiguity)}</div></td>
      <td><span class="stpill ${stCls}">${stText}</span></td>
      <td>${rr.status!=='conflict'?`<button class="cfmbtn ${isCfm?'done':''}" data-confirm-rel="${esc(rr.relKey)}">${isCfm?'已确认 ✓':'确认关系'}</button>`:'<span style="font-size:11px;color:#b42f22">需补基准</span>'}</td>
    </tr>`;
  }).join('');

  const mat=cp.maturitySummary||{kb2DCandidates:135,workbenchImplemented:17,currentExecuted:0,needsHumanConfirm:0};

  el.innerHTML=`
    <div class="compgrid">
      <div class="compcard">
        <h3>当前图纸六大要素区提取完整度 <small>基于 PDF 原图实时核验</small></h3>
        <div class="ringhero">
          <div class="bigring">
            <svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="38" fill="none" stroke="#e4ece3" stroke-width="8"/><circle cx="46" cy="46" r="38" fill="none" stroke="#3c7a47" stroke-width="8" stroke-linecap="round" stroke-dasharray="${bigC.toFixed(1)}" stroke-dashoffset="${bigOff.toFixed(1)}"/></svg>
            <span>${pct}%<small>单图完整度</small></span>
          </div>
          <div style="font-size:13px;color:#3d4e42;line-height:1.55">
            <b>已从当前图纸稳定恢复 ${cp.zones.length} 个功能分区、${items.length} 条带原图坐标的结构化信息与 ${cp.relations.length} 条标注关联关系。</b><br>
            支持单边极限（min/MAX）、单位来源追踪、共同基准（A-B）与顺序基准（A|B）区分、以及技术要求 8 要素语义拆解。
            ${viewChipsHtml}
          </div>
        </div>
        <div class="zlist">
          ${cp.zoneChecks.map(z=>`<div class="zrow">
            <div class="zrow-top"><b>${esc(z.name)}</b><span>${z.pct}%</span></div>
            <div class="ztrack"><i style="width:${z.pct}%"></i></div>
            <small>${esc(z.detail)}</small>
          </div>`).join('')}
        </div>
      </div>

      <div class="compcard">
        <h3>结构化提取构成与矢量线型/图元遥测 <small>§3.1 图形状态 · 零重复滤噪</small></h3>
        <div class="donutrow">
          <div class="donutbox">
            <svg viewBox="0 0 132 132"><circle cx="66" cy="66" r="50" fill="none" stroke="#edf1ed" stroke-width="18"/>${segs}</svg>
            <div class="donutcenter"><strong>${items.length}</strong><small>结构化总数</small></div>
          </div>
          <div class="donutlegend">
            ${byCat.map(x=>`<div class="dleg"><i style="background:${x.color}"></i><span>${x.name}</span><b>${x.n} (${Math.round(x.n/items.length*100)}%)</b></div>`).join('')}
          </div>
        </div>
        ${funnelHtml}
        <div class="compcard" style="padding:12px 14px;background:#fff;border-color:#e2eae1">
          <h3 style="font-size:14px">尺寸公差语法精细分类分布 (§3.3 &amp; §3.5)</h3>
          <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:12px">
            <span class="mpill">双行上下偏差 ${cp.dimBreakdown.asymmetric}</span>
            <span class="mpill">对称 ± 公差 ${cp.dimBreakdown.symmetric}</span>
            <span class="mpill">ISO公差带(h6/H7) ${cp.dimBreakdown.isoZone}</span>
            <span class="mpill">单边极限(min/MAX) ${cp.dimBreakdown.unilateral}</span>
            <span class="mpill">理论框/参考尺寸 ${cp.dimBreakdown.theoretical+cp.dimBreakdown.reference}</span>
            <span class="mpill">未注自由尺寸 ${cp.dimBreakdown.untoleranced}</span>
            <span class="mpill">孔深/螺纹孔特征 ${cp.dimBreakdown.holeWithDepth||0}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="compcard">
      <h3>区域覆盖证据断言矩阵 (CoverageAssertion · §2.3 &amp; §3.7) <small>严格区分「完整检查 / 部分检查 / 未检出待确认」，杜绝以“程序跑完”代替“语义完整”</small></h3>
      <div class="featlist" style="max-height:280px">
        <table class="feattable">
          <thead><tr><th>图纸功能区域</th><th>实际解析方法</th><th>图面可读性</th><th>覆盖断言状态</th><th>可验证证据与待复核提示</th></tr></thead>
          <tbody>${caRows}</tbody>
        </table>
      </div>
    </div>

    <div class="compcard">
      <h3>六大工程关系追溯与候选关系人工确认 (§2.2) <small>将启发式邻近候选升级为可追溯、可确认的工程关系</small></h3>
      <div class="relgrid">
        ${(cp.sixRelations||[]).map(r=>`<div class="relcard st-${esc(r.status)}">
          <div class="relcard-top"><b>${esc(r.name)}</b><span class="relbadge">${esc(r.badge)}</span></div>
          <small style="color:#36493c;font-weight:600">${esc(r.question)}</small>
          <small>${esc(r.detail)}</small>
        </div>`).join('')}
      </div>
      ${relRows?`<div class="featlist" style="max-height:250px"><table class="feattable">
        <thead><tr><th>关系类型</th><th>源标注 → 目标要素/基准</th><th>关联依据与歧义提示</th><th>当前状态</th><th>工程师确认</th></tr></thead>
        <tbody>${relRows}</tbody>
      </table></div>`:''}
    </div>

    <div class="compcard">
      <h3>《技术要求》8 要素语义结构化拆解 (§3.6) <small>对象 · 类型 · 参数/单位 · 条件 · 验收准则 · 引用标准 · 范围与工序阶段（点击任一行定位原图）</small></h3>
      <div class="featlist" style="max-height:290px">
        <table class="feattable">
          <thead><tr><th>条款</th><th>要求类型与对象</th><th>量化参数与原文证据</th><th>试验/工艺条件与验收准则</th><th>引用标准</th><th>适用范围与工序阶段</th></tr></thead>
          <tbody>${noteRows}</tbody>
        </table>
      </div>
    </div>

    <div class="compgrid">
      <div class="compcard">
        <h3>八大工程评审维度信息就绪度与规则执行漏斗 (§1.1 · §2.1 · §5.3)</h3>
        <div class="matstrip">
          <div class="matbox"><small>知识库 2D 候选</small><b>${mat.kb2DCandidates} 条</b></div>
          <div class="matbox"><small>工作台确定性实现</small><b>${mat.workbenchImplemented} 条</b></div>
          <div class="matbox"><small>当前图实际执行</small><b>${mat.currentExecuted} 条</b></div>
          <div class="matbox"><small>待人工确认项</small><b>${mat.needsHumanConfirm} 项</b></div>
        </div>
        <div class="legendstrip">
          <span><i style="background:#3c7a47"></i>当前 PDF 已提取并结构化</span>
          <span><i style="background:#4d85c4"></i>图上已有，需人工确认关系/角色</span>
          <span><i style="background:#cfd8d2"></i>单张 2D 图固有缺失（需外部资料）</span>
        </div>
        <div class="dim8list">
          ${cp.eightDims.map(d=>`<div class="dim8row">
            <div class="dim8top"><b>${esc(d.name)} <small style="font-weight:500;color:#66786b">(${d.candRules}条候选)</small></b><div class="dim8nums"><span>已提 ${d.extracted}%</span><span>待确认 ${d.confirm}%</span><span>外部 ${d.external}%</span></div></div>
            <div class="dim8bar"><i class="s-ext" style="width:${d.extracted}%"></i><i class="s-cfm" style="width:${d.confirm}%"></i><i class="s-gap" style="width:${d.external}%"></i></div>
            <small>${esc(d.note)}</small>
          </div>`).join('')}
        </div>
      </div>

      <div class="compcard">
        <h3>外部工程资料包补齐清单 (Chapter 04 · 10 类) <small>上传配合件/对照版或确认角色后状态自动刷新</small></h3>
        <div class="extlist">
          ${cp.externalNeeds.map(n=>`<div class="extitem ${n.ready?'ready':''}">
            <b><span>${esc(n.item)}</span><span style="display:flex;gap:5px"><span class="extst">${n.ready?'本会话已接入 ✓':'单图缺失·待补充'}</span><span class="owner">${esc(n.owner)}</span></span></b>
            <small><b>最少需提供：</b>${esc(n.minInfo)}</small>
            <small><b>支撑评审：</b>${esc(n.supports)}</small>
          </div>`).join('')}
        </div>
        <div class="guardbox">
          <h4>⚠️ 单张 2D 图纸防误判边界声明（以下情形不可自动直判 PASS / FAIL）</h4>
          <ul>${(cp.judgmentBoundaries||[]).map(b=>`<li>${esc(b)}</li>`).join('')}</ul>
        </div>
      </div>
    </div>`;
}
$('completenessPanel')?.addEventListener('click',e=>{
  const cfm=e.target.closest('[data-confirm-rel]');
  if(cfm){
    e.stopPropagation();
    const rk=cfm.dataset.confirmRel;
    if(relationConfirmations[rk]==='confirmed')delete relationConfirmations[rk];
    else relationConfirmations[rk]='confirmed';
    recomputeReviewAndEDM();persist();
    toast(relationConfirmations[rk]==='confirmed'?'已确认该标注与要素的工程关系':'已撤销关系确认，恢复为候选状态');
    return;
  }
  const tr=e.target.closest('[data-comp-item]');
  if(tr&&tr.dataset.compItem){selectItem(tr.dataset.compItem,true);$('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});}
});

function renderReviewPane(){
  if(!currentReview)return;
  const c=currentReview.counts;
  $('reviewSummaryBar').innerHTML=
    `<div class="rsumcell fail"><small>阻断 / 待审提示</small><b>${currentReview.blockingFailCount} / ${currentReview.advisoryFailCount}</b></div>`+
    `<div class="rsumcell warn"><small>风险提示</small><b>${c.WARNING||0}</b></div>`+
    `<div class="rsumcell unk"><small>待确认</small><b>${c.UNKNOWN||0}</b></div>`+
    `<div class="rsumcell cov"><small>覆盖率</small><b>${currentReview.autoCoveragePct}%</b></div>`;

  const hideUnk=Boolean(demoConfig?.hide_ambiguous_unknowns_in_client_mode);
  const all=hideUnk?currentReview.results.filter(r=>r.status!=='UNKNOWN'):currentReview.results;
  const issuesCnt=all.filter(r=>r.status==='FAIL'||r.status==='WARNING').length;
  const unkCnt=all.filter(r=>r.status==='UNKNOWN').length;
  const passCnt=all.filter(r=>r.status==='PASS'||r.status==='APPROVED_EXCEPTION').length;
  $('rfAll').textContent=all.length;$('rfIssues').textContent=issuesCnt;$('rfUnknown').textContent=unkCnt;$('rfPass').textContent=passCnt;
  const unkTabBtn=document.querySelector('[data-rfilter="unknown"]');if(unkTabBtn)unkTabBtn.hidden=hideUnk;
  if(hideUnk&&reviewFilter==='unknown')reviewFilter='issues';
  document.querySelectorAll('[data-rfilter]').forEach(b=>b.classList.toggle('active',b.dataset.rfilter===reviewFilter));

  if(!data.items.length){
    $('reviewList').innerHTML='<div class="blank">上传 PDF 后将自动解析并列出全部审核问题。</div>';
    return;
  }
  const filtered=all.filter(r=>{
    if(reviewFilter==='issues')return r.status==='FAIL'||r.status==='WARNING';
    if(reviewFilter==='unknown')return r.status==='UNKNOWN';
    if(reviewFilter==='pass')return r.status==='PASS'||r.status==='APPROVED_EXCEPTION';
    return true;
  });
  if(!filtered.length){
    $('reviewList').innerHTML='<div class="blank">当前筛选分类下暂无问题项，可切换「全部」查看已通过规则。</div>';
    return;
  }
  $('reviewList').innerHTML=filtered.map(r=>{
    const stInfo=r.advisoryOnly && r.status==='FAIL'
      ? {...REVIEW_STATES.WARNING,label:'待审提示'} : REVIEW_STATES[r.status]||REVIEW_STATES.UNKNOWN;
    const mKey=esc(r.issueKey||r.id);
    const manualHtml=r.status==='UNKNOWN'
      ?`<div class="rcmanual">
          <span>人工审核判定：</span>
          <button type="button" class="locbtn manual-pass" data-manual-decide="PASS" data-issue-key="${mKey}">✓ 通过</button>
          <button type="button" class="locbtn manual-fail" data-manual-decide="FAIL" data-issue-key="${mKey}">✕ 不通过</button>
        </div>`
      :(r.manualDecision
        ?`<div class="rcmanual">
            <span class="manual-badge ${r.manualDecision.status==='PASS'?'pass':'fail'}">人工判定·${r.manualDecision.status==='PASS'?'已通过':'不通过'}</span>
            <button type="button" class="locbtn sec" data-manual-clear="${mKey}">↺ 撤销判定</button>
          </div>`
        :'');
    return `<article class="rcard st-${stInfo.code} ${selectedReviewId===r.id?'active':''}" data-revcard="${esc(r.id)}">
      <div class="rctop">
        <span class="stpill ${stInfo.code}">${stInfo.label}</span>
        <span class="rulecode">${esc(r.ruleId)}</span>
        <strong style="font-size:13.5px;flex:1">${esc(r.title)}</strong>
      </div>
      <div class="rcgrid"><div><b>发现：</b>${esc(r.actualValue)}</div></div>
      ${r.status!=='PASS'&&r.status!=='NOT_APPLICABLE'?`<div class="rcsuggest">${esc(r.suggestion)}</div>`:''}
      ${manualHtml}
    </article>`;
  }).join('');
}

function formatStdBadge(std){
  if(!std)return '';
  if(std.url)return `<a class="stdtag" href="${esc(std.url)}" target="_blank" rel="noopener">${esc(std.code)} · ${esc(std.title)} ↗</a>`;
  if(std.sourceType==='drawing_standard')return `<span class="stdtag drw">${esc(std.code)} · 图面声明标准</span>`;
  if(std.sourceType==='drawing_clause')return `<span class="stdtag clause">${esc(std.code)} · 本图自声明条款</span>`;
  if(std.sourceType==='enterprise_standard')return `<span class="stdtag ent">${esc(std.code)} · 企业设计规范</span>`;
  if(std.sourceType==='historical_case')return `<span class="stdtag case">${esc(std.code)} · 历史失效与 ECN 库</span>`;
  if(std.sourceType==='kg_national_standard')return `<span class="stdtag kgstd">${esc(std.code)} · 国家标准 (KG V2)</span>`;
  if(std.sourceType==='standard_index')return `<span class="stdtag">${esc(std.code)} · ${esc(std.title)}</span>`;
  return `<span class="stdtag demo">${esc(std.code)} · 扩展专业规则</span>`;
}

// Detailed Issue Report Right Below the Workspace (100% focused on current drawing!)
function renderDetailedReport(){
  const banner=$('reportBanner'),body=$('reportDetailBody');
  if(!banner||!body)return;
  if(!data.items.length||!currentReview){
    banner.innerHTML='<div class="blank">尚未解析当前图纸。请点击上方 <b>「上传 PDF / 图纸」</b> 或 <b>「AI 解析与审核」</b>，解析完成后将在此处展开完整的审核问题报告。</div>';
    body.innerHTML='';
    return;
  }

  const m=currentEDM.L2_Specifications.metadata;
  const c=currentReview.counts;
  const ont=currentEDM.L6_Ontology;
  const gateMap={
    REJECT_NEEDS_FIX:['fail','🔴 存在必改阻断问题（FAIL），建议整改后再签审'],
    PENDING_ENGINEER_REVIEW:['warn','🟠 存在风险预警或待人工确认项，请逐项复核'],
    READY_FOR_SIGN_OFF:['pass','🟢 常规自动化规范检查已全部通过']
  };
  const [gCls,gTxt]=gateMap[currentReview.overallGate]||gateMap.PENDING_ENGINEER_REVIEW;

  let ontStripHtml='';
  if(ont){
    const id=ont.identity||{};
    const chips=[
      `<span class="ontchip">本体类：<b>${esc(id.ontologyClass?.label_zh||'零件')} (${esc(id.ontologyClass?.id||'Part')})</b></span>`,
      id.masterPart?`<span class="ontchip">对齐零件实体：<b>${esc(id.masterPart.label)}</b></span>`:'',
      id.familyEntity?`<span class="ontchip">产品系列：<b>${esc(id.familyEntity.label)}${id.familyStatus==='CANDIDATE'?' (本体推断候选)':''}</b></span>`:'',
      ont.bomPlacements?.length?`<span class="ontchip">总成 BOM：<b>${esc(ont.bomPlacements[0].occurrence.id)}</b></span>`:'',
      id.materialMatch?`<span class="ontchip">受控材料：<b>${esc(id.materialMatch.entity.label)}</b></span>`:'',
      ont.variants?.length?`<span class="ontchip">料号变体：<b>${ont.variants.length} 组 (${esc(ont.variants.map(v=>v.code).join('/'))})</b></span>`:'',
      (ont.directCases?.length||ont.materialTaboos?.length)?`<span class="ontchip">历史失效护栏：<b>${ont.directCases.length+ont.materialTaboos.length} 项命中</b></span>`:'',
      `<span class="ontchip">动态 V2 子图：<b>${ont.subgraph.nodeCount} 实体 · ${ont.subgraph.edgeCount} 关系</b></span>`
    ].filter(Boolean).join('');
    ontStripHtml=`<div class="ontstrip">
      <div class="ontstrip-chips">${chips}</div>
      <div style="display:flex;gap:7px;flex-wrap:wrap">
        <button class="ontjump" id="jumpKgVisualBtn" style="background:#265b36">🕸️ 交互式知识图谱画布 →</button>
        <button class="ontjump" id="jumpOntologyBtn">查看本体多跳推理全景 →</button>
      </div>
    </div>`;
  }

  const sp=currentReview.standardProfile;
  const stdStripHtml=sp?.applicableStandards?.length
    ?`<div class="stdstrip">
        <div class="stdstrip-head">
          <strong>📚 本图动态匹配标准依据档案</strong>
          <span>制图体系：<b>${esc(sp.draftingSystem)}</b> · 零件域：<b>${esc(sp.partFamilyLabel)}</b> · 动态挂载 ${sp.applicableStandards.length} 项针对性依据</span>
        </div>
        <div class="stdstrip-chips">${sp.applicableStandards.map(s=>`<span class="stdchip st-${esc(s.sourceType||'standard_index')}" title="${esc(s.title+'｜触发依据：'+s.triggerSource+' — '+s.reason)}"><b>${esc(s.code)}</b><small>${esc(s.scope)}</small></span>`).join('')}</div>
      </div>`
    :'';

  banner.innerHTML=`
    <div class="repbanner-top">
      <div>
        <h2>${esc(data.name)} — 智能审核问题报告</h2>
        <div class="repmeta">
          <span>零件名称：<b>${esc(m.partName||'未提取')}</b></span>
          <span>图号/编码：<b>${esc(m.drawingNo||m.partCode||'未提取')}</b></span>
          <span>材料：<b>${esc(m.material||'未提取')}</b></span>
          <span>现行版本：<b>${esc(m.revision||'未提取')}${m.rev3D?` (3D: ${esc(m.rev3D)})`:''}</b></span>
          <span>零件语义域：<b>${esc(currentEDM.L5_Context.partFamilyLabel)}</b></span>
          <span>解析模式：<b>${esc(currentEDM.L1_Observation.primaryMode)}</b></span>
        </div>
      </div>
      <span class="gatebadge ${gCls}">${gTxt}</span>
    </div>
    ${stdStripHtml}
    ${ontStripHtml}
    <div class="repkpis">
      <div class="repkpi k-fail"><small>阻断 / 待审提示</small><strong>${currentReview.blockingFailCount} / ${currentReview.advisoryFailCount}</strong></div>
      <div class="repkpi k-warn"><small>风险与工艺预警 (WARNING)</small><strong>${c.WARNING||0}</strong></div>
      <div class="repkpi k-unk"><small>待人工确认 (UNKNOWN)</small><strong>${c.UNKNOWN||0}</strong></div>
      <div class="repkpi k-pass"><small>已通过项 (PASS)</small><strong>${c.PASS||0}</strong></div>
      <div class="repkpi"><small>规则覆盖率 · 尺寸解析 ${currentReview.dimensionCoveragePct==null?'—':currentReview.dimensionCoveragePct+'%'}</small><strong>${currentReview.autoCoveragePct}%</strong></div>
    </div>`;
  const jb=$('jumpOntologyBtn');if(jb)jb.onclick=()=>activateReportTab('ontology',false);
  const jkg=$('jumpKgVisualBtn');if(jkg)jkg.onclick=()=>activateReportTab('kggraph',false);

  const renderIssueBox=(r,idx)=>{
    const stInfo=r.advisoryOnly && r.status==='FAIL'
      ? {...REVIEW_STATES.WARNING,label:'待审提示'} : REVIEW_STATES[r.status]||REVIEW_STATES.UNKNOWN;
    const stdTag=formatStdBadge(r.standard);
    const mKey=esc(r.issueKey||r.id);

    const evBtns=(r.evidenceItems?.length?r.evidenceItems:(r.box?[{id:r.evidenceId,label:r.evidenceLabel,box:r.box,page:r.page}]:[]))
      .filter(ev=>ev.box)
      .slice(0,5)
      .map(ev=>`<button class="locbtn" data-loc-rev="${esc(r.id)}" data-loc-item="${esc(ev.id||'')}" title="点击回到画布放大定位该处">📍 定位原图：${esc((ev.label||'')+(ev.value?' '+ev.value:'')).slice(0,26)}</button>`)
      .join('');

    let ctrlHtml=r.advisoryOnly?`<small>待审依据 ${esc(r.ruleSourceFile)} v${esc(r.ruleSourceVersion)} · ${esc(r.ruleApprovalStatus)}</small>`:'';
    if(r.confirmTarget){
      const opts=FUNCTIONAL_ROLES.map(fr=>`<option value="${fr.id}" ${fr.id===r.confirmTarget.currentRole?'selected':''}>${esc(fr.label)}</option>`).join('');
      ctrlHtml+=`<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:#234f82;font-weight:600">确认表面工程功能角色：<select data-role-item="${esc(r.confirmTarget.itemId)}" style="padding:4px 8px;border:1px solid #9dbce0;border-radius:5px;background:#fff">${opts}</select></label>`;
    }
    if(r.status==='UNKNOWN'){
      ctrlHtml+=`<span class="manual-bar">
        <button type="button" class="locbtn manual-pass" data-manual-decide="PASS" data-issue-key="${mKey}" title="人工确认符合要求并标记为通过">✓ 人工通过</button>
        <button type="button" class="locbtn manual-fail" data-manual-decide="FAIL" data-issue-key="${mKey}" title="人工确认存在问题并标记为不通过">✕ 人工不通过</button>
      </span>`;
    }else if(r.manualDecision){
      const flipTo=r.manualDecision.status==='PASS'?'FAIL':'PASS';
      const flipLbl=flipTo==='PASS'?'改为通过':'改为不通过';
      ctrlHtml+=`<span class="manual-bar">
        <span class="manual-badge ${r.manualDecision.status==='PASS'?'pass':'fail'}">人工判定·${r.manualDecision.status==='PASS'?'已通过':'不通过'}</span>
        <button type="button" class="locbtn sec" data-manual-decide="${flipTo}" data-issue-key="${mKey}">${flipLbl}</button>
        <button type="button" class="locbtn sec" data-manual-clear="${mKey}">↺ 恢复待确认</button>
      </span>`;
    }
    if((r.autoStatus==='FAIL'||r.autoStatus==='WARNING') && r.status!=='APPROVED_EXCEPTION' && !r.advisoryOnly){
      ctrlHtml+=`<button class="locbtn sec" data-approve-exc="${mKey}">登记偏离放行</button>`;
    }else if(r.status==='APPROVED_EXCEPTION'){
      ctrlHtml+=`<button class="locbtn sec" data-clear-exc="${mKey}">撤销偏离放行</button>`;
    }
    ctrlHtml+=`<button class="locbtn sec" data-ask-rev="${esc(r.id)}" title="调用大模型针对该审核项深度解读与生成改图话术">💬 问 AI 怎么改</button>`;

    const manualPill=r.manualDecision?`<span class="manual-badge ${r.manualDecision.status==='PASS'?'pass':'fail'}">人工判定</span>`:'';
    return `<article class="issuebox st-${stInfo.code}">
      <div class="issuehead">
        <div class="issuehead-left">
          <span class="stpill ${stInfo.code}">${stInfo.label} (${r.advisoryOnly?'待审':r.status})</span>
          ${manualPill}
          <span class="rulecode">${esc(r.ruleId)} · ${esc(r.dimension)}</span>
          <h4>${idx+1}. ${esc(r.title)}</h4>
        </div>
        ${stdTag}
      </div>
      <div class="issuecols">
        <div class="issuefield"><b>原图实际检测发现</b>${esc(r.actualValue)}</div>
        <div class="issuefield"><b>规范与规则约束要求</b>${esc(r.requiredValue)}</div>
        <div class="issuefield risk"><b>潜在工程 / 制造 / 质量风险</b>${esc(r.risk)}</div>
        <div class="issuefield fix"><b>具体整改与处理建议</b>${esc(r.suggestion)}</div>
      </div>
      <div class="issuefoot">
        ${evBtns||'<span style="font-size:12px;color:#667569">全图综合判定项（无单一坐标框）</span>'}
        ${ctrlHtml}
      </div>
    </article>`;
  };

  const fails=currentReview.results.filter(r=>r.status==='FAIL'&&!r.advisoryOnly);
  const advisory=currentReview.results.filter(r=>r.status==='FAIL'&&r.advisoryOnly);
  const warns=currentReview.results.filter(r=>r.status==='WARNING');
  const unks=currentReview.results.filter(r=>r.status==='UNKNOWN');
  const excs=currentReview.results.filter(r=>r.status==='APPROVED_EXCEPTION');
  const passes=currentReview.results.filter(r=>r.status==='PASS'||r.status==='NOT_APPLICABLE');

  const chunks=[];
  if(fails.length){
    chunks.push(`<div class="repsec"><h3 class="repsec-title"><span class="secnum fail">FAIL · ${fails.length} 项</span>一、必改问题（有充分证据判定不合规）</h3>${fails.map(renderIssueBox).join('')}</div>`);
  }
  if(advisory.length){
    chunks.push(`<div class="repsec"><h3 class="repsec-title">未发布规则提示 · ${advisory.length} 项（仅供复核）</h3>${advisory.map(renderIssueBox).join('')}</div>`);
  }
  if(warns.length){
    chunks.push(`<div class="repsec"><h3 class="repsec-title"><span class="secnum warn">WARNING · ${warns.length} 项</span>二、风险预警与制图/工艺提示</h3>${warns.map(renderIssueBox).join('')}</div>`);
  }
  if(unks.length&&!demoConfig?.hide_ambiguous_unknowns_in_client_mode){
    chunks.push(`<div class="repsec"><h3 class="repsec-title"><span class="secnum unk">UNKNOWN · ${unks.length} 项</span>三、信息不足与待工程师确认项（UNKNOWN 不等同于通过）</h3>${unks.map(renderIssueBox).join('')}</div>`);
  }
  if(excs.length){
    chunks.push(`<div class="repsec"><h3 class="repsec-title"><span class="secnum pass">EXCEPTION · ${excs.length} 项</span>四、已登记偏离批准放行项</h3>${excs.map(renderIssueBox).join('')}</div>`);
  }
  if(!fails.length&&!advisory.length&&!warns.length&&!unks.length){
    chunks.push(`<div class="issuebox"><h4>未发现必改问题或风险项</h4><p style="margin:0;font-size:13.5px;color:#3d5342">当前图纸已通过全部 ${passes.length} 项自动化常规规范核验。</p></div>`);
  }
  if(passes.length){
    chunks.push(`<details class="passfold"><summary><span class="secnum pass">PASS · ${passes.length} 项</span>展开查看全部已通过的规范核验明细 ▾</summary><div class="passgrid">${passes.map(r=>`<div class="passcard"><b>[${esc(r.ruleId)}] ${esc(r.title)}${r.manualDecision?' <span class="manual-badge pass">人工通过</span>':''}</b><small>${esc(r.actualValue)}</small>${r.standard?`<small class="passstd">依据：${esc(r.standard.code)}</small>`:''}${r.manualDecision?`<div style="margin-top:6px;display:flex;gap:6px"><button type="button" class="locbtn manual-fail" data-manual-decide="FAIL" data-issue-key="${esc(r.issueKey||r.id)}">改为不通过</button><button type="button" class="locbtn sec" data-manual-clear="${esc(r.issueKey||r.id)}">↺ 恢复待确认</button></div>`:''}</div>`).join('')}</div></details>`);
  }
  body.innerHTML=chunks.join('');
}

async function focusReviewIssue(revId,move=true,specificItemId=''){
  if(!currentReview)return;
  const r=currentReview.results.find(x=>x.id===revId);if(!r)return;
  selectedReviewId=revId;
  const evItem=specificItemId?data.items.find(i=>i.id===specificItemId):null;
  const tgtPage=evItem?.page||r.page||1;
  const tgtBox=evItem?.box||r.box;
  if(page!==tgtPage)await showPage(tgtPage);
  if(move&&tgtBox){
    const p=data.pages[page-1],b=tgtBox,v=$('viewport');
    marks=true;$('marks').setAttribute('aria-checked','true');
    z=Math.max(1.5,Math.min(7.5,(v.clientWidth*.52)/(b[2]*base*p.width),(v.clientHeight*.40)/(b[3]*base*p.height)));
    dx=(.5-b[0]-b[2]/2)*base*p.width*z;dy=(.5-b[1]-b[3]/2)*base*p.height*z;layout();
  }
  renderReviewPane();paintMarks();
}

// Event delegation for both right-side review pane AND bottom detailed report!
document.querySelector('.revtabs').onclick=e=>{
  const b=e.target.closest('[data-rfilter]');if(!b)return;
  reviewFilter=b.dataset.rfilter;renderReviewPane();
};
function handleAuditActions(e){
  const loc=e.target.closest('[data-loc-rev]');
  if(loc){
    switchRightMode('review');
    focusReviewIssue(loc.dataset.locRev,true,loc.dataset.locItem||'');
    $('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});
    return;
  }
  const decBtn=e.target.closest('[data-manual-decide]');
  if(decBtn){
    e.stopPropagation();
    const ik=decBtn.dataset.issueKey,st=decBtn.dataset.manualDecide;
    if(ik&&(st==='PASS'||st==='FAIL')){
      const issue=currentReview.results.find(r=>r.issueKey===ik);
      if(!issue || issue.autoStatus!=='UNKNOWN')return;
      manualDecisions[ik]={scope:issue.decisionScope,status:st,decidedAt:new Date().toISOString()};
      recomputeReviewAndEDM();persist();
      const [rid]=ik.split('::');
      captureFeedbackEvent({
        event_type:'manual_decision',
        category:'B_REGRESSION',
        payload:{rule_id:rid,issue_key:ik,decision:st,material:currentEDM?.L2_Specifications?.metadata?.material||'',note:`工作台人工判定 ${st}`}
      });
      toast(st==='PASS'?'已人工判定该项为「通过 (PASS)」并沉淀至本地记忆':'已人工判定该项为「不通过 (FAIL)」并沉淀至本地记忆');
    }
    return;
  }
  const clrDecBtn=e.target.closest('[data-manual-clear]');
  if(clrDecBtn){
    e.stopPropagation();
    const ik=clrDecBtn.dataset.manualClear;
    if(ik&&manualDecisions[ik]){
      delete manualDecisions[ik];
      recomputeReviewAndEDM();persist();
      toast('已撤销人工判定，恢复为「待确认 (UNKNOWN)」');
    }
    return;
  }
  const excBtn=e.target.closest('[data-approve-exc]');
  if(excBtn){
    const ik=excBtn.dataset.approveExc;
    const issue=currentReview.results.find(r=>r.issueKey===ik);
    if(!issue)return;
    const rid=issue.ruleId;
    const note=prompt(`仅批准当前项 ${rid}（${issue.evidenceLabel}），请输入偏离批准单号或专家签审说明，有效期 90 天`,'');
    if(note&&note.trim()){
      const validUntil=new Date(Date.now()+90*86400000).toISOString();
      ruleExceptions[ik]={scope:issue.decisionScope,note:note.trim(),validUntil};
      recomputeReviewAndEDM();persist();
      captureFeedbackEvent({
        event_type:'rule_exception',
        category:'D_PROJECT_EXCEPTION',
        valid_until:validUntil.slice(0,10),
        payload:{rule_id:rid,issue_key:ik,reason:note.trim(),material:currentEDM?.L2_Specifications?.metadata?.material||'',ecn_ref:note.trim()}
      });
      toast(`已登记 ${rid} 偏离放行（含 90 天衰减有效期）并写入本地记忆`);
    }
    return;
  }
  const askBtn=e.target.closest('[data-ask-rev]');
  if(askBtn){
    e.stopPropagation();
    const r=currentReview?.results?.find(x=>x.id===askBtn.dataset.askRev);
    if(r){
      askAssistantQuestion(`请深入解析审核项 [${r.ruleId}]「${r.title}」（当前状态：${r.status}，实际发现：${r.actualValue}），说明潜在工程失效风险，并给出可直接写入图纸或 PLM 的具体整改方案。`);
    }
    return;
  }
  const clrBtn=e.target.closest('[data-clear-exc]');
  if(clrBtn){delete ruleExceptions[clrBtn.dataset.clearExc];recomputeReviewAndEDM();persist();return;}
  const card=e.target.closest('[data-revcard]');
  if(card)focusReviewIssue(card.dataset.revcard,true);
}
$('reviewList').onclick=handleAuditActions;
$('reportDetailBody').onclick=handleAuditActions;
$('reportDetailBody').onchange=e=>{
  const sel=e.target.closest('[data-role-item]');if(!sel)return;
  roleOverrides[sel.dataset.roleItem]=sel.value;
  recomputeReviewAndEDM();persist();
  captureFeedbackEvent({
    event_type:'role_override',
    category:'A_ALIAS',
    payload:{drawing_no:currentEDM?.L2_Specifications?.metadata?.drawingNo||data.name,feature_hint:sel.dataset.roleItem,role:sel.value}
  });
  toast('已更新表面功能角色并缓存至 L4 语义映射记忆');
};

// --- Tab 1.5: V2 Engineering Ontology Multi-Hop Intelligence & Subgraph ---
function renderOntologyPanel(){
  const el=$('ontologyPanel');if(!el)return;
  if(!data.items.length||!currentEDM?.L6_Ontology){
    el.innerHTML='<div class="blank">上传并解析 PDF 图纸后，这里会展示基于 <b>V2 工程本体知识图谱（6 大语义层 · 37 本体类 · 44 语义关系）</b> 的多跳装配链推理、料号变体展开、O形圈预拉伸核算、跨图配合定位、历史失效防呆与动态本体三元组。</div>';
    return;
  }
  const ont=currentEDM.L6_Ontology,id=ont.identity||{},meta=currentEDM.L2_Specifications.metadata,sg=ont.subgraph;

  // 1) Multi-Hop Ontology Chain (Project -> Family -> DRB -> Assembly -> BOM Slot -> Part -> MaterialGrade)
  const chainSteps=[];
  if(ont.project)chainSteps.push({cls:'Project',lbl:ont.project.label,cand:false});
  if(id.familyEntity)chainSteps.push({rel:'hasProductFamily',cls:'ProductFamily',lbl:id.familyEntity.label,cand:id.familyStatus==='CANDIDATE'});
  if(ont.enterpriseStd)chainSteps.push({rel:'governedByStandard',cls:'EnterpriseStandard',lbl:'QMS-MI164-01 (DRB)',cand:false});
  if(ont.bomPlacements?.length){
    chainSteps.push({rel:'assemblyForFamily',cls:'Assembly',lbl:ont.bomPlacements[0].assembly.label,cand:false});
    chainSteps.push({rel:'hasPart',cls:'PartOccurrence',lbl:ont.bomPlacements.map(b=>b.occurrence.label).join(' / '),cand:ont.bomPlacements[0].status==='CANDIDATE'});
  }
  chainSteps.push({
    rel:ont.bomPlacements?.length?'instanceOfPart':'isA',
    cls:id.ontologyClass?.id||'Part',
    lbl:id.masterPart?`${id.masterPart.label} (${id.masterPart.id})`:`${meta.partName||data.name} (动态实体)`,
    cand:!id.masterPart
  });
  chainSteps.push({rel:'describes',cls:'DrawingRevision',lbl:`${meta.drawingNo||meta.partCode||'当前图'} · Rev ${meta.revision||'1.0'}`,cand:false});
  if(meta.material){
    chainSteps.push({
      rel:'specifiesGrade',
      cls:'MaterialGrade',
      lbl:id.materialMatch?`${id.materialMatch.entity.label}`:meta.material,
      cand:!id.materialMatch
    });
  }
  const chainHtml=chainSteps.map((st,idx)=>
    (idx>0?`<span class="ontarrow"><small>${esc(st.rel||'')}</small>→</span>`:'')+
    `<div class="ontnode ${st.cand?'cand':''}"><small>${esc(st.cls)}${st.cand?' · 候选':''}</small><b>${esc(st.lbl)}</b></div>`
  ).join('');

  // 2) Parametric Variants Table
  let variantHtml='';
  if(ont.variants?.length){
    const vRows=ont.variants.map(v=>{
      const dimPills=v.resolvedDims.map(rd=>`<span class="predpill" style="margin:2px 4px 2px 0;display:inline-block">${esc(rd.param)}=${esc(rd.rawVal)} · ${esc(rd.tolDesc)}</span>`).join('')||'继承主视图公共公差';
      return `<tr ${v.item?.id?`data-ont-item="${esc(v.item.id)}"`:''} title="点击在原图左上变体表定位该行">
        <td><code><b>${esc(v.code)}</b></code></td>
        <td>${esc(v.supplierCode||'—')}</td>
        <td>${esc(v.style||'标准构型')}</td>
        <td>${v.legacyCode?`<span class="stpill WARNING">Rev ${esc(v.legacyRev)}: ${esc(v.legacyCode)} → ${esc(v.code)}</span>`:'<span class="stpill PASS">现行受控</span>'}</td>
        <td>${dimPills}</td>
      </tr>`;
    }).join('');
    variantHtml=`<article class="ontcard">
      <h3><span>一图多料号变体与视图参数化公差展开 (<code>hasVariant</code>)</span><small>共识别 ${ont.variants.length} 组受控料号变体 · 点击行可定位原图变体表</small></h3>
      <div class="featlist" style="max-height:240px"><table class="feattable">
        <thead><tr><th>料号变体 (CODE)</th><th>供应商代码</th><th>式样 / 叠厚规格</th><th>历史版次切换溯源</th><th>关联视图参数公差与极限值展开</th></tr></thead>
        <tbody>${vRows}</tbody>
      </table></div>
    </article>`;
  }

  // 3) O-Ring Pre-Stretch & Mating Journal Window Card
  let oringHtml='';
  if(ont.oRingAnalysis){
    const oa=ont.oRingAnalysis;
    oringHtml=`<div class="oringbox">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <b style="color:#1b3822;font-size:14px">⚙️ O形圈预拉伸率与对偶轴颈窗口参数化核算（企标 DRB §5.7.4）</b>
        <span class="stdtag ent">${esc(oa.tierLabel)}</span>
      </div>
      <div class="oringkpis">
        <div class="oringkpi"><small>截面线径 d2</small><b>${esc(oa.wireRaw)}</b></div>
        <div class="oringkpi"><small>自由内径 / 跨距 d1</small><b>${esc(oa.innerRaw)}${!oa.innerHasDiaSymbol?' (未印⌀)':''}</b></div>
        <div class="oringkpi"><small>企标允许预拉伸率</small><b>0% ~ ${oa.allowedStretchPct?.[1]??'—'}%</b></div>
        <div class="oringkpi"><small>反推对偶轴颈外径窗口</small><b>${oa.recommendedJournalWindowMm?`[${oa.recommendedJournalWindowMm[0]} ~ ${oa.recommendedJournalWindowMm[1]}] mm`:'待定'}</b></div>
      </div>
      ${oa.matingEstimate?`<div style="font-size:12.5px;color:#1e3f27;background:#fff;padding:8px 11px;border-radius:6px;border:1px solid #d5e6d8">🔗 <b>跨图对偶件名义直径耦合验算：</b>${esc(oa.matingEstimate.summary)}</div>`:''}
    </div>`;
  }

  // 4) DRB Material Specs + Linked Standard Clauses
  const clauseHtml=(ont.linkedClauses||[]).length
    ? ont.linkedClauses.map(c=>`<div class="diffitem"><div><span class="predpill">${esc(c.clause.label)}</span> <b style="margin-left:6px">${esc(c.parentDoc)}</b></div><small style="color:#46584b">${esc(c.summary)}（触发原因：${esc(c.reason)}）</small></div>`).join('')
    : '<div style="font-size:13px;color:#5c6c60">当前图纸为通用机械件，未命中精成摇窗电机专属 DRB 条款，已按通用 GPS 国标规则审图。</div>';

  // 5) Mating Interfaces & Missing Evidence Radar
  const mateHtml=(ont.matingInterfaces||[]).length
    ? ont.matingInterfaces.map(mi=>`<div class="gapitem" style="border-left-color:#2e7d41">
        <b><span>🔗 本图「${esc(mi.localFeature.label)}」 ↔ 对偶「${esc(mi.partnerOwnerPart)} · ${esc(mi.partnerEntity?.label||'')}」</span><span class="stpill ${mi.validationStatus==='CONFIRMED'?'PASS':'UNKNOWN'}">${esc(mi.validationStatus)}</span></b>
        <small>功能角色 (${esc(mi.roles.join(' / ')||'配合面')}) · ${esc(mi.note)}</small>
      </div>`).join('')
    : '<div style="font-size:12.5px;color:#5c6c60">本体库中暂无预置对偶件拓扑，可在「跨图配合 / 版本对比」直接上传配合件 PDF 校核。</div>';

  const gapHtml=(ont.blockedMissingEvidence||[]).length
    ? ont.blockedMissingEvidence.map(g=>`<div class="gapitem">
        <b><span>🚧 ${esc(g.type)}：${esc(g.target)}</span></b>
        <small>阻断原因：${esc(g.reason)}<br>补齐动作：<b>${esc(g.action)}</b></small>
      </div>`).join('')
    : '<div style="font-size:12.5px;color:#2b6333">当前单图无额外本体跨图缺证阻断项。</div>';

  // 6) Historical Cases, Taboos & Family Risk Radar
  const caseCards=[];
  for(const tb of (ont.materialTaboos||[])){
    caseCards.push(`<div class="casecard taboo">
      <div class="casecard-top"><b>🚫 材料禁忌护栏：${esc(tb.partLabel)} 严禁使用 ${esc(tb.prohibitedGrade.label)}</b><span class="stdtag case">${esc(tb.ruleId||'JC-R-GREASE-RUBBER')}</span></div>
      <small>${esc(tb.note)} · 当前图纸状态：<b>${tb.triggeredOnCurrentDrawing?'🔴 命中禁用材料！':'🟢 当前材质安全合规'}</b></small>
    </div>`);
  }
  for(const dc of (ont.directCases||[])){
    const ecnStr=dc.ecns.map(e=>`${e.code}${e.state?`(${e.state})`:''}`).join('、')||'待核';
    caseCards.push(`<div class="casecard">
      <div class="casecard-top"><b>⚠️ [${esc(dc.id)}] ${esc(dc.label)}</b><span class="stdtag case">ECN: ${esc(ecnStr)}</span></div>
      <small><b>关联路径：</b>${esc(dc.relationReason)} ｜ <b>失效模式：</b>${esc(dc.failureModes.join(' / '))}<br><b>根本原因：</b>${esc(dc.causes.join('；'))}<br><b>经验护栏：</b>${esc(dc.lesson)}</small>
    </div>`);
  }
  for(const fc of (ont.familyCases||[]).slice(0,4)){
    const ecnStr=fc.ecns.map(e=>e.code).join('、')||'经验库';
    caseCards.push(`<div class="casecard radar">
      <div class="casecard-top"><b>📡 同系列风险雷达：[${esc(fc.id)}] ${esc(fc.label)}</b><span class="rulecode">${esc(ecnStr)}</span></div>
      <small>${esc(fc.lesson||fc.symptom)}</small>
    </div>`);
  }

  // 7) Matched Cleaned Domain Concepts
  const termHtml=(ont.matchedTerms||[]).length
    ? `<div class="termgrid">${ont.matchedTerms.slice(0,10).map(t=>`<div class="termcard"><b><span>${esc(t.label)}</span><span class="rulecode">→ ${esc(t.mappedClassId)}</span></b><small>${esc(t.definition)}<br><span style="color:#3c6845">标准溯源：${esc(t.sourceClause)}</span></small></div>`).join('')}</div>`
    : '<div style="font-size:12.5px;color:#5c6c60">当前图面未额外命中受控专业术语词条。</div>';

  // 8) Dynamic Extracted V2 Ontology Subgraph Triples Table
  const nodeMap=new Map(sg.nodes.map(n=>[n.id,n]));
  const tripleRows=sg.edges.map(e=>{
    const sNode=nodeMap.get(e.subject_id),oNode=nodeMap.get(e.object_id);
    const stCls=e.validation_status==='CONFIRMED'?'PASS':(e.validation_status==='DERIVED'?'APPROVED_EXCEPTION':'UNKNOWN');
    return `<tr data-kg-focus="${esc(e.subject_id)}" title="点击在交互式知识图谱画布中聚焦该实体">
      <td><b>${esc(sNode?.label||e.subject_id)}</b><div style="font-size:11px;color:#627266"><code>${esc(sNode?.class_id||'Entity')}</code></div></td>
      <td><span class="predpill">${esc(e.predicate_zh)} (<code>${esc(e.predicate_id)}</code>)</span></td>
      <td><b>${esc(oNode?.label||e.object_id)}</b><div style="font-size:11px;color:#627266"><code>${esc(oNode?.class_id||'Entity')}</code></div></td>
      <td><span class="stpill ${stCls}">${esc(e.validation_status)}</span></td>
      <td style="color:#55665a;font-size:12px">${esc(e.note||e.origin)}</td>
    </tr>`;
  }).join('');

  const clsDef=id.ontologyClass||{id:'Part',reuse_level:'L1',iof_uri:'iof-core:MaterialArtifact',bfo_uri:'bfo:BFO_0000030'};
  const rc=sg.reuseCounts||{L1:0,L2:0,L3:0,L4:0};
  const iofStrip=`<div class="stdstrip" style="margin:0 0 12px">
    <div class="stdstrip-head">
      <strong>🏛️ 工业本体标准对齐（L1–L4 模块化 · BFO 2020 + IOF Core + QUDT v2.1 + PROV-O）</strong>
      <span>当前类：<code>${esc(clsDef.id)}</code> → <code>${esc(clsDef.iof_uri||'iof-core:MaterialArtifact')}</code> (${esc(clsDef.bfo_uri||'bfo:BFO_0000030')})</span>
    </div>
    <div class="stdstrip-chips">
      <span class="stdchip st-drawing_standard"><b>L1 工业基础</b><small>${rc.L1||0} 节点 (IOF/BFO/QUDT)</small></span>
      <span class="stdchip st-drawing_clause"><b>L2 专业工程</b><small>${rc.L2||0} 节点 (机械/公差/FMEA)</small></span>
      <span class="stdchip"><b>L3 行业本体</b><small>${rc.L3||0} 节点 (电机/注塑)</small></span>
      <span class="stdchip st-enterprise_standard"><b>L4 企业应用</b><small>${rc.L4||0} 节点 (租户规则)</small></span>
      <span class="stdchip st-drawing_clause"><b>QUDT 规范物理量</b><small>${sg.qudtBoundCount||0} 项已绑定 SI 换算与量纲</small></span>
    </div>
  </div>`;

  el.innerHTML=`
    ${iofStrip}
    <article class="ontcard">
      <h3>
        <span>1. 本体身份对齐与多跳总成装配关系链 (<code>Project → Family → BOM → Part → Grade</code>)</span>
        <small>对齐置信度：<b>${esc(id.matchConfidence)}</b>${id.familyReason?` · ${esc(id.familyReason)}`:''}</small>
      </h3>
      <div class="ontchain">${chainHtml}</div>
      ${ont.siblingParts?.length?`<div style="font-size:12px;color:#526457"><b>同总成 BOM 邻接零件上下文 (${esc(id.familyEntity?.label||'')})：</b>${ont.siblingParts.map(sp=>`${esc(sp.bomRole)} [${esc(sp.mandatedGrade)}]`).join(' ｜ ')}</div>`:''}
    </article>

    ${variantHtml}

    <div class="ontgrid">
      <article class="ontcard">
        <h3><span>2. 企业设计规范 (DRB) 对标与参数化工程核算</span><small>挂载 ${ont.linkedClauses?.length||0} 条标准条款</small></h3>
        ${oringHtml}
        <div style="display:flex;flex-direction:column;gap:8px">${clauseHtml}</div>
      </article>

      <article class="ontcard">
        <h3><span>3. 跨图配合关系 (<code>matesWith</code>) 与缺证阻断雷达</span><small>防止缺证误判 PASS</small></h3>
        <div style="display:flex;flex-direction:column;gap:8px">${mateHtml}</div>
        <h4 style="margin:6px 0 0;font-size:13.5px;color:#1d334a">缺失外部证据阻断清单 (${ont.blockedMissingEvidence?.length||0} 项)</h4>
        <div style="display:flex;flex-direction:column;gap:8px">${gapHtml}</div>
      </article>
    </div>

    <div class="ontgrid">
      <article class="ontcard">
        <h3><span>4. 历史失效经验库 · 材料禁忌与 ECN 闭环预警</span><small>直接关联 ${ont.directCases?.length||0} 案 · 系列雷达 ${ont.familyCases?.length||0} 案</small></h3>
        <div class="extlist" style="max-height:380px">${caseCards.join('')||'<div style="font-size:12.5px;color:#5c6c60">当前零件无历史失效案例告警。</div>'}</div>
      </article>

      <article class="ontcard">
        <h3><span>5. 图面命中标准化领域术语释义 (<code>Concept</code> · 70 词表)</span><small>命中 ${ont.matchedTerms?.length||0} 项受控术语</small></h3>
        <div class="extlist" style="max-height:380px">${termHtml}</div>
      </article>
    </div>

    <article class="ontcard">
      <h3>
        <span>6. 当前图纸动态实例化的 V2.1 本体增量图谱三元组 (<code>${sg.nodeCount} 实体 · ${sg.edgeCount} 语义关系 · ${sg.qudtBoundCount||0} QUDT量值</code>)</span>
        <span style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="ontjump" data-export-ttl="1">📄 导出 OWL/RDF (.ttl)</button>
          <button type="button" class="ontjump" data-open-kggraph="1">🕸️ 打开交互式知识图谱画布 →</button>
        </span>
      </h3>
      <div class="featlist" style="max-height:360px"><table class="feattable">
        <thead><tr><th>头实体 (Subject)</th><th>本体关系谓词 (Predicate)</th><th>尾实体 (Object)</th><th>验证状态</th><th>推导/溯源说明</th></tr></thead>
        <tbody>${tripleRows}</tbody>
      </table></div>
    </article>`;
}
$('ontologyPanel')?.addEventListener('click',e=>{
  if(e.target.closest('[data-export-ttl]')){
    if(!currentEDM?.L6_Ontology)return;
    const ttl=exportSubgraphAsTurtle(currentEDM.L6_Ontology,currentEDM);
    const url=URL.createObjectURL(new Blob([ttl],{type:'text/turtle;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=data.name.replace(/\.[^.]+$/,'')+'-IOF-QUDT本体子图.ttl';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('已导出标准 W3C OWL 2 / RDF Turtle (.ttl) 本体子图（支持 Protégé / GraphDB 导入）');
    return;
  }
  if(e.target.closest('[data-open-kggraph]')){activateReportTab('kggraph',false);return;}
  const kgRow=e.target.closest('[data-kg-focus]');
  if(kgRow?.dataset.kgFocus){activateReportTab('kggraph',false);kgExplorer?.focusEntity(kgRow.dataset.kgFocus);return;}
  const tr=e.target.closest('[data-ont-item]');
  if(tr&&tr.dataset.ontItem){selectItem(tr.dataset.ontItem,true);$('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});}
});

// --- Tab 2: EDM Panel for Current Drawing ---
function renderEDMPanel(){
  const el=$('edmPanel');if(!el||!currentEDM)return;
  const {L1_Observation:obs,L2_Specifications:spec,L3_Features:feats,L5_Context:ctx}=currentEDM;
  if(!obs.totalItems){el.innerHTML='<div class="blank">上传并解析图纸后，这里会展示当前图纸的结构化尺寸极限表、公差带查表与形位公差关联关系。</div>';return;}
  const gtStr=spec.generalTolerance
    ?(spec.generalTolerance.type==='standard'?`${spec.generalTolerance.standard}-${spec.generalTolerance.grade}`:`全局 ±${spec.generalTolerance.explicitMm} mm`)
    :'未声明未注公差';
  const rowsHtml=feats.map(f=>{
    const d=f.dim;
    const lim=formatDimLimitDesc(d,spec.generalTolerance);
    const holeTag=d.holeSubType?` · ${d.holeSubType}${d.depthMm!=null?` 深${d.depthMm}mm`:''}`:'';
    const rels=[...f.linkedGDTs.map(g=>`${g.symbol}${g.value}`),...f.linkedRoughness.map(r=>`${r.param}${r.value}`)].join(' · ')||'—';
    const vSt=f.verificationStatus==='confirmed'?'<span class="stpill PASS">已确认</span>':'<span class="stpill UNKNOWN">待验证</span>';
    return `<tr data-edm-item="${esc(d.id)}" title="点击在原图中定位该特征">
      <td><code>${esc(f.objectId||f.featureId)}</code><div style="font-size:11px;color:#627266;margin-top:2px">${esc(f.targetCardinality||'单要素')}</div></td>
      <td>${esc(f.featureType.replace('CylindricalFeature','圆柱特征').replace('CylindricalHole','圆柱孔').replace('CylindricalShaft','圆柱轴').replace('PatternHoles','孔组').replace('LinearDimension','线性尺寸').replace('FilletOrRadius','圆角半径').replace('ChamferOrAngle','倒角/角度'))}${esc(holeTag)}<div style="font-size:11px;color:#627266;margin-top:2px">${esc(f.valueType||'')} · ${esc(f.unitSource||'')}</div></td>
      <td><b>${esc(d.raw)}</b></td>
      <td style="font-family:ui-monospace,monospace">${esc(lim)}</td>
      <td><div>${esc(f.provenance||'PDF矢量')}</div><div style="margin-top:3px">${vSt}</div></td>
      <td>${esc(rels)}</td>
    </tr>`;
  }).join('');

  const gdtRows=spec.gdts.map(g=>{
    const datumStr=(g.datumEntries?.length)
      ? g.datumEntries.map(de=>de.type==='common'?`共同基准 ${de.raw}`:`基准 ${de.raw}`).join(' → ')
      : '无基准（形状公差）';
    const allDefined=g.datums.every(l=>spec.datumsDefined.some(d=>d.letter===l));
    return `<tr data-edm-item="${esc(g.id)}" title="点击在原图中定位该形位公差框">
      <td><b style="font-size:15px">${esc(g.symbol)}</b> ${esc(g.name)}</td>
      <td style="font-family:ui-monospace,monospace">${g.zoneDiameter?'⌀':''}${g.value??'—'}${g.modifier?` (${g.modifier})`:''}</td>
      <td>${esc(datumStr)}</td>
      <td><span class="stpill ${allDefined?'PASS':'FAIL'}">${allDefined?'基准定义闭环':'存在悬空基准'}</span></td>
    </tr>`;
  }).join('');

  el.innerHTML=`<div class="edmlayers">
    <div class="edmlayer"><span>L1 · 观测预检</span><b>${esc(obs.primaryMode)}</b><small>共 ${obs.totalItems} 项（PDF ${obs.pdfItems} / OCR ${obs.ocrItems}）</small></div>
    <div class="edmlayer"><span>L2 · 规格汇总</span><b>尺寸 ${spec.dimensions.length} · GD&amp;T ${spec.gdts.length} · 粗糙度 ${spec.roughness.length}</b><small>基准：[${spec.datumsDefined.map(d=>d.letter).join(', ')||'无'}] · 未注公差：${esc(gtStr)}</small></div>
    <div class="edmlayer"><span>L3 · 几何特征</span><b>已恢复 ${feats.length} 个特征</b><small>已精准区分单边极限 (min/MAX)、理论框、参考尺寸与继承公差</small></div>
    <div class="edmlayer"><span>L4/L5 · 零件上下文</span><b>${esc(ctx.partFamilyLabel)}</b><small>材料：${esc(spec.metadata.material||'未标')} · 版本：${esc(spec.metadata.revision||'未标')}</small></div>
  </div>
  <div class="featlist"><table class="feattable">
    <thead><tr><th>V0.3 对象身份与基数</th><th>几何类型与单位来源</th><th>原始标注</th><th>解析极限与公差语义</th><th>信息来源与验证状态</th><th>邻近绑定公差/粗糙度</th></tr></thead>
    <tbody>${rowsHtml||'<tr><td colspan="6">当前图纸暂无可结构化尺寸特征</td></tr>'}</tbody>
  </table></div>
  ${spec.gdts.length?`<div class="featlist" style="max-height:240px"><table class="feattable">
    <thead><tr><th>几何公差类型</th><th>公差带与修饰符</th><th>共同基准 / 有序基准序列</th><th>基准引用闭环状态</th></tr></thead>
    <tbody>${gdtRows}</tbody>
  </table></div>`:''}`;
}
$('edmPanel').onclick=e=>{
  const tr=e.target.closest('[data-edm-item]');
  if(tr){selectItem(tr.dataset.edmItem,true);$('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});}
};

// --- Tab 3: On-Demand Cross-Drawing Fit & Version Diff (Current Drawing First!) ---
function populateFitSelectors(){
  const sSel=$('fitShaftSel'),hSel=$('fitHoleSel');if(!sSel||!hSel)return;
  const shafts=[],holes=[];
  const collect=(edm,tag)=>{
    if(!edm)return;
    for(const f of edm.L3_Features){
      const d=f.dim;
      if(d.prefix==='⌀'&&d.minLimit!=null&&d.maxLimit!=null){
        const entry={label:`[${tag}] ${d.raw} ([${fmtMm(d.minLimit)}~${fmtMm(d.maxLimit)}])`,dim:d};
        if(d.isoLookup?.isHole||f.featureType==='CylindricalHole'||f.featureType==='PatternHoles')holes.push(entry);
        else shafts.push(entry);
      }
    }
  };
  collect(currentEDM,'当前图纸');
  if(mateDoc)collect(buildEDM(mateDoc),'配合件图纸');
  fitPool={shafts,holes};
  sSel.innerHTML=shafts.length?shafts.map((x,i)=>`<option value="${i}">${esc(x.label)}</option>`).join(''):'<option value="">当前图无带公差外径（可上传配合件或点演示）</option>';
  hSel.innerHTML=holes.length?holes.map((x,i)=>`<option value="${i}">${esc(x.label)}</option>`).join(''):'<option value="">当前图无带公差内孔（可上传配合件或点演示）</option>';
  recalcFitUI();
}
function recalcFitUI(){
  const box=$('fitResultBox');if(!box)return;
  const s=fitPool.shafts[+$('fitShaftSel').value]?.dim,h=fitPool.holes[+$('fitHoleSel').value]?.dim;
  const minA=parseFloat($('fitMinInput').value)||0,maxA=parseFloat($('fitMaxInput').value)||0.030;
  const res=evaluateShaftHoleFit(s,h,{minAllowedMm:minA,maxAllowedMm:maxA});
  if(res.status==='UNKNOWN'){box.innerHTML=`<div style="color:#5c6c60">${esc(res.message)}</div>`;return;}
  box.innerHTML=`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div><span class="stpill ${res.status}">${res.status==='PASS'?'配合合格 (PASS)':'配合异常 (FAIL)'}</span> <b style="margin-left:6px">${esc(res.fitType)}</b></div>
      <span class="stdtag demo">允许间隙 [${fmtMm(minA)} ~ ${fmtMm(maxA)}] mm</span>
    </div>
    <div class="fitkpis">
      <div class="fitkpi"><small>轴极限 (${esc(res.shaftRaw)})</small><b>${fmtMm(res.shaftLimits[0])} ~ ${fmtMm(res.shaftLimits[1])} mm</b></div>
      <div class="fitkpi"><small>孔极限 (${esc(res.holeRaw)})</small><b>${fmtMm(res.holeLimits[0])} ~ ${fmtMm(res.holeLimits[1])} mm</b></div>
      <div class="fitkpi"><small>极限间隙 (孔 − 轴)</small><b style="color:${res.status==='PASS'?'#265d2d':'#b82e1f'}">${fmtSignedMm(res.minClearanceMm)} ~ ${fmtSignedMm(res.maxClearanceMm)} mm</b></div>
    </div><div>${esc(res.conclusion)}</div>`;
}
['fitShaftSel','fitHoleSel','fitMinInput','fitMaxInput'].forEach(id=>$(id)?.addEventListener('input',recalcFitUI));

async function parseAuxiliaryFile(file){
  if(/\.json$/i.test(file.name)){const j=JSON.parse(await file.text());return {name:file.name,items:j.items||[]};}
  const p=await openPDF(new Uint8Array(await file.arrayBuffer()));
  const r=await extract({pdf:p,img:null,pages:p.numPages,progress});
  await p.destroy();
  return {name:file.name,items:r.items};
}
$('mateUploadBtn').onclick=()=>$('mateUploadInput').click();
$('mateUploadInput').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  setBusy(true,'正在解析配合件图纸…');
  try{mateDoc=await parseAuxiliaryFile(f);recomputeReviewAndEDM();toast(`已载入配合件：${f.name}`);}
  catch(err){toast('配合件解析失败：'+err.message);}
  finally{setBusy(false);e.target.value='';}
};
$('fitDemoBtn').onclick=async()=>{
  const s2=await fetchPresetJson('shaftV2'),bore=await fetchPresetJson('bore');
  const edmS=buildEDM(s2),edmB=buildEDM(bore);
  fitPool={
    shafts:edmS.L2_Specifications.dimensions.filter(d=>d.prefix==='⌀'&&d.minLimit!=null).map(d=>({label:`[示例电机轴V2] ${d.raw}`,dim:d})),
    holes:edmB.L2_Specifications.dimensions.filter(d=>d.prefix==='⌀'&&d.minLimit!=null).map(d=>({label:`[示例配合孔座] ${d.raw}`,dim:d}))
  };
  $('fitShaftSel').innerHTML=fitPool.shafts.map((x,i)=>`<option value="${i}">${esc(x.label)}</option>`).join('');
  $('fitHoleSel').innerHTML=fitPool.holes.map((x,i)=>`<option value="${i}">${esc(x.label)}</option>`).join('');
  const si=fitPool.shafts.findIndex(x=>x.dim.isoZone==='h6');if(si>=0)$('fitShaftSel').value=String(si);
  recalcFitUI();
};

function renderDiffPanel(demoPair=null){
  const panel=$('diffPanel');if(!panel)return;
  const doc1=demoPair?demoPair[0]:data;
  const doc2=demoPair?demoPair[1]:diffOtherDoc;
  if(!doc2){
    panel.innerHTML='<div class="blank" style="padding:22px 10px">点击上方 <b>「上传另一版本 PDF 对比当前图」</b>，自动执行跨版本语义差异对比与受影响规则复审。</div>';
    return;
  }
  const withRole=doc=>{const tmp=buildEDM(doc);const ov={...roleOverrides};if(tmp.L5_Context.partFamily==='motor_shaft')for(const r of tmp.L2_Specifications.roughness)if(!ov[r.id])ov[r.id]='BearingSeat';return buildEDM(doc,null,ov);};
  const edm1=withRole(doc1),rev1=runDesignReview(edm1);
  const edm2=withRole(doc2),rev2=runDesignReview(edm2);
  let fitCheck=null;
  if(demoPair?.[2]){
    const edmB=buildEDM(demoPair[2]);
    const sDim=edm2.L2_Specifications.dimensions.find(d=>d.isoZone==='h6');
    const hDim=edmB.L2_Specifications.dimensions.find(d=>d.isoZone==='H7');
    if(sDim&&hDim)fitCheck=evaluateShaftHoleFit(sDim,hDim);
  }
  const diff=runVersionDiffReview(edm1,rev1,edm2,rev2,fitCheck);
  panel.innerHTML=`<div style="font-size:13px;color:#3c5040"><b>${esc(diff.v1Name)}</b> → <b>${esc(diff.v2Name)}</b>：修改 ${diff.modified.length} 项 · 新增 ${diff.added.length} 项 · 删除 ${diff.removed.length} 项</div>`
    +diff.modified.map(m=>`<div class="diffitem"><div><b>${esc(m.label)}</b>：<del>${esc(m.oldVal)}</del>→<ins>${esc(m.newVal)}</ins></div>${m.impactRules.length?`<small style="color:#556859">触发重检：${esc(m.impactRules.join('、'))}</small>`:''}</div>`).join('')
    +diff.resolvedIssues.map(r=>`<div class="diffitem" style="border-left:3px solid #2e7d41"><div><span class="stpill PASS">建议关闭 (${r.from}→${r.to})</span> <b>${esc(r.ruleId)} ${esc(r.title)}</b></div><small>${esc(r.detail)}</small></div>`).join('')
    +diff.regressedIssues.map(r=>`<div class="diffitem" style="border-left:3px solid #c93829"><div><span class="stpill FAIL">新增风险 (${r.from}→${r.to})</span> <b>${esc(r.ruleId)} ${esc(r.title)}</b></div><small>${esc(r.detail)}</small></div>`).join('');
}
$('diffUploadBtn').onclick=()=>$('diffUploadInput').click();
$('diffUploadInput').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  setBusy(true,'正在解析对比版本图纸…');
  try{diffOtherDoc=await parseAuxiliaryFile(f);recomputeReviewAndEDM();toast('已完成跨版本差异复审');}
  catch(err){toast('对比版本解析失败：'+err.message);}
  finally{setBusy(false);e.target.value='';}
};
$('diffDemoBtn').onclick=async()=>{
  const [v1,v2,bore]=await Promise.all([fetchPresetJson('shaftV1'),fetchPresetJson('shaftV2'),fetchPresetJson('bore')]);
  renderDiffPanel([v1,v2,bore]);
};

// --- 1D Tolerance Stackup Calculator (Worst-Case + RSS 3σ) ---
function recalcStackupUI(){
  const box=$('stackResultBox');if(!box)return;
  const minA=parseFloat($('stackMinInput')?.value)||0;
  const maxA=parseFloat($('stackMaxInput')?.value)||0.5;
  const res=evaluateToleranceStackup(stackupLinks,{minAllowedMm:minA,maxAllowedMm:maxA});
  if(res.status==='UNKNOWN'){box.innerHTML=`<div class="blank" style="padding:12px">${esc(res.message)}</div>`;return;}
  const contribs=res.links.map(l=>`<span class="stack-pill ${res.topDriver&&l.label===res.topDriver.label?'top':''}">${l.sign>0?'+':'−'} ${esc(l.label)} · RSS方差 ${l.rssContribPct}%</span>`).join('');
  box.innerHTML=`<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span class="stpill ${res.status}">${res.status}</span><b>${res.linkCount} 环 1D 封闭尺寸链</b></div>
    <div class="fitkpis">
      <div><small>封闭环名义值</small><b>${fmtMm(res.nominalMm)} mm</b></div>
      <div><small>极值法 [Min ~ Max]</small><b>${fmtMm(res.wcMinMm)} ~ ${fmtMm(res.wcMaxMm)} mm</b></div>
      <div><small>统计法 RSS (3σ)</small><b>${fmtMm(res.rssMinMm)} ~ ${fmtMm(res.rssMaxMm)} mm</b></div>
      <div><small>极值 / RSS 半带宽</small><b>±${fmtMm(res.wcHalfTolMm)} / ±${fmtMm(res.rssHalfTolMm)} mm</b></div>
    </div>
    <div style="font-size:12.5px;margin-top:6px">${esc(res.conclusion)}</div>
    <div class="stack-contrib">${contribs}</div>`;
}
function renderStackupRows(){
  const host=$('stackRows');if(!host)return;
  host.innerHTML=stackupLinks.map((l,i)=>`<div class="stack-row" data-si="${i}">
    <select data-sf="sign"><option value="1" ${l.sign>0?'selected':''}>+ 增</option><option value="-1" ${l.sign<0?'selected':''}>− 减</option></select>
    <input type="text" data-sf="label" value="${esc(l.label)}">
    <input type="number" step="0.01" data-sf="nominalMm" value="${l.nominalMm}">
    <input type="number" step="0.001" data-sf="upperDevMm" value="${l.upperDevMm}">
    <input type="number" step="0.001" data-sf="lowerDevMm" value="${l.lowerDevMm}">
    <button type="button" class="stack-del" data-sdel="${i}" title="移除该环">×</button>
  </div>`).join('');
  host.querySelectorAll('[data-sf]').forEach(el=>el.addEventListener('input',e=>{
    const idx=+e.target.closest('.stack-row').dataset.si,f=e.target.dataset.sf;
    if(f==='label')stackupLinks[idx].label=e.target.value;
    else stackupLinks[idx][f]=parseFloat(e.target.value)||0;
    recalcStackupUI();
  }));
  host.querySelectorAll('[data-sdel]').forEach(btn=>btn.addEventListener('click',()=>{
    stackupLinks.splice(+btn.dataset.sdel,1);renderStackupRows();recalcStackupUI();
  }));
  recalcStackupUI();
}
$('stackMinInput')?.addEventListener('input',recalcStackupUI);
$('stackMaxInput')?.addEventListener('input',recalcStackupUI);
$('stackAddRowBtn')?.addEventListener('click',()=>{
  stackupLinks.push({label:`新增环 ${stackupLinks.length+1}`,sign:1,nominalMm:10,upperDevMm:0.05,lowerDevMm:-0.05,tolSource:'手工输入'});
  renderStackupRows();
});
$('stackDemoBtn')?.addEventListener('click',()=>{
  stackupLinks=[
    {label:'壳体内腔总宽 (增环)',sign:1,nominalMm:30.0,upperDevMm:0.15,lowerDevMm:-0.15,tolSource:'GB/T 1804-m'},
    {label:'转子叠片厚度 (减环)',sign:-1,nominalMm:24.0,upperDevMm:0.10,lowerDevMm:-0.10,tolSource:'显式公差'},
    {label:'波形垫圈压缩厚 (减环)',sign:-1,nominalMm:5.75,upperDevMm:0.08,lowerDevMm:-0.05,tolSource:'显式公差'}
  ];
  if($('stackMinInput'))$('stackMinInput').value='0.05';
  if($('stackMaxInput'))$('stackMaxInput').value='0.50';
  renderStackupRows();
});
$('stackLoadCurrentBtn')?.addEventListener('click',()=>{
  const dims=(currentEDM?.L2_Specifications?.dimensions||[]).filter(d=>!d.isAngular&&d.prefix!=='R'&&d.prefix!=='M'&&d.tolType!=='reference'&&d.effectiveMinLimit!=null);
  if(dims.length<2){toast('当前图纸可叠加的带公差线性尺寸不足 2 项');return;}
  stackupLinks=dims.slice(0,5).map((d,idx)=>({
    label:`${d.label||d.raw} (${d.tolSource||'显式'})`,
    sign:idx===0?1:-1,
    nominalMm:d.nominal,
    upperDevMm:d.effectiveUpperDev??0,
    lowerDevMm:d.effectiveLowerDev??0,
    tolSource:d.tolSource||'显式公差'
  }));
  renderStackupRows();
  toast(`已从当前图纸载入 ${stackupLinks.length} 个带公差尺寸环（含自动继承未注公差）`);
});
renderStackupRows();

// --- Tab 4: Rule Catalog ---
function renderRuleCatalog(){
  const el=$('ruleCatalogPanel');if(!el)return;
  const rows=[
    ['R-DOC-01','完整性及版本','GB/T 10609.1-2008','标题栏核心五项（名称/图号/材料/比例/版本）完备度核验'],
    ['R-DOC-02','完整性及版本','GB/T 14689-2008','拦截 #SH#/#PZ# 等未签审 CAD 模板占位符，核验审签链、图幅与投影声明'],
    ['R-DOC-03','完整性及版本','GB/T 10609.1-2008','修订履历表最新版本号与现行图栏交叉一致性校验'],
    ['R-DOC-04','跨文档及版本','GB/T 10609.1-2008','核查标题栏 2D 图纸版本与关联 3D 数模版本是否同步升版'],
    ['R-DOC-QUAL','清晰度与防误判','GB/T 14689-2008','模糊扫描件、伪矢量水印件与字体 CMap 乱码自动预警熔断，防止模糊像素误判 PASS'],
    ['R-DIM-01','尺寸与公差','GB/T 4458.5-2003','校验所有双行极限偏差数学合法性（上偏差 ES > 下偏差 EI，防止漏负号）'],
    ['R-DIM-02','制造与检验','GB/T 1800.1-2020','识别公差带宽 < 0.008 mm 的 IT5 级超精密加工与检测风险预警'],
    ['R-DIM-03','制图规范','GB/T 4458.4-2003','校验括弧参考尺寸 (X) 不得带公差、方框理论正确尺寸 [X] 须配公差框'],
    ['R-DIM-04','尺寸与公差','GB/T 193-2003','公制螺纹螺距标准（粗/细牙）、公差带 (6H/6g) 及盲孔旋合深度比 (1.25D~3.5D) 核验'],
    ['R-DIM-05','完整性及版本','GB/T 10609.1-2008','修订履历表“更改为/变更为 X”现行目标规格在图面正文的落地一致性交叉核验'],
    ['R-TOL-01','尺寸与公差','ISO 286-1:2010','ISO 286 全量公差带 (0~500mm / IT01~IT18 / a~zc, A~ZC) 微米级计算与孔轴大小写核验'],
    ['R-TOL-02','尺寸与公差','GB/T 1804-2000','检查自由尺寸是否被《技术要求》或图栏未注公差覆盖，并自动展开继承线性/角度极限偏差'],
    ['R-GDT-01','尺寸与公差','GB/T 1182-2018','几何公差有序基准引用完整性校验，自动检出图面漏标基准框的悬空引用 FAIL'],
    ['R-GDT-02','尺寸与公差','GB/T 1182-2018','形状公差（○/▱）不得引基准；方向/同轴度/跳动公差（⊥/∥/◎/↗/⇗）必须引基准'],
    ['R-GDT-03','尺寸与公差','GB/T 1182-2018','孔轴中心位置度/同轴度未标圆柱公差带直径符 ⌀ 的歧义提示'],
    ['R-GDT-04','尺寸与公差','GB/T 1182-2018','GD&T 基准系合法性（禁用字母 I/O/Q、重复基准、超 3 级基准）与形状/跳动误用 Ⓜ/Ⓛ 核验'],
    ['R-SURF-01','材料与工艺','GB/T 131-2006','精密配合圆柱面粗糙度标注完整性与 Ra 优先数列校验'],
    ['R-FUNC-01','功能设计','DEMO-SPEC-001','功能角色驱动规则：未确认角色时输出 UNKNOWN；确认为轴承安装面后执行 Ra ≤ 0.8 μm'],
    ['R-MAT-01/02','材料与风险','GB/T 39568-2020','核查去毛刺/未注圆角、电机轴热处理硬度区间及壳体防腐/RoHS 环保条款'],
    ['R-INSP-01','制造与检验','GB/T 1958-2017','FAI 检验气泡号【1~N】连号完整性、断号跳号与孤立气泡检查'],
    ['R-FIT-01','功能设计','DEMO-SPEC-001','跨图轴—孔极限间隙/过盈微米级工程计算、1D 尺寸链极值/RSS 叠加与跨版本失配干涉检出'],
    ['JC-R-SEAL-NBR','本体材料与企标','QMS-MI164-01 (DRB §5.7.2.2)','V2 本体图模式规则：(belongsToFamily ∈ {578, V28} ∧ isA SealingRing) → 受控牌号须为 NBR'],
    ['JC-R-GREASE-RUBBER','历史失效防呆','JC-CASE-11 / ECN-260702002','V2 本体禁忌边 prohibitsMaterial：油脂接触橡胶件严禁使用 EPDM，防止体积溶胀卡死'],
    ['JC-R-GEARBOX-MATERIAL','本体语义消歧','QMS-MI164-01 (DRB §5.1.3.1)','精准区分塑料齿轮盒 (PBT+GF30%) 与冲压金属大壳 (BDJ3+ZM)，消除传统关键词假阳性报错'],
    ['JC-R-GEARBOX-CENTER','特殊特性与啮合','QMS-MI164-01 (DRB §5.1.5.3)','塑料齿轮盒蜗轮蜗杆 ▲轴间中心距 33.6±0.05 mm 关键特殊特性核验'],
    ['JC-R-SEAL-FIT','跨图配合与尺寸链','QMS-MI164-01 (DRB §5.7.4 / §5.2.14.2)','O形圈分档预拉伸率核算（4.87~13.2mm ≤8%；14~38.7mm ≤6%）与反推对偶轴颈窗口'],
    ['JC-R-DYNAMIC-SEAL-RA','历史失效防呆','JC-CASE-07 / ECN231030004','跨图 matesWith 风险传导：中O环对偶斜齿轮 Ø27 动态密封面粗糙度 Ra 0.3~2.5 μm 闭环'],
    ['JC-R-HOUSING-LEAK','标准与试验闭环','DW303101 注记5','一图多料号变体 (303101A/303102A) 自动继承专用治具浸水气密检验要求并核查实测记录'],
    ['JC-R-IP','标准与试验闭环','GB/T 4208-2017','本体边界护栏：严格区分单件大壳水检工序要求与整机装配态 GB/T 4208 IP 型式试验'],
    ['JC-R-SUBSTANCES','环保与禁用物质','GB/T 30512-2014','本体材料拆分：金属基材 + 表面锌铝镁镀层（≥7μm）逐层均质材料六类禁用物质合规核查'],
    ['R-3D-01','3D/三源一致性','ISO 10303-21 (STEP)','2D 图号 / 3D 文件名 / STEP 内部 PRODUCT 属性 / DFM 模号与料号三源一致性核查'],
    ['R-3D-02','3D/三源一致性','PDM/DFM 闭环','3D STEP 导出时间戳与 DFM 评审报告及 2D 图纸版本时间线同步与修改闭环校验'],
    ['R-3D-03','3D 几何包络','ISO 10303-21 (STEP)','纯前端 B-Rep 顶点/封闭圆环精确包围盒 (L×W×H) 与 DFM 标称外形尺寸三轴偏差对账'],
    ['R-3D-04','3D 拓扑健康','ISO 10303-21 (STEP)','实体水密性 (CLOSED_SHELL/OPEN_SHELL)、多体结构 (MANIFOLD_SOLID_BREP) 与建模容差核查'],
    ['R-3D-05','3D 特征与 PMI','ISO 10303-242','B-Rep 法向自动分离内孔/外凸台、关键孔径与深度核验及 3D PMI (MBD) 完备性核查'],
    ['R-3D-06','注塑 DFM 闭环','GB/T 14486-2008','材料牌号变体(PBT+GF30%/PBT GF30)、收缩率窗口、淬硬模仁钢材与 DFM 结构变更待确认闭环'],
    ['R-3D-07','2D↔3D 特征对账','ISO 10303-21 (STEP)','2D 工程图直径/主包络与 3D B-Rep 内孔/外凸台特征实例级一致性自动核对'],
    ['R-3D-08','3D 拔模与滑块','注塑 DFM 规范','基于 B-Rep 面法向与圆锥半角识别零拔模面(<0.5°)、偏小拔模(0.5°~1.5°)及垂直侧孔/滑块倒扣'],
    ['R-3D-09','3D 壁厚均匀性','注塑 DFM 规范','对置平行平面自动采样壁厚分布（最小/中位/P90/均匀比），识别薄壁短射与厚壁缩痕风险'],
    ['R-3D-10','3D 深径比与多体','机加工/模具 DFM','识别深窄孔 (L/D>4)、细长凸柱 (H/D>4.5) 及多实体包围盒空间重叠干涉风险']
  ];
  el.innerHTML=`<table class="catatable">
    <thead><tr><th>规则ID</th><th>评审维度</th><th>规范 / 图谱溯源依据</th><th>审核逻辑说明</th></tr></thead>
    <tbody>${rows.map(([id,dim,code,desc])=>{
      const s=STANDARDS_INDEX[code]||{code,title:code,sourceType:'demo_threshold'};
      return `<tr><td><span class="rulecode">${esc(id)}</span></td><td>${esc(dim)}</td><td>${formatStdBadge(s)}</td><td>${esc(desc)}</td></tr>`;
    }).join('')}</tbody>
  </table>`;
}

// --- 3D STEP B-Rep Geometry & DFM Analyzer + 2D/3D/DFM Three-Source Cross-Check Panel ---
function mountStep3dViewerIfNeeded(){
  const cvs=$('step3dCanvas');
  if(!cvs||!activeStepData||$('tab-step3d')?.hidden)return;
  if(stepViewerInstance){stepViewerInstance.destroy();stepViewerInstance=null;}
  stepViewerInstance=createStepWireframeViewer(cvs,activeStepData);
  if(stepViewerInstance&&activeStepColorMode!=='cad')stepViewerInstance.setColorMode(activeStepColorMode);
}

function renderStep3dPanel(){
  const host=$('step3dPanel');if(!host)return;
  const edm2D=isPresetKey(key)?null:(data.items.length?currentEDM:null);
  currentThreeSource=runThreeSourceCrossCheck({stepData:activeStepData,edm2D,dfmData:activeDfmData,pullAxis:activeStepPullAxis});
  const badge=$('step3dTabBadge');
  if(badge){
    if(activeStepData||activeDfmData){
      const alerts=(currentThreeSource.counts.FAIL||0)+(currentThreeSource.counts.WARNING||0);
      badge.textContent=alerts?`${alerts}预警`:'已就绪';
    }else badge.textContent='—';
  }

  const s=activeStepData,d=activeDfmData,xc=currentThreeSource;
  if(stepViewerInstance){stepViewerInstance.destroy();stepViewerInstance=null;}

  const topHtml=`
    <div class="step3d-top">
      <div>
        <h3>🧊 3D STEP (.stp/.step) B-Rep 几何与 DFM 深度审核 · 2D / 3D / DFM 三源对账</h3>
        <p>纯浏览器零依赖解析 ISO-10303-21 B-Rep 拓扑：自动分离 <b>内孔 / 外凸台（含深径比 L/D）</b>、采样 <b>对置面壁厚分布</b>、计算 <b>拔模角与侧孔/滑块倒扣</b>、核查 <b>多实体空间重叠</b>，并支持 3D 跨版本对比与 2D/3D/DFM 三源对账。</p>
      </div>
      <div class="step3d-actions">
        <input id="step3dFileInput" type="file" accept=".stp,.step" hidden>
        <input id="step3dDiffInput" type="file" accept=".stp,.step" hidden>
        <input id="dfmFileInput" type="file" accept=".pptx,.ppt" hidden>
        <button type="button" class="btn primary" id="uploadStep3dBtn">🧊 ${s?'更换 3D STEP':'上传 3D STEP (.stp)'}</button>
        ${s?'<button type="button" class="btn" id="uploadStepDiffBtn">🔀 对比另一版 STEP</button>':''}
        <button type="button" class="btn" id="uploadDfmBtn">📊 ${d?'更换 DFM 报告':'挂载模具 DFM (.pptx/.ppt)'}</button>
        ${(s||d||activeStepCompareData)?'<button type="button" class="btn" id="clearStep3dBtn">清空 3D/DFM</button>':''}
      </div>
    </div>`;

  if(!s&&!d){
    host.innerHTML=topHtml+`<div class="blank" style="padding:36px 20px">尚未挂载 3D STEP 数模或模具 DFM 报告。<br>点击上方按钮或直接将 <code>.stp / .step / .pptx / .ppt</code> 文件拖入页面任意位置，即可秒级执行 B-Rep 内孔/凸台分类、壁厚与拔模 DFM 分析及 2D/3D/DFM 三源一致性审计。</div>`;
  }else{
    const f3=s?.features3D||{};
    const wt=f3.wallThickness;
    const pullAx=xc.activePullAxis||f3.draft?.defaultPullAxis||'Z';
    const dr=f3.draft?.axes?.[pullAx];
    const kpiHtml=s?`<div class="step3d-kpis">
      <div class="step3d-kpi"><small>3D 精确包络 (L×W×H)</small><b>${esc(s.bbox.sorted.join(' × '))} ${esc(s.lengthUnit)}</b></div>
      <div class="step3d-kpi"><small>B-Rep 实体 / 内孔 / 外凸台</small><b>${s.topology.solidBodies} 体 · ${f3.internalHoles?.length||0} 孔 · ${f3.externalBosses?.length||0} 柱 (${s.topology.openShells}破面)</b></div>
      <div class="step3d-kpi"><small>壁厚中位 / 最小 / 均匀比</small><b>${wt?.sampleCount?`${wt.nominalMm}mm (min ${wt.minMm} · 比${wt.uniformityRatio??'—'})`:'无对置平面'}</b></div>
      <div class="step3d-kpi"><small>拔模(${pullAx}轴) 零拔模 / 侧孔滑块</small><b>${dr?`${dr.zeroDraftTotal} 零拔模 · ${dr.sideActionHoles.length} 侧孔`:'—'} · ${s.elapsedMs}ms</b></div>
    </div>`:'';

    const wtBarsHtml=(wt?.histogram?.length&&wt.sampleCount)?`<div style="margin-top:10px">
      <small style="font-weight:700;color:#274441">3D 对置平行面壁厚分布 (${wt.sampleCount} 组采样 · 范围 ${wt.minMm}~${wt.maxMm} mm)</small>
      <div class="wt-bars">${wt.histogram.map(b=>{
        const pct=Math.round((b.count/Math.max(1,wt.sampleCount))*100);
        const cls=/过薄/.test(b.label)?'danger':(/缩痕/.test(b.label)?'warn':'');
        return `<div class="wt-row"><span>${esc(b.label)}</span><div class="wt-track"><div class="wt-fill ${cls}" style="width:${pct}%"></div></div><b>${b.count} (${pct}%)</b></div>`;
      }).join('')}</div>
    </div>`:'';

    const solidsHtml=(s?.solidDetails?.length>1)?`<div style="margin-top:9px">
      <small style="font-weight:700;color:#274441">多实体结构明细 (${s.solidDetails.length} 个 MANIFOLD_SOLID_BREP)</small>
      <div class="cyl-chips">${s.solidDetails.map(sd=>`<span class="cyl-chip fillet">${esc(sd.name)} · ${sd.sortedSize.join('×')}mm · ${sd.faceCount}面</span>`).join('')}</div>
    </div>`:'';

    const viewerCol=s?`
      <div class="step3d-card">
        <h4><span>交互式 3D B-Rep &amp; DFM 视图 · ${esc(s.fileName)}</span><span class="tag-chip">${esc(s.header.apProtocol)}</span></h4>
        <div class="step3d-canvaswrap"><canvas id="step3dCanvas"></canvas></div>
        <div class="step3d-toolbar">
          <button type="button" data-sview="iso">等轴测</button>
          <button type="button" data-sview="front">正视</button>
          <button type="button" data-sview="top">俯视</button>
          <button type="button" data-sview="side">侧视</button>
          <button type="button" id="toggleStepBoxBtn">包络框</button>
          <button type="button" id="resetStepViewBtn">重置</button>
        </div>
        <div class="step3d-subbar">
          <span><b>着色模式：</b></span>
          <button type="button" class="tinybtn ${activeStepColorMode==='cad'?'active':''}" data-scolor="cad">标准线框</button>
          <button type="button" class="tinybtn ${activeStepColorMode==='dfm'?'active':''}" data-scolor="dfm">🔥 DFM 拔模/侧孔热图</button>
          <button type="button" class="tinybtn ${activeStepColorMode==='features'?'active':''}" data-scolor="features">🔵 内孔 vs 🟢 凸台</button>
          <span style="margin-left:auto"><b>脱模轴：</b></span>
          ${['X','Y','Z'].map(ax=>`<button type="button" class="tinybtn ${pullAx===ax?'active':''}" data-spull="${ax}">${ax}轴${f3.draft?.defaultPullAxis===ax?'(荐)':''}</button>`).join('')}
        </div>
        <div style="margin-top:10px">
          <small style="font-weight:700;color:#1e40af">B-Rep 分类内孔 Top 10 (共 ${f3.internalHoles?.length||0} 处)</small>
          <div class="cyl-chips">${(f3.internalHoles||[]).slice(0,10).map(h=>`<span class="cyl-chip ${h.ldRatio>4?'warn':''}">⌀${h.diameter} <small>深${h.lengthMm}mm·L/D=${h.ldRatio}·${esc(h.axisTag)}</small></span>`).join('')||'<small>无显著完整内孔</small>'}</div>
          ${(f3.externalBosses?.length)?`<div style="margin-top:8px"><small style="font-weight:700;color:#15803d">B-Rep 分类外凸台/柱 Top 8 (共 ${f3.externalBosses.length} 处)</small><div class="cyl-chips">${f3.externalBosses.slice(0,8).map(b=>`<span class="cyl-chip ${b.ldRatio>4.5?'warn':'boss'}">⌀${b.diameter} <small>高${b.lengthMm}mm·H/D=${b.ldRatio}·${esc(b.axisTag)}</small></span>`).join('')}</div></div>`:''}
          ${s.microFillets.length?`<div style="margin-top:8px"><small style="font-weight:700;color:#4b5563">微圆角分布 (R ≤ 1mm)</small><div class="cyl-chips">${s.microFillets.slice(0,8).map(f=>`<span class="cyl-chip fillet">R${f.radius} (${f.count}面)</span>`).join('')}</div></div>`:''}
          ${wtBarsHtml}${solidsHtml}
        </div>
      </div>`:`<div class="step3d-card"><h4>尚未上传 3D STEP 数模</h4><p style="font-size:12.5px;color:#556b68">当前仅挂载了 DFM 报告（${esc(d.fileName)}）。上传配套 <code>.stp / .step</code> 文件后即可自动开启交互式 3D DFM 视图、壁厚/拔模/内孔分类分析与三源对账。</p></div>`;

    const matrixRows=xc.matrix.map(r=>`<tr><td><b>${esc(r.field)}</b></td><td>${esc(r.v2d)}</td><td>${esc(r.v3d)}</td><td>${esc(r.vDfm)}</td></tr>`).join('');
    const checkCards=xc.checks.map(c=>`
      <div class="xc-card xc-${esc(c.status)}">
        <div class="xc-head"><span class="xc-pill">${esc(c.status)}</span><span class="rulecode">${esc(c.ruleId)}</span><b>${esc(c.title)}</b></div>
        <div class="xc-meta"><b>实测：</b>${esc(c.actualValue)}</div>
        <div class="xc-detail">${esc(c.detail)}</div>
        <div class="xc-sug"><b>建议：</b>${esc(c.suggestion)}</div>
      </div>`).join('');

    const stepDiffObj=(s&&activeStepCompareData)?compareStepModels(activeStepCompareData,s):null;
    const stepDiffCard=stepDiffObj?`
      <div class="step3d-card" style="margin-top:12px">
        <h4><span>🔀 3D STEP 跨版本几何差异对比</span><span class="tag-chip">${esc(stepDiffObj.fileA)} → ${esc(stepDiffObj.fileB)}</span></h4>
        <div style="font-size:12.5px;color:#1b3835;margin-bottom:6px"><b>变更摘要：</b>${esc(stepDiffObj.summary)}</div>
        <div class="cyl-chips">
          <span class="cyl-chip fillet">包络变化: ${stepDiffObj.envDelta.map(v=>(v>=0?'+':'')+v).join(' / ')} mm</span>
          ${stepDiffObj.wallMedianDelta!=null?`<span class="cyl-chip fillet">中位壁厚变化: ${stepDiffObj.wallMedianDelta>=0?'+':''}${stepDiffObj.wallMedianDelta} mm</span>`:''}
          ${stepDiffObj.zeroDraftDelta!=null?`<span class="cyl-chip ${stepDiffObj.zeroDraftDelta>0?'warn':'boss'}">零拔模面变化: ${stepDiffObj.zeroDraftDelta>=0?'+':''}${stepDiffObj.zeroDraftDelta} 处</span>`:''}
        </div>
        ${stepDiffObj.addedHoles.length?`<div style="margin-top:7px"><small style="font-weight:700;color:#15803d">新增内孔特征：</small>${stepDiffObj.addedHoles.slice(0,6).map(h=>`<span class="cyl-chip boss">⌀${h.diameter}×${h.lengthMm}mm(${esc(h.axisTag)})</span>`).join(' ')}</div>`:''}
        ${stepDiffObj.removedHoles.length?`<div style="margin-top:6px"><small style="font-weight:700;color:#b91c1c">移除内孔特征：</small>${stepDiffObj.removedHoles.slice(0,6).map(h=>`<span class="cyl-chip warn">⌀${h.diameter}×${h.lengthMm}mm(${esc(h.axisTag)})</span>`).join(' ')}</div>`:''}
      </div>`:'';

    const dfmDigest=d?`
      <div class="step3d-card" style="margin-top:12px">
        <h4><span>DFM 评审摘录 · ${esc(d.moldNo||d.fileName)} (${esc(d.format.toUpperCase())})</span><span class="tag-chip">变更建议 ${d.changeProposals.length} 项 · 待确认 ${d.openConfirmCount} 处</span></h4>
        ${d.changeProposals.length?`<small style="font-weight:700;color:#b45309">结构 / 拔模 / 公差修改建议摘录：</small><ul class="dfm-list">${d.changeProposals.slice(0,10).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<small>未检出显式修改建议</small>'}
        ${d.openConfirmItems.length?`<div style="margin-top:8px"><small style="font-weight:700;color:#1d4ed8">待客户确认 / Open 项摘录：</small><ul class="dfm-list">${d.openConfirmItems.slice(0,8).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
      </div>`:'';

    const auditCol=`
      <div class="step3d-card">
        <h4><span>2D / 3D / DFM 深度审核与三源对账 (${xc.checks.length}项)</span><span class="tag-chip">FAIL ${xc.counts.FAIL} · WARN ${xc.counts.WARNING} · PASS ${xc.counts.PASS}</span></h4>
        <table class="xc-table">
          <thead><tr><th>对账维度</th><th>2D 受控图</th><th>3D STEP 数模</th><th>模具 DFM 报告</th></tr></thead>
          <tbody>${matrixRows}</tbody>
        </table>
        <div class="xc-cards">${checkCards}</div>
      </div>`;

    host.innerHTML=topHtml+kpiHtml+`<div class="step3d-grid">${viewerCol}${auditCol}</div>`+stepDiffCard+dfmDigest;
  }

  // Bind controls
  $('uploadStep3dBtn')?.addEventListener('click',()=>$('step3dFileInput')?.click());
  $('uploadStepDiffBtn')?.addEventListener('click',()=>$('step3dDiffInput')?.click());
  $('uploadDfmBtn')?.addEventListener('click',()=>$('dfmFileInput')?.click());
  $('step3dFileInput')?.addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)handleStepFile(f);});
  $('step3dDiffInput')?.addEventListener('change',async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return;
    setBusy(true,`正在解析对比版 3D STEP (${f.name})…`);
    try{
      activeStepCompareData=parseStepModel(await f.arrayBuffer(),f.name);
      renderStep3dPanel();
      toast(`已完成 3D 跨版本差异比对：${f.name} → ${activeStepData?.fileName||''}`);
    }catch(err){toast('对比版 STEP 解析失败：'+(err.message||err));}
    finally{setBusy(false);}
  });
  $('dfmFileInput')?.addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)handleDfmFile(f);});
  $('clearStep3dBtn')?.addEventListener('click',()=>{activeStepData=null;activeStepCompareData=null;activeDfmData=null;activeStepPullAxis=null;activeStepColorMode='cad';renderStep3dPanel();toast('已清空已挂载的 3D STEP 与 DFM 报告');});
  host.querySelectorAll('[data-sview]').forEach(btn=>btn.addEventListener('click',()=>stepViewerInstance?.setView(btn.dataset.sview)));
  host.querySelectorAll('[data-scolor]').forEach(btn=>btn.addEventListener('click',()=>{
    activeStepColorMode=btn.dataset.scolor;
    stepViewerInstance?.setColorMode(activeStepColorMode);
    host.querySelectorAll('[data-scolor]').forEach(b=>b.classList.toggle('active',b.dataset.scolor===activeStepColorMode));
  }));
  host.querySelectorAll('[data-spull]').forEach(btn=>btn.addEventListener('click',()=>{
    activeStepPullAxis=btn.dataset.spull;
    renderStep3dPanel();
  }));
  $('toggleStepBoxBtn')?.addEventListener('click',()=>stepViewerInstance?.toggleBox());
  $('resetStepViewBtn')?.addEventListener('click',()=>{activeStepColorMode='cad';stepViewerInstance?.reset();host.querySelectorAll('[data-scolor]').forEach(b=>b.classList.toggle('active',b.dataset.scolor==='cad'));});

  if(s&&!$('tab-step3d')?.hidden)setTimeout(()=>mountStep3dViewerIfNeeded(),30);
}

// --- Tab 3.8: Four-Layer Local Memory Engineering & Controlled Ontology Self-Iteration ---
async function captureFeedbackEvent(partial){
  try{
    const ev={
      doc_fingerprint:currentReview?.runMeta?.docFingerprint||'',
      drawing_name:data?.name||activeStepData?.fileName||'',
      part_family:currentEDM?.L5_Context?.partFamily||'general_machined',
      evidence_ref:`${data?.name||''}#ui-feedback`,
      ...partial
    };
    const res=await submitFeedbackEvent(ev);
    if(res?.status)memoryState=res.status;
    if(res?.conflict)toast('⚠️ 记忆冲突预警：检测到与历史同类裁定相反的结论，已标记为 CONFLICT 待专家仲裁！');
    renderMemoryPanel();
  }catch{}
}

async function refreshMemoryStatus(){
  memoryState=await fetchMemoryStatus();
  renderMemoryPanel();
}

function renderMemoryPanel(){
  const host=$('memoryPanel');if(!host)return;
  const ms=memoryState||{
    mode:'loading',
    ontology_meta:{version:'2.1.0',classes:40,relations:46,entities:265,edges:382},
    counts:{feedback_open:0,feedback_conflict:0,feedback_expired:0,feedback_resolved:0,episodic_active:0,material_aliases:0,role_bindings:0,proposals_pending:0,proposals_approved:0},
    feedback_events:[],episodic_cases:[],proposals:[],changelog:[]
  };
  currentDetectedGaps=detectOntologyGaps(currentEDM,currentReview,activeStepData);
  currentRecalledPrecedents=recallEpisodicPrecedents(currentEDM,currentReview,activeStepData,ms.episodic_cases,currentThreeSource);

  const badge=$('memoryTabBadge');
  if(badge){
    const pend=(ms.counts?.proposals_pending||0)+(ms.counts?.feedback_conflict||0);
    badge.textContent=pend?`${pend}待审`:`${ms.counts?.episodic_active||0}判例`;
  }

  const isLocal=ms.mode==='local_server';
  const c=ms.counts||{};
  const om=ms.ontology_meta||{};

  const topHtml=`
    <div class="step3d-top">
      <div>
        <h3>🧠 四层本地记忆工程 &amp; 本体受控自迭代中心（V2.1 · L1–L4 + IOF/QUDT）</h3>
        <p>遵循 <b>「记忆 ≠ 权威本体 · 严禁静默改写」</b> 工业红线：审图产生反馈与缺口 → 聚合 OCP 变更提案 → <b>三道隔离沙箱门禁（validate_v2 + Track B + 影响分析）</b> → 专家批准发版并自动同步 OWL/JS。</p>
      </div>
      <div class="step3d-actions">
        <span class="stdchip ${isLocal?'st-drawing_clause':'st-historical_case'}"><b>${isLocal?'🟢 本地闭环服务已连':'🟡 纯静态离线模式'}</b><small>本体 v${esc(om.version||'2.1.0')} · ${om.entities||265}实体</small></span>
        <button type="button" class="btn primary" id="memProposeBtn" ${!isLocal?'disabled title="请通过 python3 start_workbench.py 本地启动后使用"':''}>🔍 聚类生成 OCP 提案</button>
        <button type="button" class="btn" id="memDecayBtn" ${!isLocal?'disabled':''}>🧹 过期特例衰减归档</button>
        <button type="button" class="btn" id="memExportJsonlBtn">📥 导出反馈 JSONL</button>
      </div>
    </div>`;

  const kpiHtml=`<div class="step3d-kpis">
    <div class="step3d-kpi"><small>① 工作记忆 · 当前运行快照</small><b>${esc(currentReview?.runMeta?.runId||'待解析')} (${currentReview?.runMeta?.elapsedMs??'—'}ms)</b></div>
    <div class="step3d-kpi"><small>② 情景记忆 · 活跃历史判例</small><b>${c.episodic_active||0} 案（当前图召回 ${currentRecalledPrecedents.length} 案）</b></div>
    <div class="step3d-kpi"><small>③ 语义记忆 · 材料别名 / 角色绑定</small><b>${c.material_aliases||0} 材料别名 · ${c.role_bindings||0} 角色记忆</b></div>
    <div class="step3d-kpi"><small>④ 程序记忆 · 待审反馈 / 冲突 / 提案</small><b>${c.feedback_open||0} 待处理 · ${c.feedback_conflict||0} 冲突 · ${c.proposals_pending||0} 提案</b></div>
  </div>`;

  const precHtml=currentRecalledPrecedents.length
    ? currentRecalledPrecedents.map(p=>`<div class="mem-prec">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <b>📌 [${esc(p.case_id)}] ${esc(p.title)}</b>
          <span><span class="stpill INFO">匹配 ${p.matchScore}%</span> <span class="tag-chip">${esc(p.reuse_level||'L4')}</span></span>
        </div>
        <div style="color:#3c5870;margin:4px 0"><b>召回依据：</b>${esc((p.matchReasons||[]).join(' · '))}</div>
        <div style="color:#1b3328"><b>历史处置：</b>${esc(p.resolution)}${p.ecn_ref?` <code>${esc(p.ecn_ref)}</code>`:''}</div>
      </div>`).join('')
    : '<div class="blank" style="padding:18px">当前图纸暂无高匹配历史判例；工程师人工判定或登记偏离后将自动沉淀至情景记忆库。</div>';

  const gapsHtml=currentDetectedGaps.length
    ? currentDetectedGaps.map((g,idx)=>`<div class="mem-gap">
        <div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span class="stpill ${g.severity==='HIGH'?'FAIL':'WARNING'}">${esc(g.severity)}</span><b>${esc(g.title)}</b></div>
          <div style="color:#4f5e54;margin-top:3px">${esc(g.detail)}</div>
        </div>
        <button type="button" class="tinybtn" data-mem-send-gap="${idx}" style="white-space:nowrap">📥 送入候选池</button>
      </div>`).join('')
    : '<div class="blank" style="padding:18px">当前图纸材料、QUDT 单位与规则覆盖良好，未检出显著本体缺口。</div>';

  const proposalsHtml=(ms.proposals||[]).length
    ? ms.proposals.map(pr=>{
        const sb=pr.sandbox_report;
        const gatesHtml=sb?`<div class="gate-list">
          <div style="font-weight:700;color:${sb.passed?'#15803d':'#b91c1c'}">🧪 沙箱门禁结论：${sb.passed?'全部通过 (可审批合入)':'门禁拦截 (禁止合入)'} · ${esc(sb.tested_at||'')}</div>
          ${(sb.gates||[]).map(g=>`<div class="gate-row"><span class="stpill ${g.status}">${esc(g.status)}</span><b>${esc(g.gate)}：</b><span>${esc(g.detail)}</span></div>`).join('')}
        </div>`:'';
        const apprHtml=pr.approval_record?`<div style="margin-top:6px;font-size:11.5px;color:#1d4ed8"><b>签审留痕：</b>${esc(pr.approval_record.actor)} · ${esc(pr.approval_record.decision)} · ${esc(pr.approval_record.applied_detail||pr.approval_record.reason||'')}</div>`:'';
        const canSandbox=isLocal&&['DRAFT','SANDBOX_FAILED','SANDBOX_PASSED'].includes(pr.status);
        const canApprove=isLocal&&pr.status==='SANDBOX_PASSED';
        const canReject=isLocal&&!['APPROVED','REJECTED'].includes(pr.status);
        return `<div class="ocp-card st-${esc(pr.status)}">
          <div class="ocp-head">
            <span class="stpill ${pr.status==='APPROVED'||pr.status==='SANDBOX_PASSED'?'PASS':(pr.status==='DRAFT'?'WARNING':'FAIL')}">${esc(pr.status)}</span>
            <span class="rulecode">${esc(pr.proposal_id)}</span>
            <span class="tag-chip">${esc(pr.target_level)} → ${esc(pr.target_module)}</span>
            <b>${esc(pr.title)}</b>
          </div>
          <div style="font-size:12px;color:#2c433b">${esc(pr.rationale)}</div>
          <div style="font-size:11.5px;color:#556b64;margin-top:3px">IOF/QUDT 对齐：<code>${esc(pr.iof_alignment?.iof_uri||'')}</code> ${pr.iof_alignment?.bfo_uri?`· <code>${esc(pr.iof_alignment.bfo_uri)}</code>`:''} ｜ 触发事件：<code>${esc((pr.source_event_ids||[]).join(', '))}</code></div>
          ${gatesHtml}${apprHtml}
          <div class="ocp-actions">
            ${canSandbox?`<button type="button" class="tinybtn" data-ocp-sandbox="${esc(pr.proposal_id)}">🧪 运行沙箱三道门禁</button>`:''}
            ${canApprove?`<button type="button" class="locbtn manual-pass" data-ocp-approve="${esc(pr.proposal_id)}">✅ 专家批准并合入发版</button>`:''}
            ${canReject?`<button type="button" class="locbtn manual-fail" data-ocp-reject="${esc(pr.proposal_id)}">❌ 驳回提案</button>`:''}
          </div>
        </div>`;
      }).join('')
    : '<div class="blank" style="padding:18px">暂无待审批本体变更提案（OCP）。可先将右侧本体缺口送入候选池，再点击顶部「🔍 聚类生成 OCP 提案」。</div>';

  const fmtPayloadZh=ev=>{
    const p=ev.payload||{};
    if(ev.event_type==='unmapped_material')return `未收录材料：${p.raw_material||'—'}（建议归类 ${p.suggested_family||'工程材料'}）`;
    if(ev.event_type==='material_alias_candidate')return `材料别名：「${p.raw_material||'—'}」→ ${p.canonical_label||p.canonical_id||''}`;
    if(ev.event_type==='rule_exception')return `规则 ${p.rule_id||''} 偏离放行：${p.reason||''}${ev.valid_until?`（有效期至 ${ev.valid_until}）`:''}`;
    if(ev.event_type==='manual_decision')return `规则 ${p.rule_id||''} 人工裁定：${p.decision||''} ${p.note||''}`;
    if(ev.event_type==='role_override')return `功能角色确认：${p.feature_hint||''} → ${p.role||''}`;
    return p.note||p.reason||p.rule_title||p.raw_material||'结构化反馈记录';
  };
  const fbRows=(ms.feedback_events||[]).slice(0,12).map(ev=>`<tr>
    <td><code>${esc(ev.event_id)}</code></td>
    <td><span class="tag-chip">${esc(ev.category||'')}</span></td>
    <td>${esc(ev.event_type)}</td>
    <td>${esc(ev.drawing_name||'—')}</td>
    <td><span class="stpill ${ev.status==='RESOLVED'?'PASS':(ev.status==='CONFLICT'?'FAIL':(ev.status==='EXPIRED_ARCHIVED'?'INFO':'WARNING'))}">${esc(ev.status)}</span></td>
    <td style="font-size:12px">${esc(fmtPayloadZh(ev))}</td>
  </tr>`).join('');
  const rawLogCard=demoConfig?.hide_raw_memory_logs?'':`
    <div class="step3d-card">
      <h4><span>④ 程序记忆 · 反馈与冲突留痕日志 (<code>kg/memory/feedback_events.jsonl</code>)</span><span class="tag-chip">总计 ${c.feedback_total||0} 条 · 冲突 ${c.feedback_conflict||0} · 过期归档 ${c.feedback_expired||0}</span></h4>
      ${fbRows?`<div class="featlist" style="max-height:240px"><table class="feattable"><thead><tr><th>事件ID</th><th>归因分类</th><th>类型</th><th>来源图纸</th><th>状态</th><th>内容摘要</th></tr></thead><tbody>${fbRows}</tbody></table></div>`:'<div class="blank" style="padding:14px">暂无反馈事件记录</div>'}
    </div>`;

  host.innerHTML=topHtml+kpiHtml+`
    <div class="mem-grid">
      <div class="step3d-card">
        <h4><span>② 情景记忆 · 当前图纸相似历史判例召回</span><span class="tag-chip">非阻塞参考 · 对齐 iof-maint:FailureEvent</span></h4>
        ${precHtml}
      </div>
      <div class="step3d-card">
        <h4><span>① 自动本体/QUDT 缺口捕手（当前图纸）</span><span class="tag-chip">检出 ${currentDetectedGaps.length} 项缺口</span></h4>
        ${gapsHtml}
      </div>
    </div>
    <div class="step3d-card">
      <h4><span>⑤ 受控本体自迭代提案队列 (OCP · 沙箱三道门禁 → 专家审批发版)</span><span class="tag-chip">待审 ${c.proposals_pending||0} · 已合入 ${c.proposals_approved||0}</span></h4>
      ${proposalsHtml}
    </div>${rawLogCard}`;

  // Bind Memory & Evolution Actions
  $('memProposeBtn')?.addEventListener('click',async()=>{
    try{
      setBusy(true,'正在聚类反馈与缺口并生成 OCP 本体变更提案…');
      const r=await requestPropose();
      memoryState=r.status;renderMemoryPanel();
      toast(r.created?.length?`已生成 ${r.created.length} 份结构化 OCP 提案，请先运行沙箱门禁`:'当前无新的未覆盖缺口可生成提案');
    }catch(err){toast('生成提案失败：'+err.message);}finally{setBusy(false);}
  });
  $('memDecayBtn')?.addEventListener('click',async()=>{
    try{
      const r=await requestMemoryDecay();
      memoryState=r.status;renderMemoryPanel();
      toast(`记忆衰减完成：归档过期反馈 ${r.decay.archived_events} 条、过期判例 ${r.decay.archived_cases} 条`);
    }catch(err){toast('衰减归档失败：'+err.message);}
  });
  $('memExportJsonlBtn')?.addEventListener('click',()=>{
    const txt=buildFeedbackJsonlText(memoryState?.feedback_events||[]);
    const url=URL.createObjectURL(new Blob([txt],{type:'application/x-ndjson;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='feedback_events.jsonl';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  host.querySelectorAll('[data-mem-send-gap]').forEach(btn=>btn.addEventListener('click',async()=>{
    const g=currentDetectedGaps[+btn.dataset.memSendGap];if(!g)return;
    const r=await submitFeedbackEvent(g.eventPayload);
    if(r?.status)memoryState=r.status;else await refreshMemoryStatus();
    renderMemoryPanel();
    toast(r?.deduplicated?`候选池中已存在「${g.title}」，已累加频次`:`已将「${g.title}」送入本地本体演进候选池`);
  }));
  host.querySelectorAll('[data-ocp-sandbox]').forEach(btn=>btn.addEventListener('click',async()=>{
    const pid=btn.dataset.ocpSandbox;
    try{
      setBusy(true,`正在隔离沙箱中对 ${pid} 执行三道门禁验证 (L1-L4/IOF/QUDT + Track B)…`);
      const r=await requestSandbox(pid);
      memoryState=r.status;renderMemoryPanel();
      toast(r.proposal?.status==='SANDBOX_PASSED'?`✅ ${pid} 三道沙箱门禁全部通过，可点击「专家批准」合入发版`:`❌ ${pid} 沙箱门禁未通过，已拦截合入`);
    }catch(err){toast('沙箱验证失败：'+err.message);}finally{setBusy(false);}
  }));
  host.querySelectorAll('[data-ocp-approve]').forEach(btn=>btn.addEventListener('click',async()=>{
    const pid=btn.dataset.ocpApprove;
    const actor=prompt(`批准合入提案 ${pid} 至本体模块并自动重建 TTL/JS，请输入审批专家姓名：`,'工业本体评审专家');
    if(!actor)return;
    try{
      setBusy(true,`正在合入 ${pid}、升版模块并同步重建 OWL Turtle 与前端图谱…`);
      const r=await requestApprove(pid,actor,'工作台专家审批通过');
      memoryState=r.status;renderMemoryPanel();
      toast(`🎉 提案 ${pid} 已审批发版！刷新页面即可加载最新本体版本`);
    }catch(err){toast('审批合入失败：'+err.message);}finally{setBusy(false);}
  }));
  host.querySelectorAll('[data-ocp-reject]').forEach(btn=>btn.addEventListener('click',async()=>{
    const pid=btn.dataset.ocpReject;
    const reason=prompt(`驳回提案 ${pid}，请输入驳回原因：`,'暂不纳入通用本体');
    if(!reason)return;
    try{
      const r=await requestReject(pid,'领域专家',reason);
      memoryState=r.status;renderMemoryPanel();
      toast(`已驳回提案 ${pid} 并记录审计日志`);
    }catch(err){toast('驳回失败：'+err.message);}
  }));
}

async function handleStepFile(file){
  if(!file)return;
  setBusy(true,`正在解析 3D STEP 数模 (${file.name})…`);
  try{
    const ab=await file.arrayBuffer();
    activeStepData=parseStepModel(ab,file.name);
    renderStep3dPanel();
    activateReportTab('step3d',true);
    const c=currentThreeSource?.counts||{};
    toast(`3D STEP 解析完成 (${activeStepData.elapsedMs}ms)：包络 ${activeStepData.bbox.sorted.join('×')}mm · ${activeStepData.topology.advancedFaces} 面 · 三源核查 FAIL ${c.FAIL||0} / WARN ${c.WARNING||0}`);
  }catch(err){
    toast('3D STEP 解析失败：'+(err.message||err));
  }finally{
    setBusy(false);
  }
}

async function handleDfmFile(file){
  if(!file)return;
  setBusy(true,`正在解析模具 DFM 报告 (${file.name})…`);
  try{
    const ab=await file.arrayBuffer();
    activeDfmData=await parseDfmPresentation(ab,file.name);
    renderStep3dPanel();
    activateReportTab('step3d',true);
    const c=currentThreeSource?.counts||{};
    toast(`DFM 报告解析完成 (${activeDfmData.moldNo||file.name})：提取 ${activeDfmData.changeProposals.length} 项修改建议 / ${activeDfmData.openConfirmCount} 处待确认 · 三源核查 FAIL ${c.FAIL||0} / WARN ${c.WARNING||0}`);
  }catch(err){
    toast('DFM 报告解析失败：'+(err.message||err));
  }finally{
    setBusy(false);
  }
}

// --- Extraction List & Manual Editor ---
function renderMiniViz(){
  const mv=$('miniViz'),items=data.items;if(!mv)return;
  if(!items.length){mv.hidden=true;return;}
  mv.hidden=false;
  const byCat=cats.map(c=>items.filter(i=>i.category===c).length);
  const segs=byCat.map((n,i)=>n?'<i style="flex:'+n+';background:'+catColors[i]+'" title="'+cats[i]+' '+n+' 项"></i>':'').join('');
  const chips=byCat.map((n,i)=>n?'<button class="mchip" data-jumpcat="'+cats[i]+'"><span class="dot" style="background:'+catColors[i]+'"></span>'+cats[i]+' <b>'+n+'</b></button>':'').join('');
  mv.innerHTML='<div class="segbar">'+segs+'</div><div class="minichips">'+chips+'</div>';
}
function renderRowHtml(row,items){
  const idx=String(items.indexOf(row)+1).padStart(2,'0');
  const mapBadge=row.mappedBy==='llm'
    ?'<span class="map-badge map-llm" title="'+esc(row.mapReason||'纯文本大模型跨厂标语义归类')+'">AI语义</span>'
    :(row.mappedBy==='alias'
      ?'<span class="map-badge map-alias" title="命中本地沉淀的厂商别名记忆">厂标缓存</span>'
      :(row.mappedBy==='dict'?'<span class="map-badge map-dict" title="命中跨国标/企标同义词词典">跨标词典</span>':''));
  const rawHtml=(row.rawLabel&&row.rawLabel!==row.label&&row.rawLabel!=='图纸文字')
    ?'<span class="raw-arrow">'+esc(row.rawLabel)+' →</span>'
    :'';
  const tagHtml=row.customTag?'<span class="tag-chip">'+esc(row.customTag)+'</span>':'';
  return '<button class="row '+(selected===row.id?'selected':'')+'" data-id="'+esc(row.id)+'"><span class="idx">'+idx+'</span><span class="rowmain"><small class="rowmeta">'+rawHtml+'<span>'+esc(row.label)+'</span>'+mapBadge+tagHtml+'</small><b>'+esc(row.value||'尚未填写')+'</b></span><span class="target">'+icon(row.review?'target':'check')+'</span></button>';
}
function renderList(){
  const q=$('search').value.trim().toLowerCase(),items=data.items;
  const done=items.filter(f=>!f.review).length;$('count').textContent=items.length;$('pending').textContent=items.length-done;$('done').textContent=done;
  document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('active',b.dataset.filter===filter);b.setAttribute('aria-pressed',String(b.dataset.filter===filter));});
  const result=items.filter(f=>(filter==='all'||(filter==='pending'&&f.review)||(filter==='done'&&!f.review))&&(!q||[f.category,f.label,f.rawLabel||'',f.customTag||'',f.value].some(s=>s.toLowerCase().includes(q))));
  const html=[];for(const [i,category] of cats.entries()){
    const rows=result.filter(r=>r.category===category);if(!rows.length)continue;
    const open=q.length>0||opened.has(category),limit=limits[category]||12;
    html.push('<section class="group '+(open?'open':'')+'"><button class="grouphead" data-group="'+category+'" aria-expanded="'+open+'">'+icon(catIcons[i])+category+'<span class="groupcount">'+rows.length+'</span><span class="caret">'+icon('chevron')+'</span></button>');
    if(open){
      const visible=rows.slice(0,limit);
      const hasTags=visible.some(r=>r.customTag);
      if(hasTags){
        const buckets=new Map();
        for(const row of visible){
          const k=row.customTag||'';
          if(!buckets.has(k))buckets.set(k,[]);
          buckets.get(k).push(row);
        }
        for(const [tag,subRows] of buckets.entries()){
          if(tag)html.push('<div class="subtag-head">'+esc(tag)+'<span>'+subRows.length+' 项</span></div>');
          for(const row of subRows)html.push(renderRowHtml(row,items));
        }
      }else{
        for(const row of visible)html.push(renderRowHtml(row,items));
      }
      if(rows.length>limit)html.push('<button class="morebtn" data-more="'+category+'">显示更多（剩余 '+(rows.length-limit)+' 项）</button>');
    }
    html.push('</section>');
  }
  $('list').innerHTML=html.join('')||'<div class="blank">'+(items.length?'没有符合条件的提取项':'上传 PDF 后将自动提取全部标注信息。')+'</div>';
  $('export').disabled=busy||!items.length;
  renderMiniViz();
  recomputeReviewAndEDM();
}

function cancelBox(){boxing=false;drag=null;$('viewport').classList.remove('drawing','dragging');$('drawhint').hidden=true;paintMarks();}
function closeEditor(){selected=null;cancelBox();$('editor').hidden=true;renderList();paintMarks();}
async function selectItem(id,move=true){
  if(busy)return;const item=data.items.find(i=>i.id===id);if(!item)return;
  if(rightMode!=='extract')switchRightMode('extract');
  cancelBox();selected=id;
  if(page!==item.page)await showPage(item.page);if(selected!==id)return;
  if(move&&item.box){const p=data.pages[page-1],b=item.box,v=$('viewport');marks=true;$('marks').setAttribute('aria-checked','true');
    z=Math.max(1.5,Math.min(8,(v.clientWidth*.53)/(b[2]*base*p.width),(v.clientHeight*.40)/(b[3]*base*p.height)));
    dx=(.5-b[0]-b[2]/2)*base*p.width*z;dy=(.5-b[1]-b[3]/2)*base*p.height*z;layout();
  }
  opened.add(item.category);renderList();renderEditor(item);paintMarks();
}
async function resolveActivePdfHandle(){
  if(pdf)return {handle:pdf,temp:false};
  const presetEntry=Object.entries(SAMPLES).find(([,v])=>v.key===key);
  if(presetEntry){
    const res=await fetch(presetEntry[1].pdf);
    if(res.ok)return {handle:await openPDF(new Uint8Array(await res.arrayBuffer())),temp:true};
  }
  return {handle:null,temp:false};
}

async function runRoiRecognitionOnItem(item,useVlm=false){
  if(!item?.box){toast('请先在图纸上框选需要识别的局部区域');return;}
  if(useVlm&&!isLLMConfigured(llmConfig)){openApiModal();toast('请先配置支持视觉的大模型 API Key');return;}
  setBusy(true,useVlm?'正在调用多模态大模型 (VLM) 识别框选区域…':'正在执行局部 3× 超采样锐化 OCR…');
  let pdfRef={handle:null,temp:false};
  try{
    pdfRef=await resolveActivePdfHandle();
    const pdfPage=pdfRef.handle?await pdfRef.handle.getPage(item.page||page):null;
    const cropRes=await recognizeRegionCrop({
      pdfPage,
      imgEl:pdfPage?null:(img||$('paper')),
      normRect:item.box,
      enhance:true
    });
    let finalCat=cropRes.category,finalLbl=cropRes.label,finalVal=cropRes.value;
    if(useVlm&&cropRes.previewDataUrl){
      const vRes=await recognizeRegionWithVLM({config:llmConfig,cropDataUrl:cropRes.previewDataUrl});
      if(vRes.value){finalCat=cats.includes(vRes.category)?vRes.category:finalCat;finalLbl=vRes.label||finalLbl;finalVal=vRes.value;}
    }
    if(finalVal){
      item.category=finalCat;item.label=finalLbl;item.value=finalVal;
      item.source=useVlm?'VLM':'增强OCR';
      item.review=true;item.edited=true;item.modified=true;
      opened.add(item.category);
      persist();
      toast(`${useVlm?'VLM 局部识图':'局部 3× 增强 OCR'}成功：${finalLbl} = ${finalVal}（请核对确认）`);
    }else{
      toast('该框选区域未检出清晰字符，可尝试调整框选范围或切换 VLM 识图');
    }
  }catch(err){
    toast('局部识别失败：'+(err.message||err));
  }finally{
    if(pdfRef.temp&&pdfRef.handle)await pdfRef.handle.destroy().catch(()=>{});
    setBusy(false);
    renderList();
    if(selected===item.id)renderEditor(item);
    paintMarks();
  }
}

function renderEditor(item){
  const e=$('editor');e.hidden=false;
  const roiBtns=item.box
    ?'<button type="button" id="edRoiOcr" title="对该框选区域执行 3× 超采样锐化去噪 OCR">🔍 3×增强OCR</button><button type="button" id="edRoiVlm" title="调用多模态大模型识别该局部框">👁️ VLM识图</button>'
    :'';
  e.innerHTML='<div class="edtop"><b>校核提取项</b><small>'+esc(item.review?'待复核':'已确认')+' · 第 '+item.page+' 页</small><button id="edclose" title="关闭校核" aria-label="关闭校核">'+icon('close')+'</button></div><div class="edfields"><label>字段名称<input id="edlabel" value="'+esc(item.label)+'"></label><label>分类<select id="edcat">'+cats.map(c=>'<option '+(c===item.category?'selected':'')+'>'+c+'</option>').join('')+'</select></label><label class="wide">提取内容<textarea id="edvalue" rows="2">'+esc(item.value)+'</textarea></label></div><div class="edactions"><button id="boxpick">'+(item.box?'重框位置':'框选位置')+'</button>'+roiBtns+'<button id="discard">删除</button><button id="edconfirm" class="confirm">'+icon('check')+'确认</button></div>';
  $('edclose').onclick=closeEditor;
  function change(){item.originalCategory??=item.category;item.rawLabel??=item.label;item.originalBox??=item.box;item.label=$('edlabel').value;item.category=$('edcat').value;item.value=$('edvalue').value;item.review=true;item.edited=true;item.modified=true;opened.add(item.category);e.querySelector('small').textContent='待复核 · 第 '+item.page+' 页';renderList();paintMarks();persist();}
  $('edlabel').oninput=$('edvalue').oninput=$('edcat').onchange=change;
  $('boxpick').onclick=()=>{boxing=true;$('viewport').classList.add('drawing');$('drawhint').hidden=false;paintMarks();};
  if($('edRoiOcr'))$('edRoiOcr').onclick=()=>runRoiRecognitionOnItem(item,false);
  if($('edRoiVlm'))$('edRoiVlm').onclick=()=>runRoiRecognitionOnItem(item,true);
  $('discard').onclick=()=>{if(!confirm('删除这条提取项？'))return;removed.add(item.id);data.items=data.items.filter(i=>i.id!==item.id);closeEditor();persist();};
  $('edconfirm').onclick=()=>{
    if(!item.label.trim()||!item.value.trim()||!item.box){toast('请填写字段名称、提取内容，并框选原图位置。');return;}
    let learned=false;
    if(item.rawLabel&&item.rawLabel!=='图纸文字'&&item.rawLabel!=='手工补录'&&(item.rawLabel!==item.label||item.originalCategory!==item.category)){
      saveLearnedAliasRule({company:currentMatchHealth?.companyName||'*',rawKey:item.rawLabel,category:item.category,label:item.label,customTag:item.customTag||null});
      learned=true;
    }
    item.review=false;item.edited=true;closeEditor();persist();
    toast(learned?'已确认保存，并沉淀该字段映射至本地厂标别名库':'已确认并保存');
  };
}

$('overlay').onclick=e=>{
  const rb=e.target.closest('[data-revid]');if(rb){focusReviewIssue(rb.dataset.revid,true);return;}
  const b=e.target.closest('[data-id]');if(b)selectItem(b.dataset.id);
};
$('list').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.id)selectItem(b.dataset.id);
  else if(b.dataset.group){const c=b.dataset.group;if(opened.has(c))opened.delete(c);else opened.add(c);renderList();}
  else if(b.dataset.more){limits[b.dataset.more]=(limits[b.dataset.more]||6)+30;renderList();}};
$('miniViz').onclick=e=>{const b=e.target.closest('[data-jumpcat]');if(!b)return;const c=b.dataset.jumpcat;opened.add(c);renderList();const g=document.querySelector('[data-group="'+c+'"]');g?.scrollIntoView({behavior:'smooth',block:'nearest'});};
$('samplePicker').onchange=async e=>{
  const name=e.target.value;if(!name||busy)return;
  setBusy(true,'正在加载示例图纸…');
  try{const sKey=await loadPreset(name);const saved=await dbRead(sKey).catch(()=>null);await startDoc(null,sKey,saved,true);switchRightMode('review');}
  catch(err){toast('示例载入失败：'+err.message);}
  finally{setBusy(false);renderList();}
};
$('search').oninput=renderList;
document.querySelector('#extractPane .tabs').onclick=e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter=b.dataset.filter;renderList();};
$('more').onclick=()=>zoomTo(z*1.5);$('less').onclick=()=>zoomTo(z/1.5);$('fit').onclick=fit;
$('expand').onclick=()=>{const expanded=document.querySelector('.viewer').classList.toggle('enlarged');$('expand').title=expanded?'退出放大预览':'放大预览';$('expand').setAttribute('aria-label',$('expand').title);};
$('marks').onclick=()=>{marks=!marks;$('marks').setAttribute('aria-checked',marks);paintMarks();};
$('covToggle').onclick=()=>{showCoverage=!showCoverage;$('covToggle').setAttribute('aria-checked',showCoverage);paintCoverageOverlay();};
if($('enhanceViewToggle'))$('enhanceViewToggle').onclick=()=>{
  enhancedPaperView=!enhancedPaperView;
  $('enhanceViewToggle').setAttribute('aria-checked',String(enhancedPaperView));
  $('paper').classList.toggle('enhanced-view',enhancedPaperView);
  toast(enhancedPaperView?'已开启画布高对比锐化清晰度增强显示':'已恢复原图默认显示');
};
$('prev').onclick=()=>{closeEditor();showPage(page-1).catch(e=>toast(e.message));};$('next').onclick=()=>{closeEditor();showPage(page+1).catch(e=>toast(e.message));};
$('cancelBox').onclick=()=>{autoRoiOcrPending=false;cancelBox();};

const viewport=$('viewport');new ResizeObserver(layout).observe(viewport);
viewport.onwheel=e=>{e.preventDefault();const r=viewport.getBoundingClientRect();zoomTo(z*Math.exp(-e.deltaY*.0015),[e.clientX-r.left,e.clientY-r.top]);};
function relativePoint(e){const r=$('sheet').getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];}
viewport.onpointerdown=e=>{
  if(!data.pages.length||e.button!==0||(!boxing&&e.target.closest('button')))return;
  if(boxing&&!$('sheet').contains(e.target))return;
  drag={x:e.clientX,y:e.clientY,dx,dy,start:relativePoint(e),pointer:e.pointerId};viewport.setPointerCapture(e.pointerId);
  if(!boxing)viewport.classList.add('dragging');
};
viewport.onpointermove=e=>{if(!drag||drag.pointer!==e.pointerId)return;
  if(boxing){const [x,y]=relativePoint(e),[a,b]=drag.start;drag.box=[Math.min(a,x),Math.min(b,y),Math.abs(x-a),Math.abs(y-b)];
  $('overlay').innerHTML='<div class="box preview" style="'+boxStyle(drag.box)+'"></div>';}
  else{dx=drag.dx+e.clientX-drag.x;dy=drag.dy+e.clientY-drag.y;layout();}
};
viewport.onpointerup=e=>{if(!drag||drag.pointer!==e.pointerId)return;
  if(boxing&&drag.box&&drag.box[2]*$('sheet').offsetWidth>3&&drag.box[3]*$('sheet').offsetHeight>3){
    const item=data.items.find(i=>i.id===selected);
    const shouldAutoOcr=autoRoiOcrPending;
    autoRoiOcrPending=false;
    if(item){
      item.originalBox??=item.box;item.box=drag.box;item.page=page;item.review=true;item.edited=true;item.modified=true;
      cancelBox();renderEditor(item);renderList();persist();
      if(shouldAutoOcr||!item.value.trim())runRoiRecognitionOnItem(item,false);
      else toast('定位框已更新（可点击「🔍 3×增强OCR」或「👁️ VLM识图」重读）');
    }
  }
  drag=null;viewport.classList.remove('dragging');
};
viewport.onpointercancel=()=>{drag=null;viewport.classList.remove('dragging');paintMarks();};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(!$('apiConfigModal')?.hidden){$('apiConfigModal').hidden=true;return;}
    if(!$('rescueModal')?.hidden){$('rescueModal').hidden=true;return;}
    if($('aiDock')?.classList.contains('open')){toggleAiDock(false);return;}
    if(boxing){autoRoiOcrPending=false;cancelBox();}
    else if(document.querySelector('.viewer.enlarged'))$('expand').click();
    else if(selected)closeEditor();
  }
});

async function startRoiBoxRescue(){
  if(!key||busy)return;
  $('rescueModal').hidden=true;
  if(!enhancedPaperView&&$('enhanceViewToggle'))$('enhanceViewToggle').click();
  switchRightMode('extract');
  const item={id:'manual-'+crypto.randomUUID(),category:'尺寸与公差',label:'局部精识补录',value:'',page,box:null,review:true,edited:true,source:'增强OCR'};
  data.items.push(item);filter='all';$('search').value='';
  autoRoiOcrPending=true;
  await selectItem(item.id,false);
  $('boxpick').click();
  $('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});
  toast('请在左侧原图模糊处拖动框选，松开鼠标将自动执行 3× 超采样锐化识别');
  persist();
}

$('add').onclick=async()=>{if(!key||busy)return;switchRightMode('extract');const item={id:'manual-'+crypto.randomUUID(),category:'其他标注',label:'手工补录',value:'',page,box:null,review:true,edited:true,source:'手工'};
  data.items.push(item);filter='all';$('search').value='';await selectItem(item.id,false);$('boxpick').click();persist();};

// Unified Extraction + Automated Engineering Review Pipeline (supports CV Enhancement Fallback Options)
async function runExtractAndAudit(scrollToReport=false,extractOpts={}){
  if(!key||busy)return;
  closeEditor();
  setBusy(true,extractOpts.forceEnhancedOCR?'正在执行 3.2× 超采样锐化去底灰 + 全图切片重解析…':'正在解析图纸矢量与公差…');
  try{
    const pdfRef=await resolveActivePdfHandle();
    const activePdf=pdfRef.handle;
    const result=(activePdf||img)?await extract({pdf:activePdf,img,pages:data.pages.length,progress,options:extractOpts}):{items:structuredClone(sample.items),warning:'',preflight:null};
    preflight=result.preflight||null;
    if(pdfRef.temp&&activePdf)await activePdf.destroy().catch(()=>{});
    const previous=new Map(data.items.map(i=>[i.id,i]));
    const fresh=extractOpts.forceEnhancedOCR
      ?result.items.filter(i=>!removed.has(i.id))
      :result.items.filter(i=>!removed.has(i.id)).map(i=>previous.get(i.id)?.edited?previous.get(i.id):i);
    const ids=new Set(fresh.map(i=>i.id));fresh.push(...data.items.filter(i=>i.edited&&!ids.has(i.id)));
    const aliasRes=applyLearnedAliases(fresh);
    semBarDismissed=false;
    data.items=fresh;filter='all';$('search').value='';opened=new Set([cats[0],cats[1],cats[3]]);limits={};fit();await persist();
    switchRightMode('review');
    renderList();
    const rc=currentReview?.counts||{};
    const aliasNote=aliasRes.applied?`（已自动命中 ${aliasRes.applied} 条厂标别名）`:'';
    toast(result.warning||(fresh.length?`${extractOpts.forceEnhancedOCR?'CV 增强重解析完成':'解析审核完成'}：提取 ${fresh.length} 项${aliasNote}，检出 ${rc.FAIL||0} 项必改问题 / ${rc.WARNING||0} 项风险 / ${rc.UNKNOWN||0} 项待确认`:'未找到可读文字，可启用 VLM 多模态兜底或框选局部精识。'));
    // Stay in place on the current workspace view without auto-scrolling down to the report section
  }
  catch(e){toast('解析审核未完成：'+(e.message||e));}
  finally{setBusy(false);renderList();}
}

// Layer 2: Pure-Text LLM Cross-Company Semantic Normalizer (100% preserves PDF vector box coordinates)
async function runSemanticNormalizeFlow(){
  if(!key||busy||!data.items.length)return;
  if(!isLLMConfigured(llmConfig)){
    openApiModal();
    toast('请先配置任意纯文本大模型 API（如 DeepSeek / Qwen-Plus / GPT-4o-mini）即可执行跨厂标语义归类');
    return;
  }
  closeEditor();
  setBusy(true,`正在调用大模型 (${llmConfig.model}) 执行跨厂标语义归类与参数结构化…`);
  try{
    const res=await runSemanticNormalizationWithLLM({
      config:llmConfig,
      items:data.items,
      docMeta:{name:data.name,matchScorePct:currentMatchHealth?.matchScorePct}
    });
    data.items=res.items;
    semBarDismissed=true;
    opened=new Set([cats[0],cats[2],cats[3]]);
    await persist();
    renderList();
    paintMarks();
    const scoreNow=currentMatchHealth?.matchScorePct??'—';
    toast(`AI 语义归类完成：规范 ${res.updatedCount} 项、清理 ${res.droppedCount} 项噪声、沉淀 ${res.aliasesSaved} 条厂标别名（匹配度提升至 ${scoreNow}%）`);
  }catch(err){
    toast('AI 语义归类未完成：'+(err.message||err));
  }finally{
    setBusy(false);
    renderList();
  }
}

// Tier-2 Multimodal VLM Full-Drawing Structured Fallback Extraction
async function runVlmFallbackFlow(){
  if(!key||busy)return;
  if(!isLLMConfigured(llmConfig)){
    $('rescueModal').hidden=true;
    openApiModal();
    toast('请先配置支持视觉的多模态大模型 API（如 qwen-vl-max / gpt-4o / gemini-2.5-pro）');
    return;
  }
  $('rescueModal').hidden=true;
  closeEditor();
  setBusy(true,`正在使用多模态大模型 (${llmConfig.model}) 分区切片精析图纸…`);
  let pdfRef={handle:null,temp:false};
  try{
    pdfRef=await resolveActivePdfHandle();
    const vlmItems=await runVlmFallbackExtraction({
      config:llmConfig,
      pdf:pdfRef.handle,
      img:pdfRef.handle?null:(img||$('paper')),
      pageCount:data.pages.length||1,
      progress
    });
    if(!vlmItems.length)throw new Error('模型未返回有效标注条目');
    // Keep existing confirmed/manual items and merge VLM items
    const keptManual=data.items.filter(i=>i.edited||!i.review);
    data.items=[...keptManual,...vlmItems];
    if(preflight)preflight.primaryMode=`多模态VLM兜底精析 (${llmConfig.model})`;
    await persist();
    switchRightMode('review');
    renderList();
    toast(`VLM 多模态兜底精析完成：共提取 ${vlmItems.length} 项工程标注并已同步更新审核报告与本体图谱（建议逐项人工确认）`);
  }catch(err){
    toast('VLM 视觉兜底未完成：'+(err.message||err));
  }finally{
    if(pdfRef.temp&&pdfRef.handle)await pdfRef.handle.destroy().catch(()=>{});
    setBusy(false);
    renderList();
  }
}

$('upload').onclick=()=>$('file').click();
async function upload(file){
  if(!file||busy)return;
  if(/\.(stp|step)$/i.test(file.name)){$('file').value='';await handleStepFile(file);return;}
  if(/\.(pptx|ppt)$/i.test(file.name)){$('file').value='';await handleDfmFile(file);return;}
  if(!/\.(pdf|png|jpg|jpeg|webp|bmp)$/i.test(file.name)){toast('请选择 PDF、PNG/JPG 图纸、3D STEP (.stp/.step) 或 DFM 报告 (.pptx/.ppt)。');return;}
  setBusy(true,'正在读取图纸并准备自动解析审核…');
  let shouldAutoRun=false;
  try{
    const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    const k=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    const saved=await dbRead(k).catch(()=>null);
    await startDoc(file,k,saved);
    if(saved?.items?.length){
      switchRightMode('review');
      toast('已恢复该图纸的历史解析与审核记录');
    }else{
      shouldAutoRun=true;
    }
  }
  catch(e){toast('无法打开图纸：'+e.message);}
  finally{setBusy(false);$('file').value='';renderList();}
  if(shouldAutoRun)await runExtractAndAudit(true);
}
$('file').onchange=e=>upload(e.target.files[0]);
for(const event of ['dragover','drop'])document.addEventListener(event,e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();if(event==='drop')upload(e.dataTransfer.files[0]);}});
$('recognize').onclick=()=>runExtractAndAudit(true);

// --- Interactive Knowledge Graph, LLM Engineering Chat, MCP Tool Discovery & Rescue Modal Wiring ---
let mcpDiscoveryState=null;

async function refreshMcpStatusUI(force=false){
  const pill=$('mcpStatusPill');
  const pop=$('mcpToolsPopover');
  mcpDiscoveryState=await discoverMcpTools(force);
  const tools=mcpDiscoveryState?.tools||[];
  const corpus=mcpDiscoveryState?.corpus||{};
  const isSrv=mcpDiscoveryState?.mode==='mcp_server';
  if(pill){
    pill.classList.toggle('live',isSrv);
    pill.textContent=isSrv
      ?`🟢 MCP ${tools.length}工具 · ${corpus.total_indexed||0}条库`
      :`🟡 本地兜底 ${tools.length}工具`;
  }
  if(pop){
    const bd=corpus.breakdown||{};
    const bdStr=Object.entries(bd).map(([k,v])=>`${k}:${v}`).join(' · ');
    pop.innerHTML=`<div class="mcp-pop-head">
      <b>${isSrv?'🔌 本地 MCP Server 已连接':'🟡 浏览器离线工具兜底模式'}</b>
      <small>${esc(mcpDiscoveryState?.serverInfo?.name||'')} v${esc(mcpDiscoveryState?.serverInfo?.version||'2.2')} · 索引 ${corpus.total_indexed||0} 条${corpus.poc_kb_mounted?'（含 PoC 全文规则库）':''}</small>
      ${bdStr?`<div class="mcp-pop-bd">${esc(bdStr)}</div>`:''}
    </div>
    <div class="mcp-pop-list">${tools.map(t=>`<div class="mcp-pop-item"><code>${esc(t.name)}</code><span>${esc((t.description||'').slice(0,78))}…</span></div>`).join('')}</div>`;
  }
}

function renderToolTracesHtml(traces=[]){
  if(!traces?.length)return '';
  return `<div class="mcp-trace-list">${traces.map(t=>{
    const stCls=t.status==='running'?'run':(t.status==='error'?'err':'ok');
    const trLabel=t.transport==='mcp_server'?'MCP':'本地';
    return `<details class="mcp-trace-card ${stCls}">
      <summary>
        <span class="mcp-trace-dot ${stCls}"></span>
        <code class="mcp-tname">${esc(t.tool)}</code>
        <span class="mcp-tsum">${esc(t.summary||'')}</span>
        <span class="mcp-tmeta">${trLabel}${t.elapsed_ms?` · ${t.elapsed_ms}ms`:''}</span>
      </summary>
      <div class="mcp-tbody">
        <div><b>入参：</b><code>${esc(JSON.stringify(t.args||{}))}</code></div>
        ${t.resultPreview?`<pre>${esc(t.resultPreview)}</pre>`:''}
      </div>
    </details>`;
  }).join('')}</div>`;
}

function syncApiStatusUI(){
  const ok=isLLMConfigured(llmConfig);
  const dot=$('apiStatusDot');
  if(dot)dot.classList.toggle('ready',ok);
  const dockDot=$('aiDockDot');
  if(dockDot)dockDot.classList.toggle('ready',ok);
  if($('chatAttachVision'))$('chatAttachVision').checked=Boolean(llmConfig.attachImage);
}

function getChatHistory(){
  const k=key||'global';
  if(!chatHistories.has(k))chatHistories.set(k,[]);
  return chatHistories.get(k);
}

function renderChatMessages(){
  const box=$('chatMessages');if(!box)return;
  const hist=getChatHistory();
  if(!hist.length){
    const configured=isLLMConfigured(llmConfig);
    const m=currentEDM?.L2_Specifications?.metadata||{};
    const mcpCnt=mcpDiscoveryState?.tools?.length||7;
    const idxCnt=mcpDiscoveryState?.corpus?.total_indexed||0;
    box.innerHTML=`<div class="chat-msg assistant">
      <div class="chat-role">🤖 图析 AI 审图专家 ${configured?`· <code>${esc(llmConfig.model)}</code>`:'· 待配置 API'}</div>
      <div class="chat-bubble">
        <p>您好！我已自动挂载当前图纸 <b>${esc(data.name||'未加载')}</b> 的完整工程上下文（零件：<b>${esc(m.partName||'—')}</b>，提取明细 <b>${data.items.length}</b> 项），并已接入 <b>MCP 工具集（${mcpCnt} 个工具${idxCnt?` · ${idxCnt} 条全量知识库索引`:''}）</b>。</p>
        <p>${configured?'除当前图纸外，您还可以直接追问<b>全库任意零件/DRB/国标全文条款、ISO 286 极限配合验算、1D 尺寸链叠加或历史失效案例</b>——我将按需自主调用 MCP 工具并展示可追溯的调用轨迹！':'请先点击右上角或此面板的 <b>「⚙️ API」</b> 填入您的大模型 API Key（支持 DeepSeek、阿里云百炼千问 VL、硅基流动、OpenAI、GLM、Gemini、Claude 等）。'}</p>
      </div>
    </div>`;
    return;
  }
  box.innerHTML=hist.map(msg=>{
    if(msg.role==='user'){
      return `<div class="chat-msg user"><div class="chat-role">工程师${msg.withVision?' · 👁️ 含原图画面':''}${msg.withMcp?' · 🔌 MCP':''}</div><div class="chat-bubble"><p>${esc(msg.content)}</p></div></div>`;
    }
    const tracesHtml=renderToolTracesHtml(msg.traces);
    return `<div class="chat-msg assistant"><div class="chat-role">🤖 AI 审图专家 · <code>${esc(msg.model||llmConfig.model)}</code></div>${tracesHtml}<div class="chat-bubble">${renderChatMarkdown(msg.content||'思考中…')}</div></div>`;
  }).join('');
  box.scrollTop=box.scrollHeight;
}

async function askAssistantQuestion(questionText,forceVision=false){
  const q=String(questionText||'').trim();
  if(!q)return;
  switchRightMode('chat');
  if(!isLLMConfigured(llmConfig)){
    openApiModal();
    $('chatInput').value=q;
    toast('请先填入大模型 API Key，保存后即可立即对话');
    return;
  }
  if(chatAbortCtrl){toast('正在生成回答中，可点击停止后再提问');return;}

  const useVision=Boolean(forceVision||$('chatAttachVision')?.checked);
  const useMcp=$('chatEnableMcp')?$('chatEnableMcp').checked:true;
  if(useMcp&&!mcpDiscoveryState)await refreshMcpStatusUI();

  const hist=getChatHistory();
  hist.push({role:'user',content:q,withVision:useVision,withMcp:useMcp});
  const aiMsg={role:'assistant',content:useMcp?'正在分析问题并按需路由 MCP 工具与全量知识库…':'正在结合图纸解析档案与 V2 本体图谱分析…',model:llmConfig.model,traces:[]};
  hist.push(aiMsg);
  renderChatMessages();

  chatAbortCtrl=new AbortController();
  $('chatSendBtn').hidden=true;$('chatStopBtn').hidden=false;

  let pdfRef={handle:null,temp:false};
  try{
    let imgs=[];
    if(useVision){
      pdfRef=await resolveActivePdfHandle();
      imgs=await captureDrawingImagesForVLM({
        pdf:pdfRef.handle,
        img:pdfRef.handle?null:(img||$('paper')),
        pageNo:page,
        multiSlice:false,
        enhance:enhancedPaperView||Boolean(currentEDM?.L1_Observation?.qualityDiagnostics?.isBlurry)
      });
    }
    const sysPrompt=buildDrawingSystemPrompt({
      data,
      edm:currentEDM,
      review:currentReview,
      completeness:currentCompleteness,
      mateDoc,
      stepData:activeStepData,
      dfmData:activeDfmData,
      threeSourceReport:currentThreeSource,
      recalledPrecedents:currentRecalledPrecedents,
      mcpToolsEnabled:useMcp,
      mcpToolNames:(mcpDiscoveryState?.tools||[]).map(t=>t.name)
    });
    const reqMessages=hist.slice(0,-1).slice(-10).map(m=>({role:m.role,content:m.content}));
    aiMsg.content='';
    const res=await runAgenticLLMChat({
      config:llmConfig,
      systemPrompt:sysPrompt,
      messages:reqMessages,
      images:imgs,
      enableMcp:useMcp,
      signal:chatAbortCtrl.signal,
      onToolTrace:(traces)=>{
        aiMsg.traces=traces;
        if(!aiMsg.content)aiMsg.content=`已触发 ${traces.length} 次 MCP 工具调用，正在融合检索与计算结果生成回答…`;
        renderChatMessages();
      },
      onToken:(_delta,full)=>{
        aiMsg.content=full;
        const bubbles=$('chatMessages')?.querySelectorAll('.chat-msg.assistant .chat-bubble');
        const last=bubbles?.[bubbles.length-1];
        if(last){
          last.innerHTML=renderChatMarkdown(full);
          $('chatMessages').scrollTop=$('chatMessages').scrollHeight;
        }
      }
    });
    aiMsg.traces=res.traces||aiMsg.traces||[];
    aiMsg.content=res.text||aiMsg.content||'（模型返回内容为空）';
  }catch(err){
    if(err.name==='AbortError')aiMsg.content=(aiMsg.content||'')+'\n\n*（已手动停止生成）*';
    else aiMsg.content=`⚠️ **调用大模型接口失败**：${err.message||err}\n\n请点击「⚙️ API」检查 Base URL、API Key 与模型名称是否匹配（如使用“附带原图视觉”，请确保选用支持图像的模型如 \`qwen-vl-max\` / \`gpt-4o\` / \`gemini-2.5-pro\`）。`;
  }finally{
    if(pdfRef.temp&&pdfRef.handle)await pdfRef.handle.destroy().catch(()=>{});
    chatAbortCtrl=null;
    $('chatSendBtn').hidden=false;$('chatStopBtn').hidden=true;
    renderChatMessages();
  }
}

function openApiModal(){
  llmConfig=loadLLMConfig();
  const sel=$('llmPresetSelect');
  if(sel&&!sel.options.length){
    sel.innerHTML=LLM_PROVIDER_PRESETS.map(p=>`<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('');
  }
  if(sel)sel.value=llmConfig.presetId||'openai';
  const preset=LLM_PROVIDER_PRESETS.find(p=>p.id===sel?.value)||LLM_PROVIDER_PRESETS[0];
  if($('llmPresetHint'))$('llmPresetHint').textContent=preset?.hint||'';
  $('llmProtocolSelect').value=llmConfig.protocol||'openai';
  $('llmBaseUrlInput').value=llmConfig.baseUrl||'';
  $('llmApiKeyInput').value=llmConfig.apiKey||'';
  $('llmModelInput').value=llmConfig.model||'';
  $('apiTestStatus').hidden=true;
  $('apiConfigModal').hidden=false;
}

function openRescueModal(){
  const obs=currentEDM?.L1_Observation||{};
  const qd=obs.qualityDiagnostics||preflight?.qualityDiagnostics;
  const p0=preflight?.pages?.[0];
  const diagBox=$('rescueDiagBox');
  if(diagBox){
    const issuesHtml=qd?.issues?.length
      ?`<div style="color:#9a3412;margin-top:4px"><b>检出风险信号：</b>${esc(qd.issues.join('；'))}</div>`
      :`<div style="color:#1e5c2c;margin-top:4px"><b>图层健康状态：</b>当前图纸具备清晰矢量结构（仍可随时按需测试下方四级备用方案）。</div>`;
    diagBox.innerHTML=`<div><b>当前图纸实时体检（${esc(data.name||'未加载')}）：</b>解析模式 <code>${esc(obs.primaryMode||'待解析')}</code> ｜ 清晰度评分 <b>${qd?.sharpnessScore??92}/100</b> ｜ 原生文字流 <b>${p0?.textTokens??obs.pdfItems??'—'}</b> ｜ 矢量图元 <b>${p0?.vectorPrimitives??'—'}</b> ｜ 已提取标注 <b>${data.items.length}</b> 项</div>${issuesHtml}`;
  }
  $('rescueModal').hidden=false;
}

function locateNormalizedBoxOnSheet(normBox,label='图谱关联标注'){
  if(!Array.isArray(normBox)||normBox.length!==4)return;
  const hit=data.items.find(it=>it.box&&Math.hypot(it.box[0]-normBox[0],it.box[1]-normBox[1])<0.02);
  if(hit){
    selectItem(hit.id,true);
    $('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});
    return;
  }
  const p=data.pages[page-1];if(!p)return;
  const v=$('viewport');
  z=Math.max(1.8,Math.min(7.5,(v.clientWidth*.50)/(Math.max(0.02,normBox[2])*base*p.width),(v.clientHeight*.40)/(Math.max(0.02,normBox[3])*base*p.height)));
  dx=(.5-normBox[0]-normBox[2]/2)*base*p.width*z;
  dy=(.5-normBox[1]-normBox[3]/2)*base*p.height*z;
  layout();
  $('viewport')?.scrollIntoView({behavior:'smooth',block:'center'});
  toast(`已在原图放大定位：${label}`);
}

function initIntegratedWorkbenchModules(){
  // 1. Mount Interactive Knowledge Graph Explorer
  const kgMount=$('kgExplorerMount');
  if(kgMount){
    kgExplorer=createKGExplorer(kgMount,{
      onLocateBox:(box,lbl)=>locateNormalizedBoxOnSheet(box,lbl),
      onAskAI:promptText=>{
        askAssistantQuestion(promptText,false);
      }
    });
  }

  // 2. Top Navigation Shortcuts & Collapsible Right-Edge AI Sidebar Drawer
  if($('jumpGraphTopBtn'))$('jumpGraphTopBtn').onclick=()=>activateReportTab('kggraph',true);
  if($('jumpChatTopBtn'))$('jumpChatTopBtn').onclick=()=>{toggleAiDock(true);$('chatInput')?.focus();};
  if($('aiDockHandle'))$('aiDockHandle').onclick=()=>{const opened=toggleAiDock();if(opened)$('chatInput')?.focus();};
  if($('aiDockCollapseBtn'))$('aiDockCollapseBtn').onclick=()=>toggleAiDock(false);
  // Click anywhere outside the AI dialog (regular page areas) to auto-collapse the right-side drawer
  document.addEventListener('pointerdown',e=>{
    const dock=$('aiDock');
    if(!dock||!dock.classList.contains('open'))return;
    if(e.target.closest('#aiDock, #jumpChatTopBtn, [data-ask-rev], [data-act="askai"], #apiModal, #rescueModal, dialog, .modal-backdrop, .modal'))return;
    toggleAiDock(false);
  });
  if($('openApiConfigBtn'))$('openApiConfigBtn').onclick=openApiModal;
  if($('chatConfigBtn'))$('chatConfigBtn').onclick=openApiModal;
  if($('openRescueBtn'))$('openRescueBtn').onclick=openRescueModal;
  if($('openRescueDetailBtn'))$('openRescueDetailBtn').onclick=openRescueModal;

  // 3. Rescue Bar & Rescue Modal Buttons
  const triggerCvEnhance=()=>{
    $('rescueModal').hidden=true;
    runExtractAndAudit(true,{forceEnhancedOCR:true,enhanceImage:true});
  };
  if($('quickCvEnhanceBtn'))$('quickCvEnhanceBtn').onclick=triggerCvEnhance;
  if($('modalCvEnhanceBtn'))$('modalCvEnhanceBtn').onclick=triggerCvEnhance;
  if($('quickVlmExtractBtn'))$('quickVlmExtractBtn').onclick=runVlmFallbackFlow;
  if($('modalVlmExtractBtn'))$('modalVlmExtractBtn').onclick=runVlmFallbackFlow;
  if($('quickRoiBoxBtn'))$('quickRoiBoxBtn').onclick=startRoiBoxRescue;
  if($('modalRoiBoxBtn'))$('modalRoiBoxBtn').onclick=startRoiBoxRescue;
  if($('closeRescueModalBtn'))$('closeRescueModalBtn').onclick=()=>{$('rescueModal').hidden=true;};
  $('rescueModal')?.addEventListener('click',e=>{if(e.target===$('rescueModal'))$('rescueModal').hidden=true;});

  if($('modalImportJsonBtn'))$('modalImportJsonBtn').onclick=()=>$('sidecarJsonInput')?.click();
  if($('sidecarJsonInput'))$('sidecarJsonInput').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const j=JSON.parse(await f.text());
      const imported=Array.isArray(j.items)?j.items:(Array.isArray(j)?j:[]);
      if(!imported.length)throw new Error('JSON 文件中未找到 items 数组');
      data.items=imported.map((it,idx)=>({
        id:it.id||`json-${idx+1}`,
        category:cats.includes(it.category)?it.category:'其他标注',
        label:it.label||'导入项',
        value:String(it.value??''),
        box:Array.isArray(it.box)&&it.box.length===4?it.box:[0.5,0.5,0.08,0.03],
        page:it.page||1,
        review:it.review!==false,
        source:it.source||'侧车JSON'
      }));
      $('rescueModal').hidden=true;
      await persist();
      switchRightMode('review');
      renderList();
      toast(`成功导入 ${data.items.length} 条结构化标注并已完成本体审图计算`);
    }catch(err){
      toast('导入 JSON 失败：'+(err.message||err));
    }finally{
      e.target.value='';
    }
  };

  // 4. API Config Modal Events
  if($('closeApiModalBtn'))$('closeApiModalBtn').onclick=()=>{$('apiConfigModal').hidden=true;};
  $('apiConfigModal')?.addEventListener('click',e=>{if(e.target===$('apiConfigModal'))$('apiConfigModal').hidden=true;});
  $('llmPresetSelect')?.addEventListener('change',e=>{
    const p=LLM_PROVIDER_PRESETS.find(x=>x.id===e.target.value);
    if(!p)return;
    $('llmProtocolSelect').value=p.protocol;
    $('llmBaseUrlInput').value=p.baseUrl;
    $('llmModelInput').value=p.defaultModel;
    $('llmPresetHint').textContent=p.hint;
  });
  $('toggleApiKeyVisBtn')?.addEventListener('click',e=>{
    const inp=$('llmApiKeyInput');
    const isPwd=inp.type==='password';
    inp.type=isPwd?'text':'password';
    e.currentTarget.textContent=isPwd?'隐藏':'显示';
  });
  const collectFormConfig=()=>({
    presetId:$('llmPresetSelect').value,
    protocol:$('llmProtocolSelect').value,
    baseUrl:$('llmBaseUrlInput').value,
    apiKey:$('llmApiKeyInput').value,
    model:$('llmModelInput').value,
    attachImage:$('chatAttachVision')?.checked||false
  });
  $('testApiConnBtn')?.addEventListener('click',async e=>{
    const btn=e.currentTarget,st=$('apiTestStatus');
    const draft=collectFormConfig();
    st.hidden=false;st.classList.remove('err');
    st.textContent='正在向模型发送连通性握手请求…';
    btn.disabled=true;
    try{
      const reply=await callLLMChat({
        config:draft,
        systemPrompt:'请简短回复“连接成功”四个字。',
        messages:[{role:'user',content:'测试连接'}]
      });
      st.textContent=`✅ 连通性测试成功！模型回复：${reply.slice(0,60)}`;
    }catch(err){
      st.classList.add('err');
      st.textContent=`❌ 连接失败：${err.message||err}`;
    }finally{
      btn.disabled=false;
    }
  });
  $('saveApiConfigBtn')?.addEventListener('click',()=>{
    llmConfig=saveLLMConfig(collectFormConfig());
    syncApiStatusUI();
    $('apiConfigModal').hidden=true;
    renderChatMessages();
    toast(`大模型 API 已启用（当前模型：${llmConfig.model}）`);
  });
  $('clearApiConfigBtn')?.addEventListener('click',()=>{
    llmConfig=clearLLMConfig();
    $('llmApiKeyInput').value='';
    syncApiStatusUI();
    renderChatMessages();
    toast('已清除浏览器本地保存的 API Key');
  });

  // 5. Chat Form, Starter Chips & Interactive Citation Locators
  $('chatAttachVision')?.addEventListener('change',e=>{
    llmConfig=saveLLMConfig({...llmConfig,attachImage:e.target.checked});
  });
  $('chatClearBtn')?.addEventListener('click',()=>{
    if(chatAbortCtrl)chatAbortCtrl.abort();
    chatHistories.set(key||'global',[]);
    renderChatMessages();
  });
  $('chatStopBtn')?.addEventListener('click',()=>{chatAbortCtrl?.abort();});
  $('chatForm')?.addEventListener('submit',e=>{
    e.preventDefault();
    const inp=$('chatInput');
    const q=inp.value.trim();
    if(!q)return;
    inp.value='';
    askAssistantQuestion(q,false);
  });
  $('chatInput')?.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
      e.preventDefault();
      $('chatForm')?.requestSubmit();
    }
  });
  $('chatStarters')?.addEventListener('click',e=>{
    const chip=e.target.closest('[data-q]');if(!chip)return;
    const wantVision=chip.dataset.vision==='1';
    if(wantVision&&$('chatAttachVision'))$('chatAttachVision').checked=true;
    askAssistantQuestion(chip.dataset.q,wantVision);
  });
  $('chatMessages')?.addEventListener('click',e=>{
    const ruleBtn=e.target.closest('[data-cite-rule]');
    if(ruleBtn){
      const code=ruleBtn.dataset.citeRule;
      const hitRev=currentReview?.results?.find(r=>r.ruleId===code);
      if(hitRev){
        focusReviewIssue(hitRev.id,true);
        toast(`已定位规则 [${code}]：${hitRev.title}`);
      }else{
        activateReportTab('rules',true);
      }
      return;
    }
    const itemBtn=e.target.closest('[data-cite-idx]');
    if(itemBtn){
      const idx=parseInt(itemBtn.dataset.citeIdx,10)-1;
      const it=data.items[idx];
      if(it){
        selectItem(it.id,true);
      }else{
        toast(`未找到序号 #${itemBtn.dataset.citeIdx} 的提取项`);
      }
    }
  });

  $('aiNormalizeBtn')?.addEventListener('click',()=>runSemanticNormalizeFlow());
  $('quickSemanticNormBtn')?.addEventListener('click',()=>runSemanticNormalizeFlow());
  $('dismissSemBarBtn')?.addEventListener('click',()=>{semBarDismissed=true;renderSemanticMatchBar();});
  syncApiStatusUI();
}

$('exportKgJson').onclick=()=>{
  if(!currentEDM?.L6_Ontology)return;
  const kgOut=exportSubgraphAsJsonLd(currentEDM.L6_Ontology,currentEDM);
  const url=URL.createObjectURL(new Blob([JSON.stringify(kgOut,null,2)],{type:'application/ld+json;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=data.name.replace(/\.[^.]+$/,'')+'-V2.1-IOF-QUDT本体子图.jsonld.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('exportMd').onclick=()=>{
  if(!currentEDM||!currentReview)return;
  const md=exportReviewMarkdown(currentEDM,currentReview,currentCompleteness);
  const url=URL.createObjectURL(new Blob([md],{type:'text/markdown;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=data.name.replace(/\.[^.]+$/,'')+'-审核问题报告.md';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('export').onclick=()=>{
  const autoItems=data.items.filter(i=>i.source!=='手工'),manualCount=data.items.length-autoItems.length,zeroEdit=autoItems.filter(i=>!i.review&&!i.modified).length,modConfirmed=autoItems.filter(i=>!i.review&&i.modified).length,initAuto=autoItems.length+removed.size;
  const ont=currentEDM?.L6_Ontology||null;
  const payload={
    图纸:data.name,页数:data.pages.length,
    校核统计:{初始自动识别数:initAuto,直接确认数:zeroEdit,修改后确认数:modConfirmed,删除误检数:removed.size,手工补录数:manualCount,待复核数:data.items.filter(i=>i.review).length},
    本体图谱增强_V2:ont?{
      本体类:ont.identity.ontologyClass?.id,
      对齐主零件:ont.identity.masterPart?.label||null,
      产品系列:ont.identity.familyEntity?.label||null,
      系列状态:ont.identity.familyStatus,
      受控材料:ont.identity.materialMatch?.entity?.label||null,
      总成BOM槽位:ont.bomPlacements.map(b=>b.occurrence.id),
      一图多料号变体:ont.variants.map(v=>({code:v.code,supplierCode:v.supplierCode,style:v.style,legacyCode:v.legacyCode,resolvedDims:v.resolvedDims.map(({calloutItem,...rest})=>rest)})),
      O形圈预拉伸核算:ont.oRingAnalysis,
      跨图配合接口:ont.matingInterfaces.map(mi=>({local:mi.localFeature.label,partner:mi.partnerOwnerPart+' · '+(mi.partnerEntity?.label||''),status:mi.validationStatus,note:mi.note})),
      历史失效告警:ont.directCases,
      缺证阻断项:ont.blockedMissingEvidence,
      命中专业术语:ont.matchedTerms,
      动态V2本体子图:ont.subgraph
    }:null,
    信息提取完整度:currentCompleteness?{
      单图完整度:currentCompleteness.overallExtractionPct+'%',
      覆盖证据断言:currentCompleteness.coverageAssertions,
      六大工程关系:currentCompleteness.sixRelations,
      候选关系确认:currentCompleteness.relationRecords,
      技术要求8要素拆解:currentCompleteness.structuredNotes,
      视图标识:currentCompleteness.viewsDetected,
      矢量图元与线型遥测:currentCompleteness.vecStats
    }:null,
    工程事实契约_V03:currentEDM?currentEDM.L3_Features.map(f=>({
      objectId:f.objectId,featureType:f.featureType,raw:f.dim.raw,valueType:f.valueType,
      unit:f.dim.unit,unitSource:f.unitSource,scope:f.scope,targetCardinality:f.targetCardinality,
      provenance:f.provenance,verificationStatus:f.verificationStatus,functionalRole:f.functionalRole,
      minLimit:f.dim.minLimit??null,maxLimit:f.dim.maxLimit??null
    })):[],
    智能评审报告:currentReview?{门禁结论:currentReview.overallGate,自动化覆盖率:currentReview.autoCoveragePct+'%',动态适用标准档案:currentReview.standardProfile,状态统计:currentReview.counts,角色确认:roleOverrides,人工判定:manualDecisions,关系确认:relationConfirmations,偏离放行:ruleExceptions,逐条结论:currentReview.results}:null,
    三维数模与三源核查:(activeStepData||activeDfmData)?{step:activeStepData?{fileName:activeStepData.fileName,header:activeStepData.header,primaryProduct:activeStepData.primaryProduct,bbox:activeStepData.bbox,topology:activeStepData.topology,uncertaintyMm:activeStepData.uncertaintyMm,hasPMI:activeStepData.hasPMI,majorCylinders:activeStepData.majorCylinders.slice(0,20)}:null,dfm:activeDfmData,crossCheck:currentThreeSource}:null,
    items:data.items.map(i=>({...i,status:i.review?'待复核':'已确认'}))
  };
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=data.name.replace(/\.[^.]+$/,'')+'-提取与审核结果.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};

// --- Backend Demo Studio & Client Showcase Controller ---
function applyDemoConfigUI(){
  const cfg=demoConfig||DEMO_PRESETS.client_showcase;
  if($('brandTitleText')&&cfg.brand_title)$('brandTitleText').textContent=cfg.brand_title;
  if($('brandSubText')&&cfg.brand_subtitle)$('brandSubText').textContent=cfg.brand_subtitle;
  if($('heroTitleText')&&cfg.hero_title)$('heroTitleText').textContent=cfg.hero_title;
  if($('heroDescText')&&cfg.hero_desc)$('heroDescText').textContent=cfg.hero_desc;

  document.body.classList.toggle('demo-clean-top',Boolean(cfg.clean_topbar));
  document.body.classList.toggle('demo-kiosk-hide',Boolean(cfg.hide_settings_button_in_kiosk));

  const vt=cfg.visible_tabs||DEMO_PRESETS.client_showcase.visible_tabs;
  let activeStillVisible=false;
  let firstVisibleTab='report';
  let foundFirst=false;
  document.querySelectorAll('[data-reptab]').forEach(btn=>{
    const t=btn.dataset.reptab;
    const show=vt[t]!==false;
    btn.hidden=!show;
    if(show&&!foundFirst){firstVisibleTab=t;foundFirst=true;}
    if(show&&btn.classList.contains('active'))activeStillVisible=true;
  });
  if(!activeStillVisible)activateReportTab(firstVisibleTab,false);

  syncPresetState(key);
  if(currentReview){renderReviewPane();renderDetailedReport();}
  renderMemoryPanel();
}

function populateDemoConfigForm(cfg){
  const c=cfg||demoConfig;
  if($('dcBrandTitle'))$('dcBrandTitle').value=c.brand_title||'';
  if($('dcBrandSub'))$('dcBrandSub').value=c.brand_subtitle||'';
  if($('dcHeroTitle'))$('dcHeroTitle').value=c.hero_title||'';
  if($('dcHeroDesc'))$('dcHeroDesc').value=c.hero_desc||'';
  const vt=c.visible_tabs||{};
  document.querySelectorAll('[data-dctab]').forEach(chk=>{chk.checked=vt[chk.dataset.dctab]!==false;});
  if($('dcCleanTopbar'))$('dcCleanTopbar').checked=Boolean(c.clean_topbar);
  if($('dcHideDemoHint'))$('dcHideDemoHint').checked=Boolean(c.hide_demo_hint_banner);
  if($('dcHideRawMem'))$('dcHideRawMem').checked=Boolean(c.hide_raw_memory_logs);
  if($('dcHideUnknowns'))$('dcHideUnknowns').checked=Boolean(c.hide_ambiguous_unknowns_in_client_mode);
  if($('dcKioskHideBtn'))$('dcKioskHideBtn').checked=Boolean(c.hide_settings_button_in_kiosk);
  document.querySelectorAll('[data-dpreset]').forEach(b=>b.classList.toggle('active',b.dataset.dpreset===c.active_preset));
}

function readDemoConfigForm(){
  const vt={};
  document.querySelectorAll('[data-dctab]').forEach(chk=>{vt[chk.dataset.dctab]=chk.checked;});
  if(!Object.values(vt).some(Boolean))vt.report=true;
  return {
    ...demoConfig,
    brand_title:$('dcBrandTitle')?.value.trim()||demoConfig.brand_title,
    brand_subtitle:$('dcBrandSub')?.value.trim()||demoConfig.brand_subtitle,
    hero_title:$('dcHeroTitle')?.value.trim()||demoConfig.hero_title,
    hero_desc:$('dcHeroDesc')?.value.trim()||demoConfig.hero_desc,
    visible_tabs:vt,
    clean_topbar:Boolean($('dcCleanTopbar')?.checked),
    hide_demo_hint_banner:Boolean($('dcHideDemoHint')?.checked),
    hide_raw_memory_logs:Boolean($('dcHideRawMem')?.checked),
    hide_ambiguous_unknowns_in_client_mode:Boolean($('dcHideUnknowns')?.checked),
    hide_settings_button_in_kiosk:Boolean($('dcKioskHideBtn')?.checked)
  };
}

function openDemoConfigModal(){
  populateDemoConfigForm(demoConfig);
  if($('demoConfigModal'))$('demoConfigModal').hidden=false;
}

async function saveDemoConfigEverywhere(cfg){
  demoConfig=cfg;
  try{localStorage.setItem(DEMO_CFG_KEY,JSON.stringify(cfg));}catch{}
  applyDemoConfigUI();
  try{
    const res=await fetch('/api/demo/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config:cfg})});
    if(res.ok){toast('演示配置已保存至后台 kg/demo_config.json 并生效');return;}
  }catch{}
  toast('演示配置已保存至本地浏览器并生效');
}

async function loadDemoConfigOnBoot(){
  let loaded=null;
  try{
    const res=await fetch('/api/demo/config',{cache:'no-store'});
    if(res.ok){const j=await res.json();if(j.ok&&j.config)loaded=j.config;}
  }catch{}
  if(!loaded){
    try{const s=localStorage.getItem(DEMO_CFG_KEY);if(s)loaded=JSON.parse(s);}catch{}
  }
  demoConfig=loaded?{...DEMO_PRESETS.client_showcase,...loaded,visible_tabs:{...DEMO_PRESETS.client_showcase.visible_tabs,...(loaded.visible_tabs||{})}}:structuredClone(DEMO_PRESETS.client_showcase);

  // Support quick URL mode override: ?mode=client | ?mode=memory | ?mode=full
  const modeParam=new URLSearchParams(window.location.search).get('mode');
  if(modeParam==='client')demoConfig=structuredClone(DEMO_PRESETS.client_showcase);
  else if(modeParam==='memory')demoConfig=structuredClone(DEMO_PRESETS.memory_showcase);
  else if(modeParam==='full')demoConfig=structuredClone(DEMO_PRESETS.engineer_full);

  applyDemoConfigUI();
}

function bindDemoStudioEvents(){
  $('openDemoConfigBtn')?.addEventListener('click',openDemoConfigModal);
  $('closeDemoModalBtn')?.addEventListener('click',()=>{if($('demoConfigModal'))$('demoConfigModal').hidden=true;});
  $('demoConfigModal')?.addEventListener('click',e=>{if(e.target===$('demoConfigModal'))$('demoConfigModal').hidden=true;});
  document.querySelectorAll('[data-dpreset]').forEach(btn=>btn.addEventListener('click',()=>{
    const p=DEMO_PRESETS[btn.dataset.dpreset];if(!p)return;
    demoConfig=structuredClone(p);
    populateDemoConfigForm(demoConfig);
  }));
  $('resetDemoConfigBtn')?.addEventListener('click',()=>{
    demoConfig=structuredClone(DEMO_PRESETS.client_showcase);
    populateDemoConfigForm(demoConfig);
  });
  $('saveDemoConfigBtn')?.addEventListener('click',async()=>{
    const cfg=readDemoConfigForm();
    await saveDemoConfigEverywhere(cfg);
    if($('demoConfigModal'))$('demoConfigModal').hidden=true;
  });
  // Secret presenter triggers when Kiosk mode hides the top settings button
  let logoClicks=0,logoTimer=null;
  $('brandLogoTrigger')?.addEventListener('click',()=>{
    logoClicks++;clearTimeout(logoTimer);
    if(logoClicks>=3){logoClicks=0;openDemoConfigModal();}
    else logoTimer=setTimeout(()=>{logoClicks=0;},650);
  });
  window.addEventListener('keydown',e=>{
    if(e.altKey&&e.shiftKey&&(e.key==='D'||e.key==='d')){e.preventDefault();openDemoConfigModal();}
  });
}

async function boot(){
  bindDemoStudioEvents();
  $('mcpStatusPill')?.addEventListener('click',()=>{
    const pop=$('mcpToolsPopover');
    if(!pop)return;
    pop.hidden=!pop.hidden;
    if(!pop.hidden)refreshMcpStatusUI(true);
  });
  await loadDemoConfigOnBoot();
  renderRuleCatalog();
  initIntegratedWorkbenchModules();
  refreshMemoryStatus();
  refreshMcpStatusUI();
  setBusy(true,'正在载入工作台…');
  try{
    const defaultKey=await loadPreset('flange');
    const k=await dbRead('current').catch(()=>null),record=k?await dbRead(k).catch(()=>null):null;
    const hasUserWork=record&&(!isPresetKey(k)&&!!record.blob);
    if(hasUserWork){
      try{await startDoc(record.blob,k,record,true);return;}catch{}
    }
    await startDoc(null,defaultKey,null,true);
  }
  catch(e){toast('工作台未载入：'+e.message);}
  finally{setBusy(false);switchRightMode('review');renderList();}
}
boot();
