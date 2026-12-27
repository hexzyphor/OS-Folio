import { makeOverview, overviewLink } from './overview.js?v=1';
import { createAtlasFullscreen } from './fullscreen.js?v=overview-1';
import { matchesActivity, projectActivityGraph } from './activity.js';
import { getLanguage, t, localizeUI, startLocalization } from './i18n.js?v=overview-1';
import { familyIcon } from './family-icons.js?v=20261212-2';
import { createSystemPreview } from './system-preview.js?v=overview-1';
import { applyDisclosure, createDisclosureGraph, createDisclosureReader } from './tree-disclosure.js?v=3';
import { buildIndex, edgeActive, selectBranch, layoutTree, layoutChronoTree, directParents, prepareFullTree } from './lineage.js?v=cold-1';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const families = {all:{name:'全部谱系',color:'#6ee7b7'},early:{name:'早期与大型机',color:'#94a3b8'},unix:{name:'UNIX 与研究系统',color:'#f0b86c'},bsd:{name:'BSD 家族',color:'#f27c6b'},linux:{name:'GNU / Linux',color:'#7ce08a'},apple:{name:'Apple 生态',color:'#a996f5'},windows:{name:'DOS / Windows',color:'#60a8f5'},mobile:{name:'移动与互联',color:'#4fd1c5'},embedded:{name:'实时与嵌入式',color:'#e5c95c'},independent:{name:'独立与实验系统',color:'#e287c4'}};
const matchesFamily=(s,id)=>s.family===id;
const technicalFamilies={harmonyos:'mobile',openharmony:'mobile',uos:'linux',ubuntukylin:'linux','cat-harmonyos-next-huawei-64280a1':'mobile','cat-hongmeng-huawei-1996192':'mobile'};
const relationNames={lineage:'代码 / 项目继承',kernel:'使用内核',influence:'设计 / 兼容影响'};
let baseActivitySystems={},baseRawSystems=[],linuxPanorama=false,linuxPanoramaData=null,linuxPanoramaLoading=false,statusFilter='all',graphSystems=[],graphIndex=null,graphById={},familyCounts={},rawSystems=[],rawEvents=[],firstYear=1951,directoryLimit=60,directorySignature='';
const localizedSystems={zh:new WeakMap(),en:new WeakMap()};
let translationFiles=null,translationsReady=false,pendingSearchTranslations=false;
const LINUX_PANORAMA_ANCHORS=new Set(['linux','debian','ubuntu','redhat','rhel','slackware','arch','gentoo','suse','opensuse','fedora','knoppix','centos','mint','mandrake','mandriva','xubuntu','kubuntu','lubuntu','slax']);
const familyNames=Object.fromEntries(Object.entries(families).map(([id,f])=>[id,f.name]));
const relationLabels={...relationNames};
const year=2026;
let systems=[],events=[],logos={},byId={},eventById={},activeFamily='all',view='tree',allExpanded=false,showEvents=true,directoryFamily='all',selected=null,lastFocus=null;
let branchRoot=null,branchDepth=0,includeInfluence=false,branchSelection=null,graphRanks=new Map(),systemIndex=null;
let expandedNodes=new Set(),collapsedNodes=new Set(),visibleGraphIds=new Set(),layoutMode='tree',chronoMeta=null,systemPreview=null,readDisclosure=null;
const isMapView=()=>view==='tree'||view==='timeline';
const worldEl=$('#world'),graphSvgEl=$('#graph'),lodCanvasEl=$('#graph-lod-canvas'),minimapCanvasEl=$('#minimap-canvas'),zoomValueEl=$('#zoom-value'),minimapEl=$('#minimap'),chronoRulerEl=$('#chrono-ruler'),chronoTrackEl=$('#chrono-ruler-track');
const minimapSvgEl=$('#minimap-svg'),minimapViewEl=$('#minimap-view');
let minimapWidth=0,minimapHeight=0,minimapScale=0;
let minimapZoom=0,minimapViewportW=0,minimapViewportH=0;
const rulerCache={key:'',scale:-1,ticksLayer:null,bands:[]};
let cam={x:0,y:0,s:1},targetCam={...cam},positions={},graphW=1180,graphH=720,frame=null,drag=null;
const SVG_NS='http://www.w3.org/2000/svg';
const VIRTUAL_THRESHOLD=100,CANVAS_LOD_VISIBLE_LIMIT=210;
const touchScreen=matchMedia('(pointer: coarse)');
const compactTouchTree=()=>touchScreen.matches&&(graphSize.width||window.innerWidth)<600&&layoutMode==='tree';
let scene={virtual:false,nodes:[],nodeMap:new Map(),edges:[],lifespans:[],inEdges:null,outEdges:null};
let nodesLayerEl=null,lifespansLayerEl=null,mountedNodes=new Map(),mountedEdges=new Map(),mountedLifespans=new Map();
let tracedNodeIds=new Set(),tracedEdgeKeys=new Set(),traceActive=false,canvasLodActive=false,mountedBounds=null,lastLodMode='';
// Preserve the timeline's broader selection independently of the landing tree.
const timelineIds=new Set(['ctss','multics','unix','bsd','freebsd','openbsd','gnu','minix','linux','debian','ubuntu','arch','android','nextstep','darwin','macos','ios','cpm','msdos','windows95','windowsnt','windows11','os360','vms','openvms','qnx','freertos','beos','haiku']);
let overview=null, overviewGroup='apple';
const compactOverview=width=>width<760;
const safeUrl=url=>{try{let u=new URL(url);return /^https?:$/.test(u.protocol)?u.href:'#'}catch{return '#'}};
const graphAliases={aosp:'AOSP',rhel:'RHEL',windowsserver:'Windows Server',svr4:'UNIX SVR4'};
function graphLabel(system){
 const name=graphAliases[system.id]||system.name;
 let width=0,shortWidth=0,shortName='';
 for(const c of name){
  width+=c.charCodeAt(0)>127?1:.58;
  if(width<=7.2){shortName+=c;shortWidth=width;}
  if(width>8.2)return {label:shortName+'…',size:shortWidth+1<=7.5?14:12};
 }
 return {label:name,size:width<=6?17:width<=7.5?14:12};
}
const monogram=s=>s.name.replace(/[^a-zA-Z0-9]/g,'').slice(0,2).toUpperCase()||'OS';
function logoHTML(s,cls='card-logo'){const l=logos[s.id];return `<span${!l&&s.id.startsWith('ldt-')?` data-logo-id="${esc(s.id)}"`:''} class="${cls}${l?(l.needsLightPlate?' logo-light-plate':''):' monogram-seal'}">${l?`<img src="${esc(l.file)}" alt="${esc(s.name)}" loading="lazy">`:esc(monogram(s))}</span>`}
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('visible'),2600)}
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionEase='cubic-bezier(.22,1,.36,1)';
let fullscreenController=null,navInitialized=false;
let viewAnimation=null,backdropAnimation=null,backdropTimer=null,graphPanFrame=null,graphMomentum=null;
let graphSize={width:0,height:0},lastZoomText='';
let edgesContainer=null,nodesById=new Map(),eventNodesById=new Map(),eventDropsById=new Map(),eventsBySystem=new Map(),systemsByEvent=new Map(),activeTracedEdges=new Set(),activeTracedNodes=new Set(),activeTracedDrops=new Set(),pinnedNodeId=null;
let activePointers=new Map(),pinch=null,suppressGraphClick=false,suppressGraphClickTimer=null;
let searchActiveIndex=0,directoryList=[],branchSearchOpen=false,branchSearchIndex=0;
let directoryIndex,directorySort,directoryOrder=[];
let totalEdgeCount=0;
const SIDEBAR_KEY='os-folio-sidebar-collapsed';
let sidebarCollapsed=false;
try{sidebarCollapsed=localStorage.getItem(SIDEBAR_KEY)==='1';}catch{}
function syncSidebarToggle(){
 const shell=$('.map-shell'),btn=$('#sidebar-toggle');
 if(shell)shell.classList.toggle('sidebar-collapsed',sidebarCollapsed);
 if(btn){
  btn.setAttribute('aria-expanded',String(!sidebarCollapsed));
  const label=t(sidebarCollapsed?'展开左侧菜单':'收起左侧菜单');
  btn.setAttribute('aria-label',label);btn.setAttribute('title',label);
 }
}
function toggleSidebar(){
 sidebarCollapsed=!sidebarCollapsed;
 try{localStorage.setItem(SIDEBAR_KEY,sidebarCollapsed?'1':'0');}catch{}
 syncSidebarToggle();systemPreview?.hide();
 requestAnimationFrame(()=>{const r=$('#graph-viewport')?.getBoundingClientRect();if(r?.width&&r?.height)graphSize={width:r.width,height:r.height};if(isMapView())fitGraph();});
}
let trackpadPanUntil=0,safariGestureScale=1;
function enterSurface(el,duration=380,offsetY=10){if(reduceMotion()||!el?.animate)return;el.getAnimations().forEach(a=>a.cancel());return el.animate(offsetY?[{opacity:0,transform:`translateY(${offsetY}px)`},{opacity:1,transform:'translateY(0)'}]:[{opacity:0},{opacity:1}],{duration,easing:motionEase});}
function updateNav(){const b=$('.main-nav button.active'),pill=$('.nav-indicator'),nav=$('.main-nav');if(!b||!pill)return;pill.style.width=b.offsetWidth+'px';pill.style.transform=`translateX(${b.offsetLeft}px)`;if(!navInitialized&&nav&&b.offsetWidth>0){navInitialized=true;requestAnimationFrame(()=>nav.classList.add('nav-ready'));}}
// Wheel bursts can deliver several deltas before one paint. Interrupt inertia
// without cancelling the single pending paint for the accumulated deltas.
function stopCameraAnimation(){
 if(frame)cancelAnimationFrame(frame);
 if(graphMomentum)cancelAnimationFrame(graphMomentum);
 frame=graphMomentum=null;
}
function stopGraphMotion(){
 stopCameraAnimation();
 if(graphPanFrame)cancelAnimationFrame(graphPanFrame);
 graphPanFrame=null;
 targetCam={...cam};
}
function setView(next,{renderMap=true}={}){
 systemPreview?.hide();closeBranchSearch(true);
 if(next===view){updateNav();return;}
 directoryInput.cancel();
 if(isMapView())stopGraphMotion();
 view=next;
 const nowMap=isMapView();
 const nextMode=next==='timeline'?'chrono':'tree';
 const modeChanged=nowMap&&layoutMode!==nextMode;
 if(nowMap)layoutMode=nextMode;
 fullscreenController?.syncView();viewAnimation?.cancel();
 $('#tree-view')?.classList.toggle('active',nowMap);
 $('#directory-view')?.classList.toggle('active',next==='directory');
 $$('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===next));
 if(next==='directory'){
  renderDirectory();
  if(pinnedNodeId)setPinnedNode(null);
  else syncOverviewActions();
 }
 else if(!renderMap)graphDatasetDirty=false; // The caller is about to render its chosen branch or system.
 else if(modeChanged||graphDatasetDirty){graphDatasetDirty=false;renderGraph(true);}
 else{requestAnimationFrame(()=>{const r=$('#graph-viewport').getBoundingClientRect();graphSize={width:r.width,height:r.height};transform();});syncOverviewActions();}
 updateNav();
 viewAnimation=document.documentElement.dataset.atlasFullscreen?null:enterSurface($(nowMap?'#tree-view':'#directory-view'),next==='directory'?240:320,next==='directory'?0:8);
}

function refreshGraphDataset(){
 graphSystems=projectActivityGraph(systems,statusFilter,year);
 graphIndex=graphSystems===systems?systemIndex:buildIndex(graphSystems);
 graphById=graphSystems===systems?byId:Object.fromEntries(graphIndex.byId);
 const counts={all:0};
 for(const s of systems){if(!matchesActivity(s,statusFilter))continue;counts.all++;counts[s.family]=(counts[s.family]||0)+1;}
 familyCounts=counts;
}
function syncActivityControls(){for(const button of $$('[data-activity]')){button.setAttribute('aria-pressed',String(button.dataset.activity===statusFilter));button.classList.toggle('active',button.dataset.activity===statusFilter);}}
function setActivity(status){statusFilter=['active','inactive'].includes(status)?status:'all';pinnedNodeId=null;resetDisclosure();branchRoot=null;branchSelection=null;allExpanded=false;refreshGraphDataset();syncActivityControls();syncNavigation();renderGraph();if(view==='directory')renderDirectory();else directorySignature='';history.replaceState(null,'',location.pathname+location.search);}
// The labels and shortcuts change with the language or dataset. Keep focus and
// the SVG icons intact while navigating between families and branches.
function renderNavigation(){
 const entries=Object.entries(families);
 $('#families').innerHTML=entries.map(([id,f])=>`<button class="family-button" data-family="${id}" style="--family-color:${f.color}">${familyIcon(id)}<span class="family-name">${esc(f.name)}</span><small></small></button>`).join('');
 $('#directory-filters').innerHTML=entries.map(([id,f])=>`<button data-dir-family="${id}" class="${id===directoryFamily?'active':''}">${esc(f.name)}</button>`).join('');
 renderBranchShortcuts();
}
function renderBranchShortcuts(){
 const ids=linuxPanorama?['linux','debian','ubuntu','redhat','slackware','arch','gentoo','suse','fedora','knoppix']:['unix','bsd','linux','windowsnt','macos','android','arch'];
 $('#branch-shortcuts').innerHTML=ids.filter(id=>byId[id]).map(id=>`<button data-branch="${id}">${esc(byId[id].name)}</button>`).join('');
 syncNavigation();
}
function syncNavigation(){
 for(const button of $('#families').children){
  const id=button.dataset.family,count=String(familyCounts[id]||0);
  button.classList.toggle('active',id===activeFamily);
  const label=button.querySelector('small');
  if(label.textContent!==count)label.textContent=count;
 }
 for(const button of $('#branch-shortcuts').children)button.classList.toggle('active',button.dataset.branch===branchRoot);
 syncBranchSearchInput();
}
function branchCounts(id){const lineage=new Set(),influenced=new Set();for(const {system,edge}of graphIndex?.children.get(id)||[]){if(!edgeActive(edge,system,year))continue;(edge.type==='influence'?influenced:lineage).add(system.id);}return {lineage:lineage.size,influence:influenced.size};}
function branchOptionLabel(id){const n=branchCounts(id);return n.lineage?`${n.lineage} 个谱系分支`:`${n.influence} 个影响关系`;}
function hasBranches(id){return graphIndex?.children.get(id)?.some(({system,edge})=>edgeActive(edge,system,year))??false;}
// Coalesce input within one frame. Keyboard navigation must see the latest query.
function frameTask(render){
 let pending=null;
 function cancel(){
  if(pending!==null)cancelAnimationFrame(pending);
  pending=null;
 }
 function flush(){
  if(pending===null)return;
  cancel();render();
 }
 function schedule(){
  if(pending===null)pending=requestAnimationFrame(flush);
 }
 return {schedule,flush,cancel};
}
const branchInput=frameTask(renderBranchResults);
const globalInput=frameTask(renderSearch);
const directoryInput=frameTask(()=>renderDirectory({animate:false}));

function selectResult(items,previous,index,scroll){
 if(!items.length)return -1;
 const next=((index%items.length)+items.length)%items.length;
 if(previous!==next&&items[previous]){
  items[previous].classList.remove('active');
  items[previous].setAttribute('aria-selected','false');
 }
 items[next].classList.add('active');
 items[next].setAttribute('aria-selected','true');
 if(scroll)items[next].scrollIntoView({block:'nearest'});
 return next;
}
function syncBranchSearchInput(){
 const input=$('#branch-search'),clearBtn=$('#branch-search-clear');
 if(!input)return;
 if(!branchSearchOpen)input.value=branchRoot&&byId[branchRoot]?byId[branchRoot].name:'';
 if(clearBtn)clearBtn.hidden=!input.value.trim()&&!branchRoot;
}
function closeBranchSearch(restore=true){
 branchInput.cancel();
 branchSearchOpen=false;
 const box=$('#branch-results'),input=$('#branch-search');
 if(box)box.hidden=true;
 if(input)input.setAttribute('aria-expanded','false');
 if(restore)syncBranchSearchInput();
}
function updateBranchSearchSelection(index,scroll=true){
 branchSearchIndex=selectResult($$('#branch-results .branch-result'),branchSearchIndex,index,scroll);
}
function renderBranchResults(){
 branchInput.cancel();
 const box=$('#branch-results'),input=$('#branch-search'),clearBtn=$('#branch-search-clear');
 if(!box||!input)return;
 const raw=input.value.trim(),q=raw.toLowerCase();
 if(clearBtn)clearBtn.hidden=!raw&&!branchRoot;
 const isDefault=!q;
 const featuredIds=['unix','linux','bsd','debian','ubuntu','windowsnt','macos','android','freebsd','arch','redhat','gentoo','nextstep','solaris','os360','cpm'];
 const sysList=isDefault
  ?featuredIds.map(id=>byId[id]).filter(s=>s&&hasBranches(s.id))
  :rankedSystems(q,20,true);
 const evList=isDefault?[]:events.filter(e=>eventSearchable(e,q)).slice(0,4);
 let html='';
 if(isDefault&&sysList.length)html+=`<div class="branch-results-heading">${esc(t('常用分支起点'))}</div>`;
 html+=sysList.map(s=>{
  const canBranch=hasBranches(s.id);
  const c=families[s.family]?.color||'#b5ef83';
  return `<div class="branch-result" role="option" aria-selected="false" data-branch-pick="${esc(s.id)}" data-has-branch="${canBranch?'1':'0'}" style="--card-color:${c}">${logoHTML(s,'branch-res-logo')}<span class="branch-res-copy"><strong><span>${esc(s.name)}</span><small>${s.year}</small></strong><small>${esc(s.summary)}</small></span>${canBranch?`<span class="branch-res-badge">${esc(t(branchOptionLabel(s.id)))}</span>`:''}<button type="button" class="branch-res-detail" data-branch-detail="${esc(s.id)}">${esc(t('详情'))}</button></div>`;
 }).join('');
 html+=evList.map(e=>`<div class="branch-result" role="option" aria-selected="false" data-branch-event="${esc(e.id)}"><span class="branch-res-logo branch-res-event-icon" aria-hidden="true">${icon('clock')}</span><span class="branch-res-copy"><strong><span>${esc(e.title)}</span><small>${e.year}</small></strong><small>${esc(t('历史事件'))} · ${esc(t(e.category))}</small></span></div>`).join('');
 box.innerHTML=html||`<div class="branch-results-empty">${esc(t('尚未收录该关键词。换个名称再试试。'))}</div>`;
 box.hidden=false;
 branchSearchOpen=true;
 input.setAttribute('aria-expanded','true');
 updateBranchSearchSelection(0,false);
}
function activateBranchResult(item){
 if(!item)return;
 const ev=item.dataset.branchEvent,id=item.dataset.branchPick;
 closeBranchSearch(false);
 $('#branch-search')?.blur();
 if(ev){openEvent(ev);syncBranchSearchInput();return;}
 if(!id)return;
 if(item.dataset.hasBranch==='1')openBranch(id);
 else{openSystem(id);syncBranchSearchInput();}
}
const disclosureGraphs=new WeakMap();
function disclosureFor(index,influence=false){
 let cached=disclosureGraphs.get(index);
 if(!cached){cached={};disclosureGraphs.set(index,cached);}
 return cached[influence]??=createDisclosureGraph(index,{year,influence});
}
function getDisclosureGraph(){
 return disclosureFor(graphIndex,!!branchRoot&&includeInfluence);
}
function resetDisclosure(){expandedNodes.clear();collapsedNodes.clear();}
// Only the untouched full tree has a fixed layout. Separate arrays identify
// each language and catalogue, including the extra Linux distributions.
const fullTrees=new WeakMap();
function fullTreeFor(items){
 if(!fullTrees.has(items))fullTrees.set(items,prepareFullTree(items,year));
 return fullTrees.get(items);
}
function getGraphNodes(fullTree){
 const home=layoutMode==='tree'&&activeFamily==='all'&&statusFilter==='all'&&!branchRoot&&!allExpanded&&!expandedNodes.size&&!collapsedNodes.size;
 const group=home&&compactOverview(vp.clientWidth||window.innerWidth)?overviewGroup:null;
 overview=home?makeOverview(graphById,group,pinnedNodeId):null;
 $('.map-shell').classList.toggle('is-overview',home);
 $('#overview-groups').hidden=!group;
 if(!group)$('#overview-options').setAttribute('aria-expanded','false');
 if(overview){
  if(group)overviewGroup=overview.group;
  branchSelection=null;
  visibleGraphIds=new Set(overview.nodes.map(s=>s.id));
  for(const button of $$('#overview-groups button'))button.setAttribute('aria-pressed',String(button.dataset.group===overviewGroup));
  return overview.nodes;
 }
 if(fullTree){
  branchSelection=null;
  visibleGraphIds=fullTree.ids;
  return fullTree.list;
 }
 let list;
 if(branchRoot){branchSelection=selectBranch(graphSystems,branchRoot,{depth:branchDepth,influence:includeInfluence,year,index:graphIndex});list=branchSelection.nodes;}
 else {
  branchSelection=null;list=graphSystems.filter(s=>year>=s.year);
  if(activeFamily!=='all'){
   const famList=list.filter(s=>matchesFamily(s,activeFamily));
   let base=famList;
   // Large families start with curated/backbone systems in chrono mode—or when Linux Panorama
   // adds 464 extra LinuxTimeline derivatives—so the view opens clean and readable; users can
   // expand individual `+` branches or click "展开全部系统".
   if(!allExpanded&&((layoutMode==='chrono'&&famList.length>34)||(linuxPanorama&&activeFamily==='linux'&&famList.length>120))){
    const famIds=new Set(famList.map(s=>s.id));
    const hasChildInFam=id=>(graphIndex.children.get(id)||[]).some(({system,edge})=>famIds.has(system.id)&&edgeActive(edge,system,year)&&edge.type!=='influence');
    const isRootInFam=s=>!(s.parents||[]).some(p=>famIds.has(p.id)&&edgeActive(p,s,year)&&p.type!=='influence');
    const curated=famList.filter(s=>!s.id.startsWith('cat-')&&!s.id.startsWith('ldt-'));
    const pool=curated.length>=12?curated:famList;
    if(layoutMode==='tree'&&linuxPanorama&&activeFamily==='linux'){
     base=pool;
    }else{
     const core=pool.filter(s=>isRootInFam(s)||hasChildInFam(s)||timelineIds.has(s.id));
     const rootIds=new Set(core.filter(isRootInFam).map(s=>s.id));
     const depth1=pool.filter(s=>(s.parents||[]).some(p=>rootIds.has(p.id)&&edgeActive(p,s,year)&&p.type!=='influence'));
     const chosen=new Set([...core,...depth1].map(s=>s.id));
     if(chosen.size>=8&&chosen.size<famList.length)base=famList.filter(s=>chosen.has(s.id));
    }
   }
   const ids=new Set(base.map(s=>s.id));
   base.forEach(s=>(s.parents||[]).forEach(p=>{if(byId[p.id]&&byId[p.id].year<=year&&edgeActive(p,s,year))ids.add(p.id)}));
   list=list.filter(s=>ids.has(s.id));
  }else if(!allExpanded&&statusFilter==='all')list=list.filter(s=>timelineIds.has(s.id));
 }
 if(!expandedNodes.size&&!collapsedNodes.size){
  visibleGraphIds=new Set(list.map(s=>s.id));
  return list;
 }
 const result=applyDisclosure(graphSystems,list,{expanded:expandedNodes,collapsed:collapsedNodes,index:graphIndex,graph:getDisclosureGraph()});
 visibleGraphIds=result.visibleIds;return result.nodes;
}
function syncLayoutModeUI(){
 if(chronoRulerEl)chronoRulerEl.hidden=layoutMode!=='chrono';
}
function layout(list,fullTree){
 positions={};
 if(layoutMode==='chrono'){
  const relevantEvents=(!branchRoot&&activeFamily==='all')?events:events.filter(e=>(e.related||[]).some(id=>visibleGraphIds.has(id)));
  const result=layoutChronoTree(list,{rootId:branchRoot,generations:branchSelection?.generation,events:relevantEvents,showEvents,maxYear:year});
  chronoMeta=result;positions=result.positions;graphW=result.width;graphH=result.height;graphRanks=result.ranks;
  return;
 }
 chronoMeta=null;
 if(overview){
  positions=overview.positions;graphW=overview.width;graphH=overview.height;graphRanks=new Map();
  return;
 }
 const result=fullTree?.layout??layoutTree(list,branchRoot,branchSelection?.generation);positions=result.positions;graphW=result.width;graphH=result.height;graphRanks=result.ranks;
}
function discloseNode(id,action){
 if(!byId[id])return;systemPreview?.hide();
 if(action==='collapse')collapsedNodes.add(id);else{expandedNodes.add(id);collapsedNodes.delete(id);}
 renderGraph(false,{anchor:id,action});
 const cluster=mountedNodes.get(id);
 const control=cluster?.querySelector(`[data-disclosure-action="${action==='collapse'?'expand':'collapse'}"]`)||cluster?.querySelector('.node');
 control?.focus({preventScroll:true});
 const name=byId[id].name;$('#graph-status').textContent=`${name} 的后续分支已${action==='collapse'?'收拢':'展开'}，当前显示 ${visibleGraphIds.size} 个系统。`;
}
function nodeControls(system){
 readDisclosure??=createDisclosureReader(graphIndex,visibleGraphIds,{collapsed:collapsedNodes,graph:getDisclosureGraph()});
 const info=readDisclosure(system.id);
 const controls=[];
 if(info.canCollapse)controls.push({action:'collapse',label:t(`收拢 ${system.name} 的 ${info.visibleDescendantCount} 个后继`),mark:'−'});
 if(info.canExpand)controls.push({action:'expand',label:t(`展开 ${system.name} 的 ${info.hiddenDirectCount} 个直接后继`),mark:'+'});
 return controls.map((c,i)=>`<g class="node-expand node-${c.action}" data-disclosure="${esc(system.id)}" data-disclosure-action="${c.action}" role="button" tabindex="0" aria-label="${esc(c.label)}" aria-expanded="${c.action==='collapse'}" transform="translate(${164+i*25},24)"><rect class="disclosure-hit" x="-12" y="-17" width="25" height="34" rx="12" fill="transparent"/><circle r="10"/><text y="4" text-anchor="middle">${c.mark}</text><title>${esc(c.label)}</title></g>`).join('');
}
// Disclosing a branch changes positions and +/- controls, but leaves each
// existing system's label, logo and accessible name intact. Reuse those DOM
// nodes and keep keyboard order consistent with a fresh render.
function patchTree(previous,labels){
 showTraceClasses();
 for(const el of worldEl.querySelectorAll(':scope > .edge-ghost,:scope > .generation-label'))el.remove();
 if(labels)worldEl.insertBefore(parseSvgGroup(labels),nodesLayerEl);
 const exiting=[];
 for(const [id,node] of mountedNodes){
  if(scene.nodeMap.has(id))continue;
  exiting.push({node,pos:previous.nodeMap.get(id)});
  node.remove();
  mountedNodes.delete(id);
 }
 // Virtual trees add only the missing cards and paths in the new viewport
 // after the camera has been anchored. Keep the rest of the live SVG intact.
 if(!scene.virtual){
  const added=scene.nodes.filter(n=>!mountedNodes.has(n.id));
  if(added.length){
   const fragment=parseSvgGroup(added.map(nodeMarkup).join(''));
   for(const el of fragment.children)mountedNodes.set(el.dataset.nodeId,el);
  }
 }
 let cursor=nodesLayerEl.firstElementChild;
 for(const n of scene.nodes){
  const el=mountedNodes.get(n.id);
  if(!el)continue;
  const before=previous.nodeMap.get(n.id);
  if(before){
   if(before.x!==n.x||before.y!==n.y)el.setAttribute('transform',`translate(${n.x-74},${n.y-24})`);
   n.controls=nodeControls(n.s);
   if(n.controls!==before.controls){
    for(const button of el.querySelectorAll('.node-expand'))button.remove();
    if(n.controls)el.appendChild(parseSvgGroup(n.controls));
   }
  }
  if(!scene.virtual&&el!==cursor)nodesLayerEl.insertBefore(el,cursor);
  cursor=el.nextElementSibling;
 }
 const keep=new Set(),newEdges=[];
 for(const edge of scene.edges){
  keep.add(edge.key);
  const path=mountedEdges.get(edge.key);
  if(!path){if(!scene.virtual)newEdges.push(edgeMarkup(edge));continue;}
  edge.d=edgePath(edge.a,edge.b,edge.isSec);
  if(path.getAttribute('d')!==edge.d)path.setAttribute('d',edge.d);
 }
 for(const [key,path] of mountedEdges){
  if(!keep.has(key)){path.remove();mountedEdges.delete(key);}
 }
 if(newEdges.length){
  const fragment=parseSvgGroup(newEdges.join(''));
  for(const path of fragment.children)mountedEdges.set(path.dataset.key,path);
  edgesContainer.appendChild(fragment);
 }
 return exiting;
}
const graphAnimations=new Set();
function playGraphAnimation(el,frames,options){
 const animation=el.animate(frames,options);
 graphAnimations.add(animation);
 animation.onfinish=()=>graphAnimations.delete(animation);
}
function animateDisclosure(oldPositions,oldCam,anchor,exiting,action){
 const old=oldPositions[anchor],current=positions[anchor];
 if(!old||!current)return;
 const dx=current.x-old.x,dy=current.y-old.y;
 cam.x=oldCam.x-dx*cam.s;cam.y=oldCam.y-dy*cam.s;targetCam={...cam};transform();
 if(!reduceMotion()&&!scene.virtual&&scene.nodes.length<=80&&exiting.length<=60){
  const visible=(x,y)=>x*cam.s+cam.x>=-110&&x*cam.s+cam.x<=graphSize.width+110&&
   y*cam.s+cam.y>=-45&&y*cam.s+cam.y<=graphSize.height+45;
  let moving=false;
  for(const [id,cluster] of mountedNodes){
   const p=positions[id],before=oldPositions[id]||old;
   const x=before.x+dx,y=before.y+dy;
   if(oldPositions[id]&&x===p.x&&y===p.y)continue;
   if(!visible(p.x,p.y)&&(!oldPositions[id]||!visible(x,y)))continue;
   if(oldPositions[id])moving=true;
   playGraphAnimation(cluster,[
    {transform:`translate(${x-74}px,${y-24}px)`,opacity:oldPositions[id]?1:0},
    {transform:`translate(${p.x-74}px,${p.y-24}px)`,opacity:1}
   ],{duration:245,easing:motionEase});
  }
  if(moving)playGraphAnimation(edgesContainer,[{opacity:.18},{opacity:1}],{duration:235,easing:'ease-out'});
  const leaving=exiting.filter(({pos})=>visible(pos.x+dx,pos.y+dy));
  if(leaving.length){
   const ghosts=document.createElementNS(SVG_NS,'g');
   ghosts.setAttribute('class','edge-ghost');ghosts.setAttribute('aria-hidden','true');
   for(const {node,pos} of leaving){
    node.querySelectorAll('[tabindex]').forEach(el=>el.removeAttribute('tabindex'));
    ghosts.appendChild(node);
    node.setAttribute('transform',`translate(${pos.x+dx-74},${pos.y+dy-24})`);
   }
   worldEl.appendChild(ghosts);
   const fade=ghosts.animate([{opacity:.8},{opacity:0}],{duration:145,easing:'ease-out'});
   fade.onfinish=()=>ghosts.remove();
  }
 }
 if(action==='expand'&&graphSize.width&&graphSize.height){
  const compact=compactTouchTree();
  const padX=compact?12:48,top=compact?14:48,bottom=compact?82:48;
  const ax=current.x*cam.s+cam.x,ay=current.y*cam.s+cam.y;
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const p of scene.nodes){
   if(oldPositions[p.id])continue;
   minX=Math.min(minX,(p.x-74)*cam.s+cam.x);
   maxX=Math.max(maxX,(p.x+(compact?118:94))*cam.s+cam.x);
   minY=Math.min(minY,(p.y-24)*cam.s+cam.y);
   maxY=Math.max(maxY,(p.y+24)*cam.s+cam.y);
  }
  let panX=0,panY=0;
  const leftLimit=compact?74*cam.s+6:96;
  if(maxX>graphSize.width-padX)panX=Math.min(0,Math.max(graphSize.width-padX-maxX,leftLimit-ax));
  else if(minX<padX)panX=Math.max(0,Math.min(padX-minX,graphSize.width-96-ax));
  // A tall branch already spanning both edges cannot fit by panning. Keep
  // the tapped control in place instead of jumping toward a distant leaf.
  if(!(compact&&minY<top&&maxY>graphSize.height-bottom)){
   if(maxY>graphSize.height-bottom)panY=Math.min(0,Math.max(graphSize.height-bottom-maxY,64-ay));
   else if(minY<top)panY=Math.max(0,Math.min(top-minY,graphSize.height-64-ay));
  }
  if(Math.hypot(panX,panY)>12){targetCam={...cam,x:cam.x+panX,y:cam.y+panY};animateCam();}
 }
}
function openBranch(id,push=true){if(!byId[id])return;if(!matchesActivity(byId[id],statusFilter)){statusFilter='all';refreshGraphDataset();syncActivityControls();}pinnedNodeId=null;resetDisclosure();closeDetail(false);branchRoot=id;if(!branchCounts(id).lineage&&branchCounts(id).influence){includeInfluence=true;$('#branch-influence').checked=true;}activeFamily='all';allExpanded=false;if(!isMapView())setView('tree',{renderMap:false});syncNavigation();renderGraph(true,{revealBranch:true});if(push)history.pushState(null,'',`#branch/${id}/${branchDepth}`);}
function activateBranch(b){if(b.dataset.expandAll){branchDepth=0;includeInfluence=b.dataset.influence==='true';$('#branch-depth').value='0';$('#branch-influence').checked=includeInfluence;}openBranch(b.dataset.branch);}
function clearBranch(){pinnedNodeId=null;resetDisclosure();branchRoot=null;branchSelection=null;allExpanded=false;activeFamily='all';history.replaceState(null,'',location.pathname+location.search);syncNavigation();renderGraph();}
// The canvas is also the stationary hit area. Its size only changes when
// the panel resizes, so a branch update never needs a synchronous layout read.
new ResizeObserver(([entry])=>{
 const {width,height}=entry.contentRect;
 if(!width||!height||(width===minimapWidth&&height===minimapHeight))return;
 minimapWidth=width;minimapHeight=height;
 if(!overview)renderMinimap();
}).observe(minimapCanvasEl);
function renderMinimap(){
 minimapEl.hidden=!!overview;
 if(overview||!minimapWidth)return;
 minimapSvgEl.setAttribute('viewBox',`0 0 ${graphW} ${graphH}`);
 // Rasterize the bars once. During a pan only the overlaid viewport moves.
 const cssW=minimapWidth,cssH=minimapHeight;
 minimapScale=Math.min(cssW/graphW,cssH/graphH);
 const dpr=Math.min(2,window.devicePixelRatio||1);
 if(minimapCanvasEl.width!==Math.round(cssW*dpr)||minimapCanvasEl.height!==Math.round(cssH*dpr)){
  minimapCanvasEl.width=Math.round(cssW*dpr);minimapCanvasEl.height=Math.round(cssH*dpr);
 }
 const ctx=minimapCanvasEl.getContext('2d');
 if(ctx){
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,cssW,cssH);
  const scale=minimapScale;
  const ox=(cssW-graphW*scale)/2,oy=(cssH-graphH*scale)/2;
  minimapSvgEl.style.transformOrigin=`${ox}px ${oy}px`;
  const light=document.documentElement.getAttribute('data-theme')==='light';
  const rw=Math.max(2,100*scale),rh=Math.max(1.5,20*scale);
  for(const n of scene.nodes){
   ctx.globalAlpha=n.id===branchRoot?1:(light?.62:.55);
   ctx.fillStyle=n.color;
   ctx.fillRect(ox+(n.x-50)*scale,oy+(n.y-10)*scale,rw,rh);
  }
  ctx.globalAlpha=1;
 }
 updateMinimap();
}
function updateMinimap(){
 if(!minimapScale||minimapEl.hidden)return;
 const k=-minimapScale/cam.s;
 // Transform the whole overlay between size changes. Scaling the inner SVG
 // rectangle on each frame forces a new SVG layout. Rebase to limit stroke drift.
 const ratio=minimapZoom/cam.s;
 if(ratio<.82||ratio>1.2||minimapViewportW!==graphSize.width||minimapViewportH!==graphSize.height){
  minimapViewportW=graphSize.width;minimapViewportH=graphSize.height;
  minimapZoom=cam.s;
  minimapViewEl.setAttribute('width',minimapViewportW/minimapZoom);
  minimapViewEl.setAttribute('height',minimapViewportH/minimapZoom);
 }
 minimapSvgEl.style.transform=`translate3d(${cam.x*k}px,${cam.y*k}px,0) scale(${minimapZoom/cam.s})`;
}
function edgePath(a,b,isSecondary=false){
 const d=b.x-a.x;const start={x:a.x+74,y:a.y};const end={x:b.x-74,y:b.y};
 if(layoutMode==='chrono'){
  const dy=end.y-start.y,adY=Math.abs(dy),dir=dy>=0?1:-1;
  // Same horizontal row: straight trunk line.
  if(adY<4&&end.x>start.x)return `M${start.x},${start.y} L${end.x},${end.y}`;
  // Standard forward branch: shared vertical bus spine right of parent + rounded orthogonal elbow into child's dedicated row.
  if(end.x>=start.x+20){
   const busX=isSecondary?Math.max(start.x+16,end.x-22):Math.min(end.x-14,start.x+32);
   const r=Math.max(0,Math.min(12,adY/2,(busX-start.x)/2,(end.x-busX)/2));
   return `M${start.x},${start.y} L${busX-r},${start.y} Q${busX},${start.y} ${busX},${start.y+dir*r} L${busX},${end.y-dir*r} Q${busX},${end.y} ${busX+r},${end.y} L${end.x},${end.y}`;
  }
  // Same-year vertical fork: clean left-gutter bracket avoiding intermediate cards.
  const gutterX=Math.min(a.x-74,end.x)-14;
  const r=Math.max(0,Math.min(10,adY/2,7));
  return `M${a.x-74},${start.y} L${gutterX+r},${start.y} Q${gutterX},${start.y} ${gutterX},${start.y+dir*r} L${gutterX},${end.y-dir*r} Q${gutterX},${end.y} ${gutterX+r},${end.y} L${end.x},${end.y}`;
 }
 if(d>155)return forwardTreePath(a,b);
 return `M${a.x},${a.y+23} C${a.x},${a.y+55} ${b.x},${b.y-55} ${b.x},${b.y-23}`;
}
function forwardTreePath(a,b,startY=a.y,endY=b.y){
 const x0=a.x+74,x3=b.x-74,bend=(b.x-a.x)*.38,x1=x0+bend,x2=x3-bend;
 if(startY===a.y&&endY===b.y)return `M${x0},${a.y} C${x1},${a.y} ${x2},${b.y} ${x3},${b.y}`;

 // Horizontal endpoint tangents give y(t) = a.y + (b.y-a.y) * (3t²-2t³).
 // Invert that monotone coordinate, then take the exact Bézier subcurve between the cuts.
 const dy=b.y-a.y;
 function tAt(y){
  if(y===a.y)return 0;
  if(y===b.y)return 1;
  return .5-Math.sin(Math.asin(1-2*(y-a.y)/dy)/3);
 }
 const from=tAt(startY),to=tAt(endY),dt=to-from;
 function xAt(t){
  const u=1-t;
  return u*u*u*x0+3*u*u*t*x1+3*u*t*t*x2+t*t*t*x3;
 }
 function tangentX(t){
  const u=1-t;
  return u*u*(x1-x0)+2*u*t*(x2-x1)+t*t*(x3-x2);
 }
 const left=xAt(from),right=xAt(to);
 const cx1=left+dt*tangentX(from),cy1=startY+dt*2*from*(1-from)*dy;
 const cx2=right-dt*tangentX(to),cy2=endY-dt*2*to*(1-to)*dy;
 return `M${left},${startY} C${cx1},${cy1} ${cx2},${cy2} ${right},${endY}`;
}

// 560 is divisible by both the kernel (10) and influence (7) stroke patterns.
const edgeCropStep=560;
function shortenTimelineRun(y,top,bottom){
 if(y<top)return y+edgeCropStep*Math.floor((top-y)/edgeCropStep);
 if(y>bottom)return y-edgeCropStep*Math.floor((y-bottom)/edgeCropStep);
 return y;
}
function cropMountedEdge(edge,top,bottom){
 const {a,b}=edge;
 if(Math.abs(a.y-b.y)<edgeCropStep)return;
 let startY,endY;
 if(layoutMode==='chrono'){
  // Move offscreen corners along the straight vertical run in whole dash periods.
  startY=shortenTimelineRun(a.y,top,bottom);
  endY=shortenTimelineRun(b.y,top,bottom);
 }else{
  if(b.x-a.x<=155)return;
  // Keep the original start of a dashed Bézier so its dash phase stays exact.
  startY=edge.type==='lineage'?Math.max(top,Math.min(bottom,a.y)):a.y;
  endY=Math.max(top,Math.min(bottom,b.y));
 }
 if(startY===edge.drawStartY&&endY===edge.drawEndY)return;
 if(edge.drawStartY===undefined&&startY===a.y&&endY===b.y)return;
 edge.drawStartY=startY;edge.drawEndY=endY;
 edge.d=layoutMode==='chrono'?edgePath({x:a.x,y:startY},{x:b.x,y:endY},edge.isSec):forwardTreePath(a,b,startY,endY);
 mountedEdges.get(edge.key)?.setAttribute('d',edge.d);
}
const chronoEraDefs=[[1951,1969,'早期计算与大型机'],[1970,1979,'UNIX 与分时时代'],[1980,1989,'个人计算机浪潮'],[1990,1999,'开源与桌面普及'],[2000,2009,'移动与虚拟化'],[2010,2026,'云原生与万物互联']];
function renderChronoRuler(){
 if(!chronoRulerEl||!chronoTrackEl)return;
 if(layoutMode!=='chrono'||!chronoMeta||!graphSize.width){chronoRulerEl.hidden=true;return;}
 chronoRulerEl.hidden=false;
 const {minYear,maxYear,pxPerYear,yearToX}=chronoMeta;
 const W=graphSize.width,s=cam.s;
 const stepPx=pxPerYear*s;
 const step=stepPx>=44?1:stepPx>=22?2:stepPx>=10?5:10;
 const rulerWidth=yearToX(maxYear+1);
 const key=`${minYear}|${maxYear}|${step}|${getLanguage()}`;
 if(rulerCache.key===key&&rulerCache.x===cam.x&&rulerCache.width===W&&rulerCache.drawScale===s)return;
 rulerCache.x=cam.x;rulerCache.width=W;rulerCache.drawScale=s;
 if(rulerCache.key!==key){
  const frag=document.createDocumentFragment();
  const bands=[];
  for(const [a,b,label] of chronoEraDefs){
   if(b<minYear||a>maxYear)continue;
   const el=document.createElement('span');el.className='chrono-ruler-band';
   const labelEl=document.createElement('span');labelEl.className='chrono-ruler-era';labelEl.textContent=t(label);
   el.appendChild(labelEl);frag.appendChild(el);
   bands.push({el,labelEl,start:Math.max(minYear,a),end:Math.min(maxYear,b)+1});
  }
  const ticksLayer=document.createElement('div');ticksLayer.className='chrono-ruler-ticks';
  for(let y=minYear;y<=maxYear;y++){
   const isDecade=y%10===0;
   if(!isDecade&&y!==minYear&&y!==maxYear&&(y-minYear)%step!==0)continue;
   const el=document.createElement('span');
   el.className=isDecade?'chrono-ruler-tick decade':'chrono-ruler-tick';
   el.textContent=String(y);
   ticksLayer.appendChild(el);
   el.style.left=(yearToX(y)/rulerWidth*100)+'%';
  }
  frag.appendChild(ticksLayer);
  chronoTrackEl.replaceChildren(frag);
  rulerCache.key=key;rulerCache.scale=-1;rulerCache.ticksLayer=ticksLayer;rulerCache.bands=bands;
 }
 if(Math.abs(rulerCache.scale-s)>1e-4){
  rulerCache.ticksLayer.style.width=(rulerWidth*s)+'px';
  rulerCache.scale=s;
 }
 rulerCache.ticksLayer.style.transform=`translate3d(${cam.x.toFixed(1)}px,0,0)`;
 for(const band of rulerCache.bands){
  const x1=yearToX(band.start)*s+cam.x,x2=yearToX(band.end)*s+cam.x;
  if(x2<0||x1>W){band.el.style.display='none';continue;}
  const left=Math.max(-2,x1),right=Math.min(W+2,x2),width=Math.max(0,right-left);
  band.el.style.display='';
  band.el.style.left=left.toFixed(1)+'px';
  band.el.style.width=width.toFixed(1)+'px';
  band.labelEl.hidden=width<=64;
 }
}
function visibleParents(s,visibleIds){
 if(overview)return overview.parents.get(s.id);
 if(branchRoot||activeFamily!=='all'||allExpanded)return directParents(s,visibleIds,year,!branchRoot||includeInfluence);
 const out=[];function walk(p,via=[],seen=new Set([s.id]),kind=p.type){if(seen.has(p.id)||!byId[p.id]||!edgeActive(p,s,year)||(branchRoot&&!includeInfluence&&p.type==='influence'))return;const type=kind==='influence'||p.type==='influence'?'influence':kind==='kernel'||p.type==='kernel'?'kernel':'lineage';if(visibleIds.has(p.id)){out.push({...p,type,via:[...(p.via||[]),...via]});return}const next=new Set([...seen,p.id]);for(const pp of (graphById[p.id]||byId[p.id]).parents||[])walk(pp,[p.id,...via],next,type)}for(const p of s.parents||[])walk(p);return out.filter((p,i)=>out.findIndex(x=>x.id===p.id&&x.type===p.type)===i)
}
let viewportCandidates=null,canvasPaint=null,canvasSettleTimer=0,fullTraceId=null;
let zoomPreview=false,suspendedSvg=false,lastViewportScale=null;
function syncOverviewActions(){
 const panel=$('#overview-actions');
 panel.hidden=!overview;
 if(!overview)return;
 const selectedSystem=byId[pinnedNodeId];
 const actions=panel.querySelector('.overview-selection');
 panel.querySelector('.overview-tip').hidden=!!selectedSystem;
 actions.hidden=!selectedSystem;
 if(selectedSystem){
  actions.querySelector('strong').textContent=graphAliases[selectedSystem.id]||selectedSystem.name;
  $('#overview-branch').hidden=!hasBranches(pinnedNodeId);
 }
}
function nodeLogo(s){
 const l=logos[s.id];
 return `<rect x="6" y="7" width="32" height="34" rx="8" fill="transparent"/>${l?`${l.needsLightPlate?'<rect class="node-logo-plate" x="9" y="11" width="26" height="26" rx="6"/>':''}<image class="node-logo" href="${esc(l.file)}" x="12" y="14" width="20" height="20" />`:`<rect class="node-monogram-ring" x="9" y="11" width="26" height="26" rx="7"/><text x="22" y="28" text-anchor="middle" class="node-initial">${esc(monogram(s))}</text>`}`;
}
function nodeMarkup(n){
 const s=n.s,c=n.color;
 const caption=n.caption??=graphLabel(s);
 const size=overview?(caption.label.length>9?14:16):caption.size;
 const isSel=selected===s.id||branchRoot===s.id||pinnedNodeId===s.id;
 const isAnc=branchSelection?.ancestors.has(s.id);
 const isTraced=traceActive&&tracedNodeIds.has(s.id);
 const kindTxt=getLanguage()==='en'?(s.kind.length>13?s.kind.slice(0,12)+'…':s.kind):(s.kind.length>5?s.kind.slice(0,4)+'…':s.kind);
 const subline=overview?s.year:`${s.year} · ${esc(kindTxt)}`;
 return `<g class="node-cluster${isTraced?' traced-node':''}" data-node-id="${esc(s.id)}" transform="translate(${n.x-74},${n.y-24})"><g class="node ${isSel?'selected':''} ${isAnc?'ancestor-node':''}" role="button" tabindex="0" data-system="${esc(s.id)}" aria-label="${esc(t(`${s.name}，${s.year}年，点击高亮关联线路`))}" style="--node-color:${c}"><rect class="node-bg" width="148" height="48" rx="9"/><rect class="node-accent-bar" x="1" y="9" width="2.5" height="30" rx="1.25" fill="${c}"/>${s.activity==='active'||s.activity==='inactive'?`<circle class="node-activity ${s.activity}" cx="139" cy="8" r="3"><title>${esc(t(s.activity==='active'?'活跃':'不活跃'))}</title></circle>`:''}<g class="node-logo-hit" data-preview-system="${esc(s.id)}">${nodeLogo(s)}</g><text class="node-label" x="41" y="23" style="font-size:${size}px">${esc(caption.label)}</text><text class="node-year" x="41" y="38">${subline}</text></g>${overview?'':(n.controls??=nodeControls(s))}</g>`;
}
function edgeMarkup(e){
 e.d??=edgePath(e.a,e.b,e.isSec);
 if(e.title==null){
  const via=e.parent.via||[],english=getLanguage()==='en';
  const route=via.length?(english?' · via ':' · 经由 ')+via.map(id=>byId[id].name).join(english?', ':'、'):'';
  e.title=`${byId[e.from].name} → ${byId[e.to].name} · ${relationNames[e.type]}${route}${e.parent.note?' · '+e.parent.note:''}`;
 }
 const isTraced=traceActive&&tracedEdgeKeys.has(e.key);
 return `<path class="edge ${esc(e.type)}${e.isSec?' secondary-edge':''}${isTraced?' traced':''}" data-key="${esc(e.key)}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" d="${e.d}" stroke="${e.color}" style="--edge-color:${e.color}"><title>${esc(e.title)}</title></path>${e.marker||''}`;
}
function parseSvgGroup(markup){
 const host=document.createElementNS(SVG_NS,'svg');
 host.innerHTML=markup;
 const frag=document.createDocumentFragment();
 while(host.firstChild)frag.appendChild(host.firstChild);
 return frag;
}
// Keep classes on elements shared by successive traces. Removing and restoring a
// shared class restarts its transition and invalidates the SVG subtree's styling.
function syncTraceClass(active,next,className){
 for(const el of active)if(!next.has(el)){
  el.classList.remove(className);
  active.delete(el);
 }
 for(const el of next)if(!active.has(el)){
  el.classList.add(className);
  active.add(el);
 }
}
const emptyTrace=new Set();
function showTraceClasses({nodes=emptyTrace,edges=emptyTrace,drops=emptyTrace,dimNodes=false,dimEdges=false,heavy=false}={}){
 worldEl.classList.toggle('has-node-trace',dimNodes);
 edgesContainer?.classList.toggle('has-trace',dimEdges);
 edgesContainer?.classList.toggle('heavy-trace',heavy);
 syncTraceClass(activeTracedNodes,nodes,'traced-node');
 syncTraceClass(activeTracedEdges,edges,'traced');
 syncTraceClass(activeTracedDrops,drops,'traced');
}
function mountedTraceElements(mounted,ids){
 const elements=new Set();
 if(ids.size>mounted.size){
  for(const [id,el] of mounted)if(ids.has(id))elements.add(el);
 }else{
  for(const id of ids){
   const el=mounted.get(id);
   if(el)elements.add(el);
  }
 }
 return elements;
}
function clearGraphTrace(){
 if(!traceActive&&!activeTracedNodes.size&&!activeTracedEdges.size&&!activeTracedDrops.size)return;
 fullTraceId=null;traceActive=false;tracedNodeIds.clear();tracedEdgeKeys.clear();
 showTraceClasses();
 if(canvasLodActive)drawLodCanvas();
}
function indexSceneEdges(){
 if(scene.inEdges)return;
 scene.inEdges=new Map();scene.outEdges=new Map();
 for(const edge of scene.edges){
  let incoming=scene.inEdges.get(edge.to),outgoing=scene.outEdges.get(edge.from);
  if(!incoming)scene.inEdges.set(edge.to,incoming=[]);
  if(!outgoing)scene.outEdges.set(edge.from,outgoing=[]);
  incoming.push(edge);outgoing.push(edge);
 }
}
function collectLineage(id){
 const nodes=new Set([id]),edges=new Set();
 const upSeen=new Set([id]),upQueue=[id];
 for(let i=0;i<upQueue.length;i++){
  const cur=upQueue[i];
  for(const e of scene.inEdges.get(cur)||[]){
   edges.add(e.key);nodes.add(e.from);
   if(!upSeen.has(e.from)){upSeen.add(e.from);upQueue.push(e.from);}
  }
 }
 const downSeen=new Set([id]),downQueue=[id];
 for(let i=0;i<downQueue.length;i++){
  const cur=downQueue[i];
  for(const e of scene.outEdges.get(cur)||[]){
   edges.add(e.key);nodes.add(e.to);
   if(!downSeen.has(e.to)){downSeen.add(e.to);downQueue.push(e.to);}
  }
 }
 return {nodes,edges};
}
function applyNodeTrace(id,{fullLineage=false,markSelected=false}={}){
 if(fullLineage&&fullTraceId===id&&traceActive){
  if(markSelected)mountedNodes.get(id)?.querySelector('.node')?.classList.add('selected');
  return;
 }
 if(!id||!scene.nodeMap.has(id)){clearGraphTrace();return;}
 indexSceneEdges();
 let edgeKeys,nodeIds;
 fullTraceId=fullLineage?id:null;
 if(fullLineage){
  const res=collectLineage(id);
  edgeKeys=res.edges;
  nodeIds=res.nodes;
 }else{
  edgeKeys=new Set();nodeIds=new Set([id]);
  for(const e of scene.inEdges.get(id)||[]){edgeKeys.add(e.key);nodeIds.add(e.from);}
  for(const e of scene.outEdges.get(id)||[]){edgeKeys.add(e.key);nodeIds.add(e.to);}
 }
 traceActive=true;tracedNodeIds=nodeIds;tracedEdgeKeys=edgeKeys;
 const dimNodes=scene.nodes.length>1;
 const nodes=dimNodes?mountedTraceElements(mountedNodes,nodeIds):new Set();
 const drops=new Set();
 if(dimNodes){
  for(const eid of eventsBySystem.get(id)||[]){
   const en=eventNodesById.get(eid);if(en)nodes.add(en);
   const dp=eventDropsById.get(eid);if(dp)drops.add(dp);
  }
 }
 showTraceClasses({nodes,edges:mountedTraceElements(mountedEdges,edgeKeys),drops,dimNodes,
  dimEdges:edgeKeys.size>0||fullLineage,heavy:edgeKeys.size>24});
 if(markSelected)mountedNodes.get(id)?.querySelector('.node')?.classList.add('selected');
 if(canvasLodActive)drawLodCanvas();
}
function setPinnedNode(id){
 const next=id&&id!==pinnedNodeId&&scene.nodeMap.has(id)?id:null;
 pinnedNodeId=next;
 $$('.node.selected').forEach(n=>{if(n.dataset.system!==selected&&n.dataset.system!==branchRoot)n.classList.remove('selected');});
 if(pinnedNodeId)applyNodeTrace(pinnedNodeId,{fullLineage:true,markSelected:true});
 else clearGraphTrace();
 syncOverviewActions();
}
// Keep a world-space margin around the viewport. Camera frames inside it only inspect nearby items.
// Filtering in scene order preserves SVG stacking, Canvas overpainting and topmost hit testing.
function getViewportCandidates(){
 const {x,y,s}=cam;
 const x1=-x/s,y1=-y/s,x2=(graphSize.width-x)/s,y2=(graphSize.height-y)/s;
 const margin=280/s;
 if(viewportCandidates&&x1-margin>=viewportCandidates.x1&&y1-margin>=viewportCandidates.y1&&
    x2+margin<=viewportCandidates.x2&&y2+margin<=viewportCandidates.y2)return viewportCandidates;
 const pad=560/s;
 const left=x1-pad,top=y1-pad,right=x2+pad,bottom=y2+pad;
 const intersects=item=>item.x2>=left&&item.x1<=right&&item.y2>=top&&item.y1<=bottom;
 viewportCandidates={x1:left,y1:top,x2:right,y2:bottom,
  nodes:scene.nodes.filter(intersects),edges:scene.edges.filter(intersects),
  lifespans:scene.lifespans.filter(l=>l.x2>=left&&l.x1<=right&&l.y>=top&&l.y<=bottom)
 };
 return viewportCandidates;
}
function scheduleViewportSettle(){
 clearTimeout(canvasSettleTimer);
 canvasSettleTimer=setTimeout(()=>{
  const restoreSvg=zoomPreview;
  zoomPreview=false;
  if(!scene.virtual||!isMapView())return;
  if(restoreSvg)syncVirtualViewport(true);
  else if(canvasLodActive&&canvasPaint&&cam.s!==canvasPaint.s)drawLodCanvas();
 },70);
}
function drawLodCanvas(force=true){
 if(!lodCanvasEl||!canvasLodActive||!graphSize.width||!graphSize.height)return;
 const dpr=Math.min(2,window.devicePixelRatio||1);
 const W=Math.round(graphSize.width),H=Math.round(graphSize.height);
 // Reuse the overscanned raster while it still covers the viewport and uses the same labels.
 // Redraw at native resolution after the last zoom frame or immediately for theme/trace changes.
 const pad=96;
 if(!force&&canvasPaint&&canvasPaint.W===W&&canvasPaint.H===H&&canvasPaint.dpr===dpr){
  const ratio=cam.s/canvasPaint.s;
  const x=cam.x-(canvasPaint.x+pad)*ratio,y=cam.y-(canvasPaint.y+pad)*ratio;
  const covers=x<=0&&y<=0&&x+(W+2*pad)*ratio>=W&&y+(H+2*pad)*ratio>=H;
  if(covers&&ratio>=.83&&ratio<=1.2&&(cam.s>=.24)===(canvasPaint.s>=.24)){
   lodCanvasEl.style.transform=`translate3d(${x}px,${y}px,0) scale(${ratio})`;
   if(ratio!==1&&!zoomPreview)scheduleViewportSettle();
   return;
  }
 }
 if(!zoomPreview)clearTimeout(canvasSettleTimer);
 const cssW=W+pad*2,cssH=H+pad*2;
 if(lodCanvasEl.width!==Math.round(cssW*dpr)||lodCanvasEl.height!==Math.round(cssH*dpr)){
  lodCanvasEl.width=Math.round(cssW*dpr);lodCanvasEl.height=Math.round(cssH*dpr);
 }
 lodCanvasEl.style.width=cssW+'px';lodCanvasEl.style.height=cssH+'px';
 lodCanvasEl.style.transformOrigin='0 0';
 lodCanvasEl.style.transform=`translate3d(${-pad}px,${-pad}px,0)`;
 canvasPaint={x:cam.x,y:cam.y,s:cam.s,W,H,dpr};
 const candidates=getViewportCandidates();
 const ctx=lodCanvasEl.getContext('2d');
 if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.clearRect(0,0,cssW,cssH);
 ctx.save();
 ctx.translate(cam.x+pad,cam.y+pad);
 ctx.scale(cam.s,cam.s);
 const vx1=(-cam.x-pad-180)/cam.s,vy1=(-cam.y-pad-180)/cam.s,vx2=(W-cam.x+pad+180)/cam.s,vy2=(H-cam.y+pad+180)/cam.s;
 const isLight=document.documentElement.getAttribute('data-theme')==='light';
 const cardFill=isLight?'#ffffff':'#171a21';
 const selFill=isLight?'#eaf4f0':'#152c26';
 const labelFill=isLight?'#181a1f':'#f1f3f6';
 const accentColor=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#f08724';
 const invS=1/Math.max(cam.s,0.08);
 // Draw edges cleanly in one fast pass (untraced first, traced on top).
 ctx.lineCap='round';
 const tracedToDraw=[];
 for(const e of candidates.edges){
  if(e.x2<vx1||e.x1>vx2||e.y2<vy1||e.y1>vy2)continue;
  if(traceActive&&tracedEdgeKeys.has(e.key)){tracedToDraw.push(e);continue;}
  ctx.globalAlpha=traceActive?0.07:(e.isSec||e.type==='influence'?0.18:0.46);
  ctx.strokeStyle=e.color;
  ctx.lineWidth=Math.max(1.1,1.35*invS*0.35);
  ctx.beginPath();
  ctx.moveTo(e.a.x+74,e.a.y);
  if(layoutMode==='chrono'){
   const midX=Math.min(e.b.x-88,e.a.x+106);
   ctx.lineTo(midX,e.a.y);ctx.lineTo(midX,e.b.y);ctx.lineTo(e.b.x-74,e.b.y);
  }else{
   const dx=(e.b.x-e.a.x)*0.38;
   ctx.bezierCurveTo(e.a.x+74+dx,e.a.y,e.b.x-74-dx,e.b.y,e.b.x-74,e.b.y);
  }
  ctx.stroke();
 }
 if(tracedToDraw.length){
  ctx.globalAlpha=1;
  ctx.lineWidth=Math.max(2.2,2.2*invS*0.45);
  for(const e of tracedToDraw){
   ctx.strokeStyle=e.color;
   ctx.beginPath();
   ctx.moveTo(e.a.x+74,e.a.y);
   if(layoutMode==='chrono'){
    const midX=Math.min(e.b.x-88,e.a.x+106);
    ctx.lineTo(midX,e.a.y);ctx.lineTo(midX,e.b.y);ctx.lineTo(e.b.x-74,e.b.y);
   }else{
    const dx=(e.b.x-e.a.x)*0.38;
    ctx.bezierCurveTo(e.a.x+74+dx,e.a.y,e.b.x-74-dx,e.b.y,e.b.x-74,e.b.y);
   }
   ctx.stroke();
  }
 }
 // Draw chrono lifespans if present.
 if(layoutMode==='chrono'&&scene.lifespans.length){
  ctx.lineWidth=3;
  for(const l of candidates.lifespans){
   if(l.x2<vx1||l.x1>vx2||l.y<vy1||l.y>vy2)continue;
   ctx.globalAlpha=traceActive&&!tracedNodeIds.has(l.id)?0.12:0.42;
   ctx.strokeStyle=l.color;
   ctx.beginPath();ctx.moveTo(l.x1,l.y);ctx.lineTo(l.x2,l.y);ctx.stroke();
  }
 }
 // Draw nodes as crisp tactical plates; enforce minimum screen size at extreme zoom-out.
 const showLabels=cam.s>=0.24;
 const minW=Math.max(148,5/Math.max(cam.s,0.02)),minH=Math.max(48,2.5/Math.max(cam.s,0.02));
 if(showLabels)ctx.font='600 13px sans-serif';
 for(const n of candidates.nodes){
  if(n.x2<vx1||n.x1>vx2||n.y2<vy1||n.y1>vy2)continue;
  const isSel=n.id===selected||n.id===branchRoot||n.id===pinnedNodeId;
  const dim=traceActive&&!tracedNodeIds.has(n.id);
  ctx.globalAlpha=dim?0.24:1;
  const nx=n.x-74,ny=n.y-24;
  ctx.fillStyle=isSel?selFill:cardFill;
  ctx.fillRect(nx,ny,minW,minH);
  ctx.fillStyle=n.color;
  ctx.fillRect(nx,ny,Math.max(4,2/Math.max(cam.s,0.02)),minH);
  ctx.strokeStyle=isSel?accentColor:n.color;
  ctx.lineWidth=isSel?Math.max(2,2*invS*0.4):Math.max(1.1,1.2*invS*0.35);
  ctx.strokeRect(nx,ny,minW,minH);
  if(showLabels){
   ctx.fillStyle=labelFill;
   ctx.fillText((n.caption??=graphLabel(n.s)).label,nx+14,ny+29,126);
  }
 }
 ctx.restore();
}
function hitTestSceneNode(wx,wy){
 const nodes=getViewportCandidates().nodes;
 for(let i=nodes.length-1;i>=0;i--){
  const n=nodes[i];
  if(wx>=n.x-74&&wx<=n.x+74&&wy>=n.y-24&&wy<=n.y+24)return n;
 }
 return null;
}
function syncVirtualViewport(force=false){
 if(!scene.virtual||!nodesLayerEl||!edgesContainer||!graphSize.width||!graphSize.height)return;
 const W=graphSize.width,H=graphSize.height,s=cam.s;
 const candidates=getViewportCandidates();
 // A fixed 260px buffer can hold more cards outside a distant viewport than inside it.
 const pad=(s<.36?92:compactTouchTree()?160:260)/Math.max(s,0.08);
 const vx1=-cam.x/s-pad,vy1=-cam.y/s-pad,vx2=(W-cam.x)/s+pad,vy2=(H-cam.y)/s+pad;
 // Quick count of nodes inside the actual screen viewport (without buffer) to pick SVG vs Canvas Far-LOD.
 const sx1=-cam.x/s-80/s,sy1=-cam.y/s-80/s,sx2=(W-cam.x)/s+80/s,sy2=(H-cam.y)/s+80/s;
 let onScreenCount=0;
 const focusedId=document.activeElement?.closest?.('.node-cluster')?.dataset?.nodeId||null;
 const scaleChanged=lastViewportScale!=null&&Math.abs(s-lastViewportScale)>1e-6;
 lastViewportScale=s;
 const canPreview=!force&&!graphSvgEl.contains(document.activeElement)&&s<.36&&(scaleChanged||zoomPreview);
 // A phone often fits only a few dozen cards even at a very low zoom.
 // Avoid hiding and rebuilding the SVG for a short dip into this range.
 const countLimit=canPreview?(compactTouchTree()?64:32):CANVAS_LOD_VISIBLE_LIMIT;
 if(candidates.nodes.length>countLimit)for(const n of candidates.nodes){
  if(n.x2>=sx1&&n.x1<=sx2&&n.y2>=sy1&&n.y1<=sy2&&++onScreenCount>CANVAS_LOD_VISIBLE_LIMIT)break;
 }
 const regularCanvas=onScreenCount>CANVAS_LOD_VISIBLE_LIMIT;
 zoomPreview=canPreview&&onScreenCount>countLimit;
 if(zoomPreview&&scaleChanged)scheduleViewportSettle();
 const wantCanvasLod=regularCanvas||zoomPreview;
 if(wantCanvasLod){
  if(!canvasLodActive){
   canvasLodActive=true;canvasPaint=null;
   if(lodCanvasEl)lodCanvasEl.hidden=false;
   suspendedSvg=zoomPreview&&!regularCanvas;
   if(suspendedSvg){
    // Keep existing cards for the settled view and avoid repainting all their SVG details mid-zoom.
    nodesLayerEl.style.display='none';edgesContainer.style.display='none';
    if(lifespansLayerEl)lifespansLayerEl.style.display='none';
   }else{
    if(!focusedId){nodesLayerEl.replaceChildren();mountedNodes.clear();}
    // Bridge labels are independent keyboard controls, even when their surrounding edges are rasterized.
    if(edgesContainer.childElementCount===mountedEdges.size)edgesContainer.replaceChildren();
    else for(const edge of mountedEdges.values())edge.remove();
    lifespansLayerEl?.replaceChildren();
    mountedEdges.clear();mountedLifespans.clear();activeTracedEdges.clear();
    for(const el of activeTracedNodes)if(!el.isConnected)activeTracedNodes.delete(el);
   }
  }
  if(!suspendedSvg){
   // A focused card keeps its keyboard actions when crossing into the dense Canvas overview.
   for(const [id,el] of mountedNodes){
    if(id!==focusedId){el.remove();mountedNodes.delete(id);activeTracedNodes.delete(el);}
   }
  }
  drawLodCanvas(force);
  return;
 }
 if(canvasLodActive){
  canvasLodActive=false;
  if(suspendedSvg){
   nodesLayerEl.style.display='';edgesContainer.style.display='';
   if(lifespansLayerEl)lifespansLayerEl.style.display='';
   suspendedSvg=false;
  }
  if(lodCanvasEl)lodCanvasEl.hidden=true;
  force=true;
 }
 // Skip DOM diffing while camera remains comfortably inside the previously mounted buffer region.
 const guard=pad*.20;
 if(!force&&mountedBounds&&s<=mountedBounds.s*1.25&&-cam.x/s-guard>=mountedBounds.x1&&-cam.y/s-guard>=mountedBounds.y1&&
    (W-cam.x)/s+guard<=mountedBounds.x2&&(H-cam.y)/s+guard<=mountedBounds.y2)return;
 mountedBounds={s,x1:vx1,y1:vy1,x2:vx2,y2:vy2};
 const wantNodes=new Set();
 const addNodesHtml=[];
 function retainNode(n){
  if(!n||wantNodes.has(n.id))return;
  wantNodes.add(n.id);
  if(!mountedNodes.has(n.id))addNodesHtml.push(nodeMarkup(n));
 }
 for(const n of candidates.nodes){
  if(n.x2>=vx1&&n.x1<=vx2&&n.y2>=vy1&&n.y1<=vy2)retainNode(n);
 }
 retainNode(scene.nodeMap.get(pinnedNodeId));
 retainNode(scene.nodeMap.get(focusedId));
 for(const [id,el] of mountedNodes){
  if(!wantNodes.has(id)){el.remove();mountedNodes.delete(id);activeTracedNodes.delete(el);}
 }
 if(addNodesHtml.length){
  const frag=parseSvgGroup(addNodesHtml.join(''));
  for(const el of [...frag.children]){
   const id=el.dataset.nodeId;
   mountedNodes.set(id,el);
   if(traceActive&&tracedNodeIds.has(id))activeTracedNodes.add(el);
  }
  nodesLayerEl.appendChild(frag);
 }
 // Keep the clipped endpoints outside the mounted buffer; only re-cut curves across broad Y bands.
 const top=layoutMode==='chrono'?vy1-40:Math.floor((vy1-40)/256)*256;
 const bottom=layoutMode==='chrono'?vy2+40:Math.ceil((vy2+40)/256)*256;
 const wantEdges=new Set();
 const addEdgesHtml=[];
 for(const e of candidates.edges){
  if(e.x2<vx1||e.x1>vx2||e.y2<vy1||e.y1>vy2)continue;
  cropMountedEdge(e,top,bottom);
  wantEdges.add(e.key);
  if(!mountedEdges.has(e.key))addEdgesHtml.push(edgeMarkup(e));
 }
 for(const [k,el] of mountedEdges){
  if(!wantEdges.has(k)){el.remove();mountedEdges.delete(k);activeTracedEdges.delete(el);}
 }
 if(addEdgesHtml.length){
  const frag=parseSvgGroup(addEdgesHtml.join(''));
  for(const el of [...frag.children]){
   const k=el.dataset.key;
   mountedEdges.set(k,el);
   if(traceActive&&tracedEdgeKeys.has(k))activeTracedEdges.add(el);
  }
  edgesContainer.appendChild(frag);
 }
 if(lifespansLayerEl&&scene.lifespans.length){
  const wantLife=new Set();
  const addLifeHtml=[];
  for(const l of candidates.lifespans){
   if(l.x2<vx1||l.x1>vx2||l.y<vy1||l.y>vy2)continue;
   wantLife.add(l.id);
   if(!mountedLifespans.has(l.id))addLifeHtml.push(`<g data-life="${esc(l.id)}"><line class="chrono-lifespan-bar" x1="${l.x1}" y1="${l.y}" x2="${l.x2}" y2="${l.y}" stroke="${l.color}" stroke-width="3"/><line class="chrono-lifespan-end" x1="${l.x2}" y1="${l.y-5}" x2="${l.x2}" y2="${l.y+5}" stroke="${l.color}" stroke-width="2"/></g>`);
  }
  for(const [id,el] of mountedLifespans){
   if(!wantLife.has(id)){el.remove();mountedLifespans.delete(id);}
  }
  if(addLifeHtml.length){
   const frag=parseSvgGroup(addLifeHtml.join(''));
   for(const el of [...frag.children])mountedLifespans.set(el.dataset.life,el);
   lifespansLayerEl.appendChild(frag);
  }
 }
 nodesById=mountedNodes;
}
function renderGraph(refit=true,options={}){
 clearGestureRect();
 systemPreview?.hide();stopGraphMotion();
 const oldPositions=positions,oldCam={...cam},previous=scene;
 for(const animation of graphAnimations)animation.cancel();
 graphAnimations.clear();
 const fullTree=allExpanded&&layoutMode==='tree'&&activeFamily==='all'&&statusFilter==='all'&&
  !branchRoot&&!expandedNodes.size&&!collapsedNodes.size?fullTreeFor(graphSystems):null;
 const list=getGraphNodes(fullTree);
 // Layout and edge rendering must use the same visible (possibly bridged) parents.
 const layoutNodes=fullTree?.nodes??list.map(s=>({
  id:s.id,name:s.name,family:s.family,year:s.year,endYear:s.endYear,parents:visibleParents(s,visibleGraphIds)
 }));
 layout(layoutNodes,fullTree);
 readDisclosure=null;

 // Build pure-JS scene index once for fast lineage tracing, viewport culling, and Canvas Far-LOD.
 const isVirtual=list.length>VIRTUAL_THRESHOLD||(!overview&&!!branchRoot&&compactTouchTree()&&list.length>24);
 const sNodes=[],sNodeMap=new Map(),sEdges=[],sLifespans=[];
 for(const s of list){
  const p=positions[s.id];if(!p)continue;
  const c=families[s.family]?.color||'#aaa';
  const item={id:s.id,s,x:p.x,y:p.y,x1:p.x-80,y1:p.y-28,x2:p.x+135,y2:p.y+30,color:c,caption:null};
  sNodes.push(item);sNodeMap.set(s.id,item);
 }
 let bridgeHtml='';
 for(const s of layoutNodes){
  const primaryId=chronoMeta?.primaryParent?.get(s.id);
  for(const p of s.parents){
   const a=positions[p.id],b=positions[s.id];if(!a||!b)continue;
   const isSec=layoutMode==='chrono'&&primaryId&&p.id!==primaryId;
   const ec=families[s.family]?.color||'#aaa';
   const key=`${p.id}>${s.id}|${p.type}`;
   const edgeObj={key,from:p.id,to:s.id,type:p.type,isSec,d:null,a,b,x1:Math.min(a.x,b.x)-90,y1:Math.min(a.y,b.y)-40,x2:Math.max(a.x,b.x)+90,y2:Math.max(a.y,b.y)+40,color:ec,parent:p,title:null};
   sEdges.push(edgeObj);
   if(overview){
    const link=overviewLink(a,b,!!overview.group);
    edgeObj.d=link.d;
    if(p.via?.length){
     const label=`${byId[p.id].name} → ${s.name} · ${t('中间版本')} (${p.via.length})`;
     edgeObj.marker=`<g class="bridge-label overview-bridge" data-path-index="${sEdges.length-1}" role="button" aria-haspopup="dialog" tabindex="0" aria-label="${esc(label)}" transform="translate(${link.x} ${link.y})"><title>${esc(label)}</title><circle r="16" fill="transparent"/><circle class="via-disc" r="10"/><path d="M-4 0h.1M0 0h.1M4 0h.1"/></g>`;
    }
   }else if(p.via?.length&&layoutMode!=='chrono')bridgeHtml+=`<text class="bridge-label" data-branch="${esc(p.id)}" data-expand-all="true" data-influence="${p.type==='influence'}" role="button" tabindex="0" aria-label="${esc(t(`展开 ${byId[p.id].name} 的中间分支`))}" x="${(a.x+b.x)/2}" y="${(a.y+b.y)/2-8}" text-anchor="middle">${esc(t(`经 ${p.via.length} 个中间节点`))}</text>`;
  }
 }
 if(layoutMode==='chrono'&&chronoMeta){
  for(const s of list){
   if(!s.endYear||s.endYear<=s.year)continue;
   const p=positions[s.id];if(!p)continue;
   const x1=p.x+74,x2=chronoMeta.yearToX(Math.min(s.endYear,year));
   if(x2<=x1+4)continue;
   sLifespans.push({id:s.id,x1,x2,y:p.y+19,color:families[s.family]?.color||'#aaa'});
  }
 }
 scene={virtual:isVirtual,nodes:sNodes,nodeMap:sNodeMap,edges:sEdges,lifespans:sLifespans,inEdges:null,outEdges:null};
 clearTimeout(canvasSettleTimer);
 canvasLodActive=false;suspendedSvg=false;zoomPreview=false;lastViewportScale=null;
 mountedBounds=null;viewportCandidates=null;canvasPaint=null;fullTraceId=null;
 traceActive=false;tracedNodeIds.clear();tracedEdgeKeys.clear();
 if(lodCanvasEl)lodCanvasEl.hidden=true;

 // A local disclosure can cross the virtualization threshold. Reuse cards
 // in either direction unless the old SVG was suspended for a canvas preview.
 const patch=options.anchor&&layoutMode==='tree'&&!bridgeHtml&&
  !nodesLayerEl.style.display&&!edgesContainer.querySelector('.bridge-label');
 let html='';
 if(layoutMode==='chrono'&&chronoMeta){
  const {minYear,maxYear,yearToX,visibleEvents,eventPositions,eventBandHeight}=chronoMeta;
  const eraDefs=[[1951,1969],[1970,1979],[1980,1989],[1990,1999],[2000,2009],[2010,2026]];
  html+='<g class="chrono-backdrop" aria-hidden="true">';
  const bgTop=-2400,bgHeight=graphH+4800;
  eraDefs.forEach(([a,b],idx)=>{
   if(idx%2===0||b<minYear||a>maxYear)return;
   const x1=yearToX(Math.max(minYear,a)),x2=yearToX(Math.min(maxYear,b)+1);
   html+=`<rect class="chrono-era-shade" x="${x1}" y="${bgTop}" width="${Math.max(0,x2-x1)}" height="${bgHeight}"/>`;
  });
  for(let y=minYear;y<=maxYear+1;y++){
   const x=yearToX(y);
   const cls=y%10===0?' decade':y%5===0?' five':'';
   html+=`<line class="chrono-grid-line${cls}" x1="${x}" y1="${bgTop}" x2="${x}" y2="${bgTop+bgHeight}"/>`;
  }
  if(visibleEvents.length){const b=chronoBounds();html+=`<rect class="chrono-event-band-bg" x="${b.left}" y="42" width="${b.width}" height="${Math.max(0,eventBandHeight-42)}"/>`;}
  for(const e of visibleEvents){
   const ep=eventPositions[e.id];if(!ep)continue;
   html+=`<line class="chrono-event-drop" data-event-drop="${esc(e.id)}" x1="${ep.x}" y1="${ep.y+28}" x2="${ep.x}" y2="${bgTop+bgHeight}"/>`;
  }
  html+='</g>';
 }

 if(!patch)html+=`<g class="edges${layoutMode==='chrono'?' chrono-edges':''}">${isVirtual?'':sEdges.map(edgeMarkup).join('')}${bridgeHtml}</g>`;
 if(layoutMode==='chrono'&&chronoMeta){
  html+=`<g class="chrono-lifespans" aria-hidden="true">${isVirtual?'':sLifespans.map(l=>`<line class="chrono-lifespan-bar" x1="${l.x1}" y1="${l.y}" x2="${l.x2}" y2="${l.y}" stroke="${l.color}" stroke-width="3"/><line class="chrono-lifespan-end" x1="${l.x2}" y1="${l.y-5}" x2="${l.x2}" y2="${l.y+5}" stroke="${l.color}" stroke-width="2"/>`).join('')}</g>`;
  if(chronoMeta.visibleEvents.length){
   const clipEv=txt=>{const w=t=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>127?1:.55),0);if(w(txt)<=13.2)return txt;let out='';for(const ch of txt){if(w(out+ch)>12.2)break;out+=ch;}return out+'…';};
   html+='<g class="chrono-events">'+chronoMeta.visibleEvents.map(e=>{
    const ep=chronoMeta.eventPositions[e.id];if(!ep)return '';
    return `<g class="chrono-event-node" data-event="${esc(e.id)}" role="button" tabindex="0" aria-label="${esc(t(`${e.year} 年，${e.title}，查看事件`))}" transform="translate(${ep.x},${ep.y})"><rect class="chrono-event-rect" width="${ep.width}" height="28" rx="7"/><path class="chrono-event-diamond" d="M11,10 l4,4 -4,4 -4,-4 Z"/><text class="chrono-event-title" x="21" y="18">${esc(clipEv(e.title))}</text></g>`;
   }).join('')+'</g>';
  }
 }
 if(branchRoot&&list.length&&layoutMode!=='chrono'){const ranks=[...new Set(graphRanks.values())].sort((a,b)=>a-b);for(const rank of ranks)html+=`<text class="generation-label" x="${115+rank*240}" y="32" text-anchor="middle">${esc(t(rank===0?'起点 / 来源':`分支层级 ${rank}`))}</text>`;}
 const graphContent=worldEl;
 let exitingNodes=[];
 if(patch){
  exitingNodes=patchTree(previous,html);
 }else{
  html+=`<g class="nodes-layer">${isVirtual?'':sNodes.map(nodeMarkup).join('')}</g>`;
  graphContent.classList.remove('has-node-trace');graphContent.innerHTML=html;
  edgesContainer=graphContent.querySelector('.edges');
  nodesLayerEl=graphContent.querySelector('.nodes-layer');
  lifespansLayerEl=graphContent.querySelector('.chrono-lifespans');
  mountedNodes=new Map();mountedEdges=new Map();mountedLifespans=new Map();
  if(!isVirtual){
   for(const cluster of nodesLayerEl.children)mountedNodes.set(cluster.dataset.nodeId,cluster);
   for(const edge of edgesContainer.querySelectorAll('.edge'))mountedEdges.set(edge.dataset.key,edge);
  }
 }
 eventNodesById=new Map();eventDropsById=new Map();eventsBySystem=new Map();systemsByEvent=new Map();
 activeTracedEdges=new Set();activeTracedNodes=new Set();activeTracedDrops=new Set();
 nodesById=mountedNodes;
 for(const evNode of graphContent.querySelectorAll('.chrono-event-node'))eventNodesById.set(evNode.dataset.event,evNode);
 for(const drop of graphContent.querySelectorAll('.chrono-event-drop'))eventDropsById.set(drop.dataset.eventDrop,drop);
 if(layoutMode==='chrono'&&chronoMeta){
  for(const e of chronoMeta.visibleEvents){
   const rel=(e.related||[]).filter(id=>sNodeMap.has(id));
   if(!rel.length)continue;
   systemsByEvent.set(e.id,new Set(rel));
   for(const sid of rel){if(!eventsBySystem.has(sid))eventsBySystem.set(sid,new Set());eventsBySystem.get(sid).add(e.id);}
  }
 }
 if(pinnedNodeId){if(sNodeMap.has(pinnedNodeId))applyNodeTrace(pinnedNodeId,{fullLineage:true,markSelected:true});else pinnedNodeId=null;}
 const anchored=options.anchor&&oldPositions[options.anchor]&&positions[options.anchor];
 if(anchored)animateDisclosure(oldPositions,oldCam,options.anchor,exitingNodes,options.action);
 else if(options.highlightNew&&!isVirtual){if(!reduceMotion()&&isMapView()){for(const [id,cluster]of mountedNodes){if(!oldPositions[id]){const inner=cluster.querySelector('.node');if(inner){inner.style.transformOrigin='74px 24px';inner.animate([{opacity:0,transform:'scale(.9)'},{opacity:1,transform:'scale(1)'}],{duration:300,easing:motionEase});}else cluster.animate([{opacity:0},{opacity:1}],{duration:240,easing:'ease-out'});}}}}
 else if(!options.silent&&!reduceMotion()&&!isVirtual&&isMapView())playGraphAnimation(graphContent,[{opacity:.15},{opacity:1}],{duration:240,easing:'ease-out'});

 $('#visible-count').textContent=overview?`${list.length} / ${systems.length.toLocaleString('en-US')}`:`${list.length} NODES`;
 $('#map-title').textContent=overview?t('精选谱系'):branchRoot?`${byId[branchRoot].name} 的分支`:activeFamily==='all'?(layoutMode==='chrono'?'操作系统谱系时间轴':'操作系统的生命之树'):families[activeFamily].name;const captionWrap=$('.map-caption');if(captionWrap)captionWrap.hidden=list.length>0;if(!list.length)$('#map-caption').textContent=t('没有符合当前筛选的系统');const famTotal=activeFamily==='all'?0:(familyCounts[activeFamily]||0);const famHasHidden=activeFamily!=='all'&&((layoutMode==='chrono'&&famTotal>34)||(linuxPanorama&&activeFamily==='linux'&&famTotal>120)||allExpanded);$('#expand-map').textContent=allExpanded?'返回主干视图':'展开全部系统';$('#expand-map').hidden=!!branchRoot||(activeFamily==='all'&&statusFilter!=='all')||(activeFamily!=='all'&&!famHasHidden);$('#show-events').closest('.switch-label').hidden=layoutMode!=='chrono';$('#branch-context').hidden=!branchRoot;if(branchRoot){$('#branch-heading').textContent=byId[branchRoot].name;$('#branch-summary').textContent=`${branchSelection.total} 个可追踪后继 · 当前显示 ${Math.max(0,list.length-branchSelection.ancestors.size-(list.length?1:0))} 个 · 来源节点以淡色标示`;}
 renderMinimap();syncLayoutModeUI();renderChronoRuler();syncOverviewActions();
 if(refit)requestAnimationFrame(()=>{
  fitGraph(false,true);
  // The branch toolbar may have pushed the tree below the fold on a phone.
  if(options.revealBranch&&branchRoot&&isMapView()&&compactTouchTree()&&!document.documentElement.dataset.atlasFullscreen){
   vp.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
 });
 else if(isVirtual&&!anchored)syncVirtualViewport(true);
}
function chronoBounds(){
 if(layoutMode!=='chrono'||!chronoMeta)return null;
 const left=chronoMeta.yearToX(chronoMeta.minYear)-24;
 const right=Math.max(chronoMeta.yearToX(chronoMeta.maxYear+1)+24,graphW);
 return {left,right,width:Math.max(1,right-left)};
}
function minGraphScale(){
 const b=chronoBounds();
 if(!b||!graphSize.width)return .12;
 return Math.max(.12,Math.min(1,graphSize.width/b.width));
}
function clampCam(c){
 const b=chronoBounds();
 if(!b||!graphSize.width||!graphSize.height)return c;
 const W=graphSize.width,H=graphSize.height;
 c.s=Math.max(minGraphScale(),Math.min(2.8,c.s));
 const s=c.s;
 const minX=W-b.right*s,maxX=-b.left*s;
 if(minX<=maxX)c.x=Math.max(minX,Math.min(maxX,c.x));
 else c.x=(W-(b.left+b.right)*s)/2;
 const maxY=44-42*s;
 const minY=Math.min(maxY,H-16-graphH*s);
 c.y=Math.max(minY,Math.min(maxY,c.y));
 return c;
}
// Keep the grid and controls stationary. Moving the SVG viewport as one layer
// avoids laying out the descendants of #world on every pointer update.
function positionGraph(){
 graphSvgEl.style.transform=`translate3d(${cam.x}px,${cam.y}px,0) scale(${cam.s})`;
}
let zoomOutputTimer=0,lastZoomOutput=0;
function updateZoomOutput(){
 zoomOutputTimer=0;
 const text=Math.round(cam.s*100)+'%';
 if(text===lastZoomText)return;
 zoomValueEl.textContent=lastZoomText=text;
 lastZoomOutput=performance.now();
}
function transform(){
 systemPreview?.hide();clampCam(cam);
 if(overview?.group)vp.classList.toggle('fits-group',graphH*cam.s<=graphSize.height-87&&graphW*cam.s<=graphSize.width);
 positionGraph();
 const lod=cam.s>=.6?'full':cam.s>=.36?'mid':'far';
 if(lod!==lastLodMode&&graphSvgEl){graphSvgEl.setAttribute('data-lod',lod);lastLodMode=lod;}
 // Keep the live output readable without replacing its text every frame.
 if(Math.round(cam.s*100)+'%'!==lastZoomText){
  if(zoomOutputTimer)clearTimeout(zoomOutputTimer);
  if(performance.now()-lastZoomOutput>=64)updateZoomOutput();
  else zoomOutputTimer=setTimeout(updateZoomOutput,68);
 }
 if(scene.virtual)syncVirtualViewport(false);
 updateMinimap();if(chronoMeta)renderChronoRuler();
}
function animateCam(){
 clampCam(targetCam);
 if(frame)return;
 if(reduceMotion()){cam={...targetCam};transform();return;}
 let previous=performance.now();
 const tick=now=>{
  const dt=Math.min(50,Math.max(1,now-previous));previous=now;
  const blend=1-Math.exp(-dt/58);
  for(const key of ['x','y','s'])cam[key]+=(targetCam[key]-cam[key])*blend;
  // Stop once the residual movement is subpixel across the visible region.
  const ratio=targetCam.s/cam.s;
  const dx=targetCam.x-cam.x*ratio,dy=targetCam.y-cam.y*ratio;
  const error=Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dx+(ratio-1)*graphSize.width),Math.abs(dy+(ratio-1)*graphSize.height));
  if(error>.45&&isMapView())frame=requestAnimationFrame(tick);
  else{cam={...targetCam};frame=null;}
  transform();
 };
 frame=requestAnimationFrame(tick);
}
function fitGraph(showWhole=false,newScene=false){if(!isMapView())return;if(graphMomentum)cancelAnimationFrame(graphMomentum);graphMomentum=null;const r=$('#graph-viewport').getBoundingClientRect();if(!r.width)return;graphSize={width:r.width,height:r.height};if(layoutMode==='chrono'&&chronoMeta){const topOffset=44,b=chronoBounds();const fitW=r.width/b.width,fitH=(r.height-topOffset-16)/Math.max(1,graphH-42);if(!showWhole){const s=Math.max(minGraphScale(),Math.max(.76,Math.min(Math.max(fitW,fitH),.94)));const defaults={linux:'linux',bsd:'bsd',unix:'unix',windows:'windowsnt',apple:'nextstep',mobile:'android',early:'os360',embedded:'freertos',independent:'cpm'};const anchorId=branchRoot||defaults[activeFamily]||'unix';const anchor=positions[anchorId]||Object.values(positions)[0]||{x:160,y:160};const targetX=branchRoot?120:Math.min(r.width*.18,190);targetCam=clampCam({s,x:targetX-(anchor.x-74)*s,y:(r.height+topOffset)/2-anchor.y*s});}else{const s=Math.max(minGraphScale(),Math.min(fitW,fitH,1.02));const fitsX=b.width*s<=r.width;targetCam=clampCam({s,x:fitsX?(r.width-(b.left+b.right)*s)/2:-b.left*s,y:topOffset-42*s});}animateCam();return;}
 if(overview){
  // Leave a separate bottom row for the selection and zoom controls.
  const pad=overview.group?24:52;
  const s=Math.max(.12,Math.min((r.width-pad)/graphW,(r.height-88)/graphH,overview.group?1.12:1.32));
  const fit={s,x:(r.width-graphW*s)/2,y:(r.height-graphH*s)/2-22};
  if(showWhole){targetCam=fit;animateCam();}
  else{stopGraphMotion();cam=fit;targetCam={...cam};transform();}
  return;
 }
 let s=Math.min((r.width-45)/graphW,(r.height-75)/graphH,1.1);
 if(!showWhole){
  s=Math.max(.78,Math.min(s,1));
  const defaults={linux:'linux',bsd:'bsd',unix:'unix',windows:'windowsnt',apple:'nextstep',mobile:'android',early:'os360',embedded:'freertos',independent:'cpm'};
  const anchor=positions[branchRoot||defaults[activeFamily]]||Object.values(positions)[0]||{x:115,y:90};
  let rootX=Math.min(r.width*.28,200);
  if(branchRoot&&compactTouchTree()){
   // Include the first child column and its expansion targets on narrow phones.
   const left=74,right=240+128;
   s=Math.min(s,Math.max(.6,(r.width-12)/(left+right)));
   rootX=Math.min(rootX,(r.width-(right-left)*s)/2);
  }
  targetCam={s,x:branchRoot&&r.width>700?35:rootX-anchor.x*s,y:(r.width<600?170:r.height/2)-anchor.y*s};
 }else if(graphH>graphW*4){
  const fitW=Math.max(.18,Math.min((r.width-64)/graphW,.68));
  const anchor=positions[branchRoot]||Object.values(positions)[0]||{x:115,y:90};
  targetCam={s:fitW,x:(r.width-graphW*fitW)/2,y:Math.min(48,r.height/2-anchor.y*fitW)};
 }else targetCam={s,x:(r.width-graphW*s)/2,y:(r.height-graphH*s)/2+5};
 // A new tree has different coordinates. Start on its root instead of
 // flying past unrelated systems from the previous scene's camera position.
 if(newScene){cam={...targetCam};transform();}
 else animateCam();
}
function zoom(factor,px=graphSize.width/2,py=graphSize.height/2){
 if(graphMomentum)cancelAnimationFrame(graphMomentum);
 graphMomentum=null;
 const s=Math.max(minGraphScale(),Math.min(2.8,targetCam.s*factor)),ratio=s/targetCam.s;
 targetCam=clampCam({s,x:px-(px-targetCam.x)*ratio,y:py-(py-targetCam.y)*ratio});
 animateCam();
}
function setFamily(id){pinnedNodeId=null;resetDisclosure();branchRoot=null;allExpanded=false;activeFamily=id;history.replaceState(null,'',location.pathname+location.search);syncNavigation();renderGraph();}
function sourceHTML(items){return `<ul class="source-list">${(items||[]).map(x=>`<li><a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a></li>`).join('')}</ul>`}
function showDrawer(){systemPreview?.hide();closeBranchSearch(true);const detail=$('#detail'),backdrop=$('#drawer-backdrop');const opening=!detail.classList.contains('open');stopGraphMotion();clearTimeout(backdropTimer);backdropAnimation?.cancel();detail.inert=false;backdrop.style.pointerEvents='';backdrop.hidden=false;detail.classList.add('open');document.body.style.overflow='hidden';$('main').inert=true;$('.topbar').inert=true;detail.scrollTop=0;if(opening&&!reduceMotion())backdropAnimation=backdrop.animate([{opacity:0},{opacity:1}],{duration:260,easing:motionEase});enterSurface($('#detail-content'),opening?380:240);$('#detail-close').focus({preventScroll:true});}
function closeDetail(clearHash=true){const detail=$('#detail'),backdrop=$('#drawer-backdrop'),wasOpen=detail.classList.contains('open');detail.classList.remove('open');detail.inert=true;backdrop.style.pointerEvents='none';clearTimeout(backdropTimer);backdropAnimation?.cancel();if(wasOpen&&!reduceMotion()){backdropAnimation=backdrop.animate([{opacity:1},{opacity:0}],{duration:260,easing:'ease-out',fill:'forwards'});backdropTimer=setTimeout(()=>{if(!detail.classList.contains('open'))backdrop.hidden=true;},270);}else backdrop.hidden=true;document.body.style.overflow='';$('main').inert=false;$('.topbar').inert=false;selected=null;if(clearHash)history.replaceState(null,'',branchRoot?`#branch/${branchRoot}/${branchDepth}`:location.pathname+location.search);if(wasOpen&&lastFocus?.isConnected)lastFocus.focus({preventScroll:true});$$('.node.selected').forEach(n=>n.classList.remove('selected'));if(pinnedNodeId&&scene.nodeMap.has(pinnedNodeId))applyNodeTrace(pinnedNodeId,{fullLineage:true,markSelected:true});syncOverviewActions();}

function openSystem(id,push=true){
 const s=byId[id];if(!s)return;if(!$('#detail').classList.contains('open'))lastFocus=document.activeElement;selected=id;
 const f=families[s.family]||families.all;$('#detail').setAttribute('aria-label',s.name+' 详情');$('#detail').style.setProperty('--detail-color',f.color);$('#detail').style.setProperty('--card-color',f.color);
 const parents=(s.parents||[]).filter(p=>byId[p.id]);
 const seenChildren=new Set();const children=[];
 for(const {system:c,edge:p} of systemIndex?.children.get(id)||[]){if(seenChildren.has(c.id))continue;seenChildren.add(c.id);children.push({system:c,edge:p});}
 const related=events.filter(e=>e.related?.includes(id));
 const facts=[['起始年份',s.year],['维护状态',s.activity==='active'?'活跃':s.activity==='inactive'?'不活跃':''],['存续时间',s.endYear?`${s.year}–${s.endYear}${s.endMeaning?' · '+s.endMeaning:''}`:''],['诞生地区',s.origin],['开发者 / 社区',s.developer],['许可证 / 模式',s.license]];
 const renames=(s.renames||[]).map(r=>typeof r==='string'?r:[r.at||r.year,r.name].filter(Boolean).join(' · '));
 const website=safeUrl(s.website),hasWebsite=website!=='#',hasBranch=children.length>0;
 const branchBtn=hasBranch?`<button class="${hasWebsite?'subtle-button':'primary-button'}" data-branch="${esc(s.id)}">展开此分支</button>`:'';
 const panoramaBtn=!linuxPanorama&&LINUX_PANORAMA_ANCHORS.has(s.id)?`<button class="subtle-button" data-linux-panorama="on" data-panorama-branch="${esc(s.id)}">展开 Linux 全景 (+464)</button>`:'';
 const locateBtn=`<button class="${!hasWebsite&&!hasBranch?'primary-button':'subtle-button'}" data-locate="${esc(s.id)}">在谱系中定位</button>`;
 $('#detail-content').innerHTML=`${logoHTML(s,'detail-logo')}<div class="detail-kicker">${esc(f.name)} · ${esc(s.kind)}</div><h2>${esc(s.name)}</h2><p class="detail-subtitle">${esc(s.summary)}</p><dl class="detail-facts">${facts.filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${renames.length?`<div class="detail-renames"><span>历史名称</span><p>${renames.map(esc).join(' → ')}</p></div>`:''}<h3>它的故事</h3><p class="detail-body">${esc(s.description)}</p>${s.features?.length?`<ul class="feature-list">${s.features.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<div class="detail-actions">${hasWebsite?`<a class="primary-button" href="${esc(website)}" target="_blank" rel="noopener noreferrer">${esc(s.websiteLabel||'访问官方网站')}</a>`:''}${branchBtn}${panoramaBtn}${locateBtn}<button class="subtle-button" id="copy-link">复制链接</button></div>${parents.length?`<h3>从哪里来</h3>${parents.map(p=>`<button class="relation-button" data-system="${esc(p.id)}"><strong>${esc(byId[p.id].name)}</strong><small>${esc(relationNames[p.type]||p.type)}${p.note?' · '+esc(p.note):''}</small></button>`).join('')}`:''}${children.length?`<h3>延伸出的分支与关联</h3>${children.map(({system:c,edge:p})=>`<button class="relation-button" data-system="${esc(c.id)}"><strong>${esc(c.name)} <small>${c.year}</small></strong><small>${esc(relationNames[p.type])}${p.note?' · '+esc(p.note):''}</small></button>`).join('')}`:''}${related.length?`<h3>历史现场</h3>${related.map(e=>`<button class="relation-button" data-event="${esc(e.id)}"><strong>${e.year} · ${esc(e.title)}</strong><small>${esc(e.summary)}</small></button>`).join('')}`:''}${s.sources?.length?`<h3>继续阅读 · 参考资料</h3>${sourceHTML(s.sources)}`:''}`;
 localizeUI($('#detail-content'));if(push)history.pushState(null,'',`#system/${id}`);showDrawer();$$('.node').forEach(n=>n.classList.toggle('selected',n.dataset.system===id));
}
function openEvent(id,push=true){const e=eventById[id];if(!e)return;if(!$('#detail').classList.contains('open'))lastFocus=document.activeElement;selected=null;$('#detail').setAttribute('aria-label',e.title+' 事件详情');$('#detail').style.setProperty('--detail-color','#e5b869');$('#detail-content').innerHTML=`<div class="detail-logo">${icon('clock')}</div><div class="detail-kicker">${t('历史现场')} · ${esc(t(e.category))}</div><h2>${e.year}</h2><h2 style="font-size:27px;line-height:1.5">${esc(e.title)}</h2><p class="detail-subtitle">${esc(e.summary)}</p><div class="detail-body">${esc(e.description)}</div><h3>相关系统与项目</h3>${(e.related||[]).filter(id=>byId[id]).map(id=>`<button class="relation-button" data-system="${id}"><strong>${esc(byId[id].name)}</strong><small>${esc(byId[id].summary)}</small></button>`).join('')||'<p class="detail-body">这是一场影响整个计算生态的变革。</p>'}<h3>事件参考资料</h3>${sourceHTML(e.sources)}`;localizeUI($('#detail-content'));if(push)history.pushState(null,'',`#event/${id}`);showDrawer()}
function locate(id){pinnedNodeId=null;resetDisclosure();const s=byId[id];if(!s)return;if(!matchesActivity(s,statusFilter)){statusFilter='all';refreshGraphDataset();syncActivityControls();}branchRoot=null;allExpanded=false;closeDetail();activeFamily=s.family;if(!isMapView())setView('tree',{renderMap:false});syncNavigation();renderGraph(false);if(!positions[id]){allExpanded=true;renderGraph(false);}requestAnimationFrame(()=>{const p=positions[id],r=$('#graph-viewport').getBoundingClientRect();if(r.width&&r.height)graphSize={width:r.width,height:r.height};if(p){targetCam={s:1.15,x:r.width/2-p.x*1.15,y:r.height/2-p.y*1.15};animateCam();setPinnedNode(id);toast(t(`已定位 ${s.name}`));}});}
function getSystemSearch(s){if(s._search==null){const raw=s._raw||s,en=raw.en||{};const renames=(raw.renames||[]).map(r=>typeof r==='string'?r:r?.name||'').join(' ');s._search=[raw.name,(raw.aliases||[]).join(' '),raw.summary,raw.description,raw.developer,raw.origin,raw.kind,raw.family,renames,en.name,en.summary,en.description,en.developer,en.origin,en.kind].filter(Boolean).join(' ').toLowerCase();}return s._search;}
function getEventSearch(e){if(e._search==null){const raw=e._raw||e,en=raw.en||{};e._search=[raw.title,raw.summary,raw.description,raw.category,raw.year,en.title,en.summary,en.description,en.category].filter(Boolean).join(' ').toLowerCase();}return e._search;}
function searchable(s,q){return !q||getSystemSearch(s).includes(q);}
function eventSearchable(e,q){return !q||getEventSearch(e).includes(q);}
function animateDirectory(container,start=0){
 if(reduceMotion()||view!=='directory')return;
 const height=window.innerHeight,visible=[];
 for(let i=start;i<Math.min(start+16,container.childElementCount);i++){
  const card=container.children[i],r=card.getBoundingClientRect();
  if(r.top>=height)break;
  if(r.bottom>0)visible.push(card);
 }
 visible.forEach((card,i)=>card.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,delay:Math.min(i*18,110),easing:motionEase,fill:'backwards'}));
}
function directoryCardHTML(s){return `<button class="system-card" data-system="${esc(s.id)}" style="--card-color:${families[s.family]?.color||'#b5ef83'}"><div class="card-head">${logoHTML(s)}<span>${s.year}${s.endYear?`–${s.endYear}`:''}${s.activity==='active'||s.activity==='inactive'?` <i class="status-dot ${s.activity}" title="${esc(t(s.activity==='active'?'活跃':'不活跃'))}"></i>`:''}</span></div><h3>${esc(s.name)}</h3><span class="card-kind">${esc(s.kind)} · ${esc(families[s.family]?.name)}</span><p>${esc(s.summary)}</p>${s.origin||s.developer?`<div class="card-foot">${[s.origin,s.developer].filter(Boolean).map(esc).join(' · ')}</div>`:''}</button>`;}
function renderDirectory({append=false,animate=true}={}){
 directoryInput.cancel();
 const q=$('#directory-query').value.trim().toLowerCase(),sort=$('#directory-sort').value;
 const signature=[q,sort,directoryFamily].join('|');
 const changed=signature!==directorySignature;
 const dataChanged=directoryIndex!==systemIndex;
 if(!changed&&!dataChanged&&!append)return;
 if(changed)directoryLimit=60;
 // The system index changes with the dataset or language. Typing only filters the sorted list.
 if(dataChanged||sort!==directorySort){
  directoryIndex=systemIndex;
  directorySort=sort;
  directoryOrder=systems.slice().sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name):(a,b)=>a.year-b.year||a.name.localeCompare(b.name));
 }
 if(changed||dataChanged){
  directorySignature=signature;append=false;
  directoryList=directoryOrder.filter(s=>(directoryFamily==='all'||matchesFamily(s,directoryFamily))&&searchable(s,q));
 }
 const list=directoryList,container=$('#directory');
 if(append){
  const start=container.childElementCount;
  const chunk=list.slice(start,directoryLimit).map(directoryCardHTML).join('');
  if(chunk){
   container.insertAdjacentHTML('beforeend',chunk);
   animateDirectory(container,start);
  }
 }else{
  $('#directory-count').textContent=t(`找到 ${list.length} 个系统与项目`);
  for(const button of $$('[data-dir-family]'))button.classList.toggle('active',button.dataset.dirFamily===directoryFamily);
  container.innerHTML=list.slice(0,directoryLimit).map(directoryCardHTML).join('')||`<div class="empty-state">${esc(t('没有找到匹配的系统，试试其他名称或关键词。'))}</div>`;
  if(animate&&list.length)animateDirectory(container);
 }
 $('#directory-progress').textContent=list.length?t(`已显示 ${Math.min(directoryLimit,list.length)} / ${list.length}`):'';
 $('#directory-more').hidden=directoryLimit>=list.length;
}
$('#directory-more').onclick=()=>{directoryLimit+=60;renderDirectory({append:true});};
function searchRank(s,q){const name=s.name.toLowerCase();if(name===q)return 0;if((s.aliases||[]).some(a=>String(a).toLowerCase()===q))return 1;if(name.startsWith(q))return 2;if(name.includes(q))return 3;return 4;}
function rankedSystems(query,limit,preferBranches=false){
 const matches=[];
 for(const system of systems){
  if(!searchable(system,query))continue;
  matches.push({system,rank:searchRank(system,query),branch:preferBranches&&hasBranches(system.id)});
 }
 matches.sort((a,b)=>{
  if(a.rank!==b.rank||!preferBranches)return a.rank-b.rank;
  return Number(b.branch)-Number(a.branch)||a.system.year-b.system.year;
 });
 return matches.slice(0,limit).map(match=>match.system);
}
function updateSearchSelection(index,scroll=true){
 searchActiveIndex=selectResult($$('#search-results .search-result'),searchActiveIndex,index,scroll);
}
function renderSearch(){
 globalInput.cancel();
 const q=$('#global-search').value.trim().toLowerCase();
 const list=q?rankedSystems(q,30):systems.filter(s=>['unix','linux','windowsnt','macos','freebsd','android'].includes(s.id));
 const es=q?events.filter(e=>eventSearchable(e,q)).slice(0,8):[];
 const systemHTML=list.map(s=>`<button class="search-result" aria-selected="false" data-search-system="${s.id}"><div><strong>${esc(s.name)}</strong><p>${esc(s.summary)}</p></div><span>${s.year}</span></button>`).join('');
 const eventHTML=es.map(e=>`<button class="search-result" aria-selected="false" data-search-event="${e.id}"><div><strong>${esc(e.title)}</strong><p>${esc(t('历史事件 · '+e.category))}</p></div><span>${e.year}</span></button>`).join('');
 $('#search-results').innerHTML=systemHTML+eventHTML||`<div class="empty-state">${esc(t('尚未收录该关键词。换个名称再试试。'))}</div>`;
 updateSearchSelection(0,false);
}
function openSearch(){systemPreview?.hide();$('#search-dialog').showModal();$('#global-search').value='';renderSearch();$('#global-search').focus()}
function route(){
 const [type,id,depth]=location.hash.slice(1).split('/');
 if((type==='system'||type==='branch')&&id?.startsWith('ldt-')&&!linuxPanorama&&baseRawSystems.length){
  setLinuxPanorama(true,{silent:true,restoreRoute:true});
  return;
 }
 if(type==='branch'&&byId[id]){
  branchDepth=['0','1','2','3'].includes(depth)?+depth:0;$('#branch-depth').value=branchDepth;openBranch(id,false);
 }else if(type==='system'&&byId[id])openSystem(id,false);
 else if(type==='event'&&eventById[id])openEvent(id,false);
 else{closeDetail(false);if(branchRoot)clearBranch();}
}
document.addEventListener('click',e=>{const b=e.target.closest('button,[data-system],[data-event],[data-branch],[data-disclosure],[data-linux-panorama]');if(!b)return;if(b.dataset.linuxPanorama){setLinuxPanorama(b.dataset.linuxPanorama==='on',{targetBranch:b.dataset.panoramaBranch||null});return;}if(b.dataset.activity){setActivity(b.dataset.activity);return;}if(b.dataset.disclosure){discloseNode(b.dataset.disclosure,b.dataset.disclosureAction);return;}if(b.dataset.branch)activateBranch(b);if(b.dataset.view)setView(b.dataset.view);if(b.dataset.family)setFamily(b.dataset.family);if(b.dataset.system){if(b.classList.contains('node')&&$('#graph')?.contains(b)){systemPreview?.hide();setPinnedNode(b.dataset.system);return;}openSystem(b.dataset.system);}if(b.dataset.event)openEvent(b.dataset.event);if(b.dataset.locate)locate(b.dataset.locate);if(b.dataset.dirFamily){directoryFamily=b.dataset.dirFamily;renderDirectory()}if(b.dataset.searchSystem){$('#search-dialog').close();openSystem(b.dataset.searchSystem)}if(b.dataset.searchEvent){$('#search-dialog').close();openEvent(b.dataset.searchEvent)}});
$('#graph').addEventListener('keydown',e=>{if(e.key==='F2')stopGraphMotion();if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-system],[data-event],[data-branch],[data-disclosure]')){e.preventDefault();if(e.target.dataset.disclosure)discloseNode(e.target.dataset.disclosure,e.target.dataset.disclosureAction);else if(e.target.dataset.branch)activateBranch(e.target);else if(e.target.dataset.system)setPinnedNode(e.target.dataset.system);else openEvent(e.target.dataset.event)}});
let pendingSearchItem=null;
function selectSearchResult(item){if(!item)return;const sys=item.dataset.searchSystem,ev=item.dataset.searchEvent;$('#search-dialog').close();if(sys)openSystem(sys);else if(ev)openEvent(ev);}
$$('[data-fullscreen-search]').forEach(button=>button.addEventListener('click',openSearch));$('#search-close').onclick=()=>$('#search-dialog').close();
$('#global-search').oninput=()=>{pendingSearchItem=null;globalInput.schedule();};
$('#search-dialog').addEventListener('close',()=>{pendingSearchItem=null;globalInput.cancel();});
$('#search-dialog').addEventListener('keydown',e=>{
 if(e.isComposing||!['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
 globalInput.flush();
 if(e.key==='ArrowDown'){e.preventDefault();updateSearchSelection(searchActiveIndex+1);}
 else if(e.key==='ArrowUp'){e.preventDefault();updateSearchSelection(searchActiveIndex-1);}
 else if(document.activeElement===$('#global-search')){
  const active=$('#search-results .search-result.active');
  if(active){e.preventDefault();e.stopPropagation();pendingSearchItem=active;}
 }
});
$('#search-dialog').addEventListener('keyup',e=>{if(e.key==='Enter'&&pendingSearchItem){const active=pendingSearchItem;pendingSearchItem=null;e.preventDefault();e.stopPropagation();selectSearchResult(active);}});
$('#search-results').addEventListener('pointerover',e=>{const item=e.target.closest('.search-result');if(!item)return;const idx=$$('#search-results .search-result').indexOf(item);if(idx>=0&&idx!==searchActiveIndex)updateSearchSelection(idx,false);});
$('#directory-query').oninput=directoryInput.schedule;
$('#directory-sort').onchange=()=>renderDirectory();
$('#detail-close').onclick=()=>closeDetail();$('#drawer-backdrop').onclick=()=>closeDetail();$('#about-open').onclick=()=>$('#about-dialog').showModal();$('.modal-close').onclick=()=>$('#about-dialog').close();$('#browse-all').onclick=()=>{$('#about-dialog').close();setView('directory')};$('.brand').onclick=e=>{e.preventDefault();closeDetail();setView('tree',{renderMap:false});setFamily('all')};
$('#expand-map').onclick=()=>{pinnedNodeId=null;resetDisclosure();allExpanded=!allExpanded;renderGraph()};$('#show-events').onchange=e=>{showEvents=e.target.checked;renderGraph(false)};
$('#zoom-in').onclick=()=>zoom(1.25);$('#zoom-out').onclick=()=>zoom(.8);$('#fit').onclick=()=>fitGraph(true);
const vp=$('#graph-viewport');
$('#overview-options').onclick=({currentTarget:button})=>{
 button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
};
$('#overview-groups').addEventListener('click',e=>{
 const group=e.target.closest('[data-group]')?.dataset.group;
 if(!group||group===overviewGroup)return;
 $('#overview-options').setAttribute('aria-expanded','false');
 overviewGroup=group;pinnedNodeId=null;renderGraph();
});
$('#overview-detail').onclick=()=>openSystem(pinnedNodeId);
$('#overview-branch').onclick=()=>{
 branchDepth=1;$('#branch-depth').value='1';
 openBranch(pinnedNodeId);
};
$('#overview-clear').onclick=()=>setPinnedNode(null);
function showPath(index){
 const edge=scene.edges[index];
 if(!overview||!edge?.parent.via?.length)return;
 systemPreview?.hide();
 const ids=[edge.from,...edge.parent.via,edge.to];
 $('#path-title').textContent=`${byId[edge.from].name} → ${byId[edge.to].name}`;
 $('#path-systems').innerHTML=ids.map(id=>{
  const s=byId[id];
  return `<li><button type="button" data-system="${esc(id)}"><span aria-hidden="true">${logoHTML(s)}</span><strong>${esc(s.name)}</strong><span>${s.year}</span></button></li>`;
 }).join('');
 $('#path-dialog').showModal();
}
$('#path-systems').addEventListener('click',e=>{
 if(e.target.closest('[data-system]'))$('#path-dialog').close();
});
graphSvgEl.addEventListener('click',e=>{
 const marker=e.target.closest('[data-path-index]');
 if(marker)showPath(marker.dataset.pathIndex);
});
graphSvgEl.addEventListener('keydown',e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-path-index]')){
  e.preventDefault();showPath(e.target.dataset.pathIndex);
 }
});
fullscreenController=createAtlasFullscreen({getView:()=>view,onChange:()=>{viewAnimation?.cancel();systemPreview?.hide();stopGraphMotion();requestAnimationFrame(()=>{if(isMapView())fitGraph();});}});
// Releasing pointer capture can send a fresh pointerover to the card under
// the mouse. Keep suppression through the click and pointerover in this turn.
function isGraphMoving(){return !!(frame||graphPanFrame||graphMomentum||pinch||drag?.captured||suppressGraphClick);}
function queueGraphTransform(){if(graphPanFrame)return;graphPanFrame=requestAnimationFrame(()=>{graphPanFrame=null;transform();});}
function clearGraphClickSuppression(){clearTimeout(suppressGraphClickTimer);suppressGraphClickTimer=null;suppressGraphClick=false;}
function captureContact(id){
 // A card can be unmounted while zooming. Keep the gesture on the viewport.
 try{vp.setPointerCapture(id);}catch{}
}
function beginDrag(point,continuing=false){
 const {x,y,id}=point;
 drag={x,y,cx:cam.x,cy:cam.y,lastX:x,lastY:y,lastTime:performance.now(),vx:0,vy:0,pointer:id,captured:continuing};
}
function startPinch(){
 const [a,b]=activePointers.values();
 const r=gestureBounds();
 stopCameraAnimation();systemPreview?.hide();
 drag=null;
 captureContact(a.id);captureContact(b.id);
 vp.classList.add('dragging');
 // Keep the world point under the original midpoint fixed. The two records
 // are updated in place, without rebuilding a pointer list on every move.
 pinch={a,b,dist:Math.max(10,Math.hypot(b.x-a.x,b.y-a.y)),scale:cam.s,
  x:((a.x+b.x)/2-r.left-cam.x)/cam.s,y:((a.y+b.y)/2-r.top-cam.y)/cam.s};
}
vp.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.target.closest('button,.zoom-controls,.minimap'))return;
 if(e.pointerType!=='touch'&&e.target.closest('.node-expand,.bridge-label,.graph-event,.chrono-event-node'))return;
 const point={id:e.pointerId,x:e.clientX,y:e.clientY};
 activePointers.set(e.pointerId,point);
 if(activePointers.size===2){startPinch();return;}
 if(activePointers.size>2){captureContact(point.id);return;}
 clearGraphClickSuppression();clearGestureRect();
 stopCameraAnimation();targetCam={...cam};
 beginDrag(point);
});
vp.addEventListener('pointermove',e=>{
 const point=activePointers.get(e.pointerId);
 if(!point)return;
 point.x=e.clientX;point.y=e.clientY;
 if(pinch){
  const {a,b}=pinch;
  if(point!==a&&point!==b)return;
  const r=gestureRect||gestureBounds();
  const dist=Math.max(10,Math.hypot(b.x-a.x,b.y-a.y));
  cam.s=Math.max(minGraphScale(),Math.min(2.8,pinch.scale*dist/pinch.dist));
  cam.x=(a.x+b.x)/2-r.left-pinch.x*cam.s;
  cam.y=(a.y+b.y)/2-r.top-pinch.y*cam.s;
  clampCam(cam);Object.assign(targetCam,cam);queueGraphTransform();return;
 }
 if(!drag||drag.pointer!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.captured){
  if(Math.hypot(dx,dy)<=5)return;
  // An overview that already fits allows native vertical page scrolling.
  if(e.pointerType==='touch'&&overview?.group&&vp.classList.contains('fits-group')&&
    !document.documentElement.dataset.atlasFullscreen&&Math.abs(dy)>Math.abs(dx))return;
  systemPreview?.hide();captureContact(e.pointerId);
  drag.captured=true;vp.classList.add('dragging');
 }
 const now=performance.now(),dt=Math.max(8,now-drag.lastTime);
 drag.vx=drag.vx*.35+(e.clientX-drag.lastX)/dt*.65;drag.vy=drag.vy*.35+(e.clientY-drag.lastY)/dt*.65;
 drag.lastX=e.clientX;drag.lastY=e.clientY;drag.lastTime=now;
 const rawX=drag.cx+dx,rawY=drag.cy+dy;
 cam.x=rawX;cam.y=rawY;clampCam(cam);
 if(cam.x!==rawX){drag.cx=cam.x;drag.x=e.clientX;drag.vx=0;}
 if(cam.y!==rawY){drag.cy=cam.y;drag.y=e.clientY;drag.vy=0;}
 Object.assign(targetCam,cam);queueGraphTransform();
});
function endGraphDrag(e){
 // Touch starts with implicit capture on the SVG child. Its loss bubbles
 // here when the viewport takes over, while the finger is still moving.
 if(e.type==='lostpointercapture'&&e.target!==vp)return;
 if(!activePointers.delete(e.pointerId))return;
 if(pinch){
  if(activePointers.size>=2){
   if(e.pointerId===pinch.a.id||e.pointerId===pinch.b.id)startPinch();
   return;
  }
  pinch=null;
  // Rebase the remaining finger on the latest camera, with zero velocity.
  beginDrag(activePointers.values().next().value,true);
  return;
 }
 if(!drag||drag.pointer!==e.pointerId)return;
 const sample=drag;drag=null;vp.classList.remove('dragging');
 if(!sample.captured)return;
 try{if(vp.hasPointerCapture(sample.pointer))vp.releasePointerCapture(sample.pointer);}catch{}
 suppressGraphClick=true;suppressGraphClickTimer=setTimeout(clearGraphClickSuppression,0);
 if(e.type!=='pointerup'||reduceMotion()||performance.now()-sample.lastTime>80||Math.hypot(sample.vx,sample.vy)<.018)return;
 let vx=Math.max(-2.2,Math.min(2.2,sample.vx)),vy=Math.max(-2.2,Math.min(2.2,sample.vy)),previous=performance.now(),started=previous;
 const glide=now=>{const dt=Math.max(0,Math.min(32,now-previous));previous=now;vx*=Math.exp(-dt/150);vy*=Math.exp(-dt/150);const nextX=cam.x+vx*dt,nextY=cam.y+vy*dt;cam.x=nextX;cam.y=nextY;clampCam(cam);if(cam.x!==nextX)vx=0;if(cam.y!==nextY)vy=0;targetCam={...cam};transform();if(Math.hypot(vx,vy)>.018&&now-started<950&&isMapView())graphMomentum=requestAnimationFrame(glide);else graphMomentum=null;};
 graphMomentum=requestAnimationFrame(glide);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])vp.addEventListener(event,endGraphDrag);
vp.addEventListener('click',e=>{if(suppressGraphClick&&e.detail!==0){e.preventDefault();e.stopPropagation();}},true);
vp.addEventListener('click',e=>{
 if(e.target.closest('.node,.node-expand,.chrono-event-node,.graph-event,.bridge-label,.zoom-controls,.minimap,button'))return;
 if(canvasLodActive){
  const r=vp.getBoundingClientRect();
  const hit=hitTestSceneNode((e.clientX-r.left-cam.x)/cam.s,(e.clientY-r.top-cam.y)/cam.s);
  if(hit){setPinnedNode(hit.id);return;}
 }
 if(pinnedNodeId)setPinnedNode(null);
});
vp.addEventListener('dblclick',e=>{
 if(!canvasLodActive||e.target.closest('.zoom-controls,.minimap,button'))return;
 const r=vp.getBoundingClientRect();
 const wx=(e.clientX-r.left-cam.x)/cam.s,wy=(e.clientY-r.top-cam.y)/cam.s;
 const hit=hitTestSceneNode(wx,wy);
 const tx=hit?hit.x:wx,ty=hit?hit.y:wy;
 const ns=Math.min(1.05,Math.max(0.85,cam.s*3));
 targetCam=clampCam({s:ns,x:r.width/2-tx*ns,y:r.height/2-ty*ns});
 animateCam();
 if(hit)setPinnedNode(hit.id);
});
window.addEventListener('blur',()=>{activePointers.clear();pinch=null;drag=null;vp.classList.remove('dragging');clearGraphClickSuppression();stopGraphMotion();});
// Use one coordinate origin throughout a pinch, invalidating it on scroll,
// resize, a new gesture, or a change of view.
let gestureRect=null,lastGestureAt=0;
function clearGestureRect(){gestureRect=null;}
window.addEventListener('scroll',clearGestureRect,{capture:true,passive:true});
function gestureBounds(){
 const now=performance.now();
 if(!gestureRect||now-lastGestureAt>120)gestureRect=vp.getBoundingClientRect();
 lastGestureAt=now;
 return gestureRect;
}
function pinchAt(factor,px,py){
 stopCameraAnimation();
 const s=Math.max(minGraphScale(),Math.min(2.8,cam.s*factor)),ratio=s/cam.s;
 cam.s=s;cam.x=px-(px-cam.x)*ratio;cam.y=py-(py-cam.y)*ratio;
 clampCam(cam);targetCam={...cam};queueGraphTransform();
}
vp.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey){
  e.preventDefault();
  const r=gestureBounds(),px=e.clientX-r.left,py=e.clientY-r.top;
  if(e.ctrlKey&&e.deltaMode===0&&Math.abs(e.deltaY)<40){
   pinchAt(Math.max(.75,Math.min(1.35,Math.exp(-e.deltaY*.013))),px,py);
  }else zoom(Math.exp(-e.deltaY*.0045),px,py);
  return;
 }
 const now=performance.now();
 const trackpad=Math.abs(e.deltaX)>0||(e.deltaMode===0&&(Math.abs(e.deltaY)<48||!Number.isInteger(e.deltaY)));
 if(!trackpad&&now>=trackpadPanUntil&&!document.documentElement.dataset.atlasFullscreen&&document.documentElement.scrollHeight>window.innerHeight+36)return;
 e.preventDefault();
 if(trackpad)trackpadPanUntil=now+260;
 stopCameraAnimation();
 const mult=e.deltaMode===1?28:e.deltaMode===2?graphSize.height:1;
 cam.x-=e.deltaX*mult;cam.y-=e.deltaY*mult;clampCam(cam);targetCam={...cam};queueGraphTransform();
},{passive:false});
vp.addEventListener('gesturestart',e=>{e.preventDefault();if(pinch)return;stopGraphMotion();clearGestureRect();systemPreview?.hide();safariGestureScale=e.scale||1;},{passive:false});
vp.addEventListener('gesturechange',e=>{
 e.preventDefault();
 if(pinch)return;
 const r=gestureBounds(),next=e.scale||1;
 const factor=Math.max(.75,Math.min(1.35,next/safariGestureScale));safariGestureScale=next;
 pinchAt(factor,(e.clientX||r.left+r.width/2)-r.left,(e.clientY||r.top+r.height/2)-r.top);
},{passive:false});
vp.addEventListener('gestureend',e=>{e.preventDefault();safariGestureScale=1;},{passive:false});
vp.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))stopGraphMotion();if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.2)}else if(e.key==='-'){e.preventDefault();zoom(.8)}else if(e.key==='Home'){e.preventDefault();fitGraph(true)}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();targetCam.x+=e.key==='ArrowLeft'?60:e.key==='ArrowRight'?-60:0;targetCam.y+=e.key==='ArrowUp'?60:e.key==='ArrowDown'?-60:0;animateCam()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#detail').classList.contains('open'))closeDetail();else if(pinnedNodeId&&!document.querySelector('dialog[open]'))setPinnedNode(null);}if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')&&!$('#detail').classList.contains('open')){e.preventDefault();openSearch()}if(e.key==='Tab'&&$('#detail').classList.contains('open')){const focusables=[...$('#detail').querySelectorAll('button,a[href],input')].filter(x=>!x.hidden);const first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
document.addEventListener('click',async e=>{if(e.target.id==='copy-link'){try{await navigator.clipboard.writeText(location.href);toast('链接已复制')}catch{toast('复制不可用，可从浏览器地址栏复制当前链接')}}});
for(const dialog of $$('dialog'))dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
window.addEventListener('popstate',route);
let windowWidth=window.innerWidth,resizeTimer;
window.addEventListener('resize',()=>{
 // Mobile browser chrome and software keyboards change height while panning.
 // Only a change in width should reset a touch user's camera.
 if(touchScreen.matches&&windowWidth===window.innerWidth)return;
 windowWidth=window.innerWidth;
 updateNav();clearTimeout(resizeTimer);
 resizeTimer=setTimeout(()=>{if(!drag&&!pinch)fitGraph();},160);
});
new ResizeObserver(entries=>{
 clearGestureRect();
 const r=entries[0].contentRect;
 if(!r.width||!r.height)return;
 const heightOnly=r.width===graphSize.width;
 graphSize={width:r.width,height:r.height};
 if(overview&&isMapView()){
  if(!!overview.group!==compactOverview(r.width))renderGraph(true,{silent:true});
  else if(!heightOnly||!touchScreen.matches||vp.classList.contains('fits-group'))fitGraph();
  return;
 }
 if(layoutMode==='chrono'&&chronoMeta){clampCam(cam);clampCam(targetCam);positionGraph();}
 if(scene.virtual)syncVirtualViewport(true);
 updateMinimap();renderChronoRuler();
}).observe(vp);
new ResizeObserver(updateNav).observe($('.main-nav'));
requestAnimationFrame(updateNav);
document.addEventListener('atlas:themechange',()=>{if(canvasLodActive)drawLodCanvas();renderMinimap();});
$('#sidebar-toggle')?.addEventListener('click',toggleSidebar);
const branchSearchInput=$('#branch-search'),branchResultsEl=$('#branch-results');
branchSearchInput?.addEventListener('focus',()=>{systemPreview?.hide();if(branchRoot&&branchSearchInput.value===byId[branchRoot]?.name)branchSearchInput.select();renderBranchResults();});
branchSearchInput?.addEventListener('input',branchInput.schedule);
branchSearchInput?.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'||e.key==='ArrowDown'||e.key==='ArrowUp')branchInput.flush();
 if(e.key==='ArrowDown'){e.preventDefault();if(!branchSearchOpen)renderBranchResults();else updateBranchSearchSelection(branchSearchIndex+1);}
 else if(e.key==='ArrowUp'){e.preventDefault();if(!branchSearchOpen)renderBranchResults();else updateBranchSearchSelection(branchSearchIndex-1);}
 else if(e.key==='Enter'){e.preventDefault();const active=$('#branch-results .branch-result.active');if(active)activateBranchResult(active);}
 else if(e.key==='Escape'){e.preventDefault();closeBranchSearch(true);branchSearchInput.blur();}
});
branchResultsEl?.addEventListener('pointerover',e=>{const item=e.target.closest('.branch-result');if(!item)return;const idx=$$('#branch-results .branch-result').indexOf(item);if(idx>=0&&idx!==branchSearchIndex)updateBranchSearchSelection(idx,false);});
branchResultsEl?.addEventListener('click',e=>{
 const detailBtn=e.target.closest('[data-branch-detail]');
 if(detailBtn){e.stopPropagation();const id=detailBtn.dataset.branchDetail;closeBranchSearch(true);if(id)openSystem(id);return;}
 const item=e.target.closest('.branch-result');
 if(item)activateBranchResult(item);
});
$('#branch-search-clear')?.addEventListener('click',()=>{
 if(branchSearchInput)branchSearchInput.value='';
 if(branchRoot)clearBranch();
 else syncBranchSearchInput();
 branchSearchInput?.focus();
 renderBranchResults();
});
document.addEventListener('pointerdown',e=>{if(branchSearchOpen&&!$('#branch-search-box')?.contains(e.target))closeBranchSearch(true);});
$('#branch-depth').onchange=e=>{resetDisclosure();branchDepth=+e.target.value;renderGraph();if(branchRoot)history.replaceState(null,'',`#branch/${branchRoot}/${branchDepth}`)};
$('#branch-influence').onchange=e=>{resetDisclosure();includeInfluence=e.target.checked;renderGraph()};
$('#branch-reset').onclick=clearBranch;
$('#minimap').onclick=e=>{stopGraphMotion();if(!e.detail){fitGraph(true);return}const r=minimapCanvasEl.getBoundingClientRect(),scale=Math.min(r.width/graphW,r.height/graphH);const dx=(r.width-graphW*scale)/2,dy=(r.height-graphH*scale)/2;const x=Math.max(0,Math.min(graphW,(e.clientX-r.left-dx)/scale)),y=Math.max(0,Math.min(graphH,(e.clientY-r.top-dy)/scale));const vr=vp.getBoundingClientRect();targetCam={s:cam.s,x:vr.width/2-x*cam.s,y:vr.height/2-y*cam.s};animateCam()};
$('#graph').addEventListener('pointerover',e=>{
 if(e.pointerType==='touch'||isGraphMoving())return;
 const evNode=e.target.closest('.chrono-event-node');
 if(evNode){
  if(e.relatedTarget&&evNode.contains(e.relatedTarget))return;
  const eid=evNode.dataset.event,rel=systemsByEvent.get(eid)||emptyTrace;
  const nodes=mountedTraceElements(nodesById,rel),drop=eventDropsById.get(eid);
  if(rel.size)nodes.add(evNode);
  const redraw=traceActive&&canvasLodActive;
  fullTraceId=null;traceActive=false;tracedNodeIds.clear();tracedEdgeKeys.clear();
  showTraceClasses({nodes,drops:drop?new Set([drop]):emptyTrace,dimNodes:rel.size>0,dimEdges:rel.size>0});
  if(redraw)drawLodCanvas();
  return;
 }
 const node=e.target.closest('.node');if(!node||(e.relatedTarget&&node.contains(e.relatedTarget)))return;
 if(pinnedNodeId)restoreOrClearTrace();
 else applyNodeTrace(node.dataset.system);
});
function restoreOrClearTrace(){
 if(pinnedNodeId&&fullTraceId===pinnedNodeId&&traceActive)return;
 if(pinnedNodeId&&scene.nodeMap.has(pinnedNodeId))applyNodeTrace(pinnedNodeId,{fullLineage:true,markSelected:true});
 else clearGraphTrace();
}
$('#graph').addEventListener('pointerout',e=>{
 if(e.pointerType==='touch')return;
 const previous=e.target.closest('.node,.chrono-event-node');
 if(!previous||previous.contains(e.relatedTarget))return;
 const next=e.relatedTarget?.closest?.('.node,.chrono-event-node');
 if(next&&graphSvgEl.contains(next)&&!isGraphMoving())return; // pointerover applies the next trace directly.
 restoreOrClearTrace();
});
$('#graph').addEventListener('pointerleave',restoreOrClearTrace);
function dedupeSources(a=[],b=[]){
 if(!b.length&&!a.length)return [];
 const seen=new Set(),out=[];
 for(const x of a){if(x?.url&&!seen.has(x.url)){seen.add(x.url);out.push(x);}}
 for(const x of b){if(x?.url&&!seen.has(x.url)){seen.add(x.url);out.push(x);}}
 return out;
}
async function fetchJSON(file,options){
 const response=await fetch(file,options);
 if(!response.ok)throw Error(`Unable to load ${file}`);
 return response.json();
}
function fetchTranslations(){
 if(!translationFiles){
  translationFiles=Promise.all(['translations-systems-a.json','translations-systems-b.json','translations-events.json'].map(file=>fetchJSON(file)))
   .catch(error=>{translationFiles=null;throw error;});
 }
 return translationFiles;
}
async function prepareEnglish(){
 if(translationsReady)return;
 const [a,b,eventCopy]=await fetchTranslations();
 if(translationsReady)return;
 for(const raw of baseRawSystems){
  const english=a[raw.id]||b[raw.id];
  if(!english)continue;
  raw.en={...english,...raw.en,sources:dedupeSources(english.sources,raw.en?.sources)};
  const cached=localizedSystems.zh.get(raw);
  if(cached)cached._search=null;
 }
 for(const raw of rawEvents){
  if(eventCopy[raw.id])raw.en={...eventCopy[raw.id],...raw.en};
 }
 for(const event of events)event._search=null;
 if($('#directory-query').value.trim())directoryIndex=null;
 translationsReady=true;
 translationFiles=null;
}
function prepareSearchTranslations(){
 if(translationsReady||pendingSearchTranslations)return;
 pendingSearchTranslations=true;
 prepareEnglish().then(()=>{
  if($('#search-dialog').open&&$('#global-search').value.trim())globalInput.schedule();
  if(branchSearchOpen&&$('#branch-search').value.trim())branchInput.schedule();
  if(view==='directory'&&$('#directory-query').value.trim())directoryInput.schedule();
 }).catch(error=>{toast(t('资料暂时无法载入，请刷新页面重试。'));console.error(error);}).finally(()=>{pendingSearchTranslations=false;});
}
function localizeSystem(raw,language){
 const cache=localizedSystems[language];
 if(cache.has(raw))return cache.get(raw);
 const english=language==='en',translated=english?{...raw,...raw.en}:raw;
 const activity=baseActivitySystems[raw.id]||linuxPanoramaData?.activity[raw.id];
 const maintenanceSources=(activity?.sources||(activity?.source?[activity.source]:[])).filter(source=>source.url)
  .map(source=>({url:source.url,title:english?(source.titleEn||(/^[\x00-\x7F]*$/.test(source.title||'')?source.title:'Maintenance status source')):(source.title||'维护状态资料')}));
 const localized={...translated,sources:dedupeSources(translated.sources,maintenanceSources),family:raw.family==='china'?(technicalFamilies[raw.id]||'independent'):raw.family,activity:activity?.status||'unknown',_raw:raw,_search:null};
 cache.set(raw,localized);
 return localized;
}
let graphDatasetDirty=false;
const catalogs={zh:new WeakMap(),en:new WeakMap()};
function catalogFor(raw,language){
 const cache=catalogs[language];
 if(!cache.has(raw)){
  const systems=raw.map(item=>localizeSystem(item,language));
  const systemIndex=buildIndex(systems);
  const totalEdgeCount=systems.reduce((n,s)=>n+(s.parents?.length||0),0);
  cache.set(raw,{systems,systemIndex,byId:Object.fromEntries(systemIndex.byId),totalEdgeCount});
 }
 return cache.get(raw);
}
function selectCatalog(){
 graphDatasetDirty=!isMapView();
 rulerCache.key='';
 ({systems,systemIndex,byId,totalEdgeCount}=catalogFor(rawSystems,getLanguage()));
 refreshGraphDataset();
 $('#scope-copy').textContent=`收录 ${systems.length} 个系统与项目、${events.length} 个历史事件，跨越 ${firstYear}—2026 年。`;
 $('#system-count').textContent=systems.length;
 $('#edge-count').textContent=totalEdgeCount;
 prepareTree(systems,systemIndex);
}
function applyLanguage(initial=false){
 const language=getLanguage();
 events=rawEvents.map(raw=>({...raw,...(language==='en'?raw.en:{}),categoryKey:raw.category,_raw:raw,_search:null}));
 eventById=Object.fromEntries(events.map(e=>[e.id,e]));
 selectCatalog();syncActivityControls();
 for(const [id,f]of Object.entries(families))f.name=t(familyNames[id]);for(const id of Object.keys(relationNames))relationNames[id]=t(relationLabels[id]);
 renderNavigation();syncSidebarToggle();
 if(!initial){
  if(!graphDatasetDirty)renderGraph(false);
  if(view==='directory')renderDirectory();else directorySignature='';
  if($('#search-dialog').open)renderSearch();
  if(branchSearchOpen)renderBranchResults();
  if($('#detail').classList.contains('open')){const hash=location.hash;if(selected)openSystem(selected,false);else if(hash.startsWith('#event/'))openEvent(hash.slice(7),false);}
  if(isMapView())renderChronoRuler();
  requestAnimationFrame(updateNav);
 }
}
function hydrateLinuxTimeline(payload){
 const csvUrl=payload.meta?.csvUrl||'https://github.com/FabioLolix/LinuxTimeline';
 const nameById=new Map(baseRawSystems.map(s=>[s.id,s.name]));
 for(const r of payload.systems||[])nameById.set(r.id,r.n);
 const hydrated=[],extraActivity={};
 for(const r of payload.systems||[]){
  const fam=r.f||'linux',isActive=!!r.a;
  const parents=[],parentsEn=[];
  const parentNames=[];
  r.p.forEach((tuple,idx)=>{
   const [pid,rel,rebaseYear]=tuple;
   const pname=nameById.get(pid)||pid;
   parentNames.push([pname,rel,rebaseYear]);
   let noteZh,noteEn;
   if(rel==='kernel'){noteZh='独立构建的 GNU/Linux 发行版，使用 Linux 内核（来源：LinuxTimeline）';noteEn='Independent GNU/Linux distribution using the Linux kernel (source: LinuxTimeline)';}
   else if(idx>0&&rebaseYear){noteZh=`自 ${rebaseYear} 年起改基于 ${pname}（来源：LinuxTimeline）`;noteEn=`Rebased onto ${pname} from ${rebaseYear} (source: LinuxTimeline)`;}
   else{noteZh=`基于 ${pname} 衍生（来源：LinuxTimeline）`;noteEn=`Derived from ${pname} (source: LinuxTimeline)`;}
   parents.push({id:pid,type:rel,note:noteZh});
   parentsEn.push({id:pid,type:rel,note:noteEn});
  });
  const primaryName=parentNames[0]?.[0]||'Linux',primaryRel=parentNames[0]?.[1]||'kernel';
  const statusZh=isActive?'活跃维护':(r.ey?`已停止维护（${r.ey}）`:'已停止维护');
  const statusEn=isActive?'Active':(r.ey?`Discontinued (${r.ey})`:'Discontinued');
  let descZh=primaryRel==='kernel'?`收录自 GNU/Linux Distributions Timeline（LinuxTimeline）。${r.n} 始于 ${r.s}，为独立构建的 Linux 发行版。`:`收录自 GNU/Linux Distributions Timeline（LinuxTimeline）。${r.n} 始于 ${r.s}，衍生自 ${primaryName}。`;
  let descEn=primaryRel==='kernel'?`Imported from the GNU/Linux Distributions Timeline (LinuxTimeline). ${r.n} began in ${r.s} as an independent Linux distribution.`:`Imported from the GNU/Linux Distributions Timeline (LinuxTimeline). ${r.n} began in ${r.s}, derived from ${primaryName}.`;
  if(parentNames.length>1){
   descZh+=' 后续曾切换上游基础至 '+parentNames.slice(1).map(([pn,,yr])=>yr?`${pn}（${yr}）`:pn).join('、')+'。';
   descEn+=' It later rebased onto '+parentNames.slice(1).map(([pn,,yr])=>yr?`${pn} (${yr})`:pn).join(', ')+'.';
  }
  if(r.ed){descZh+=` 上游时间轴记录其维护截止于 ${r.ed}。`;descEn+=` The upstream timeline records discontinuation in ${r.ed}.`;}
  if(r.al?.length){descZh+=` 曾用名或别名包括：${r.al.slice(0,4).join('、')}。`;descEn+=` Former or alternate names include ${r.al.slice(0,4).join(', ')}.`;}
  const sourcesZh=[{title:'GNU/Linux Distributions Timeline (ldt.csv)',url:csvUrl}];
  const sourcesEn=[{title:'GNU/Linux Distributions Timeline (ldt.csv)',url:csvUrl}];
  if(r.u){
   const dom=r.u.replace(/^https?:\/\/(?:www\.)?/,'').split('/')[0];
   sourcesZh.unshift({title:`项目档案 · ${dom}`,url:r.u});
   sourcesEn.unshift({title:`Distribution archive · ${dom}`,url:r.u});
  }
  const sys={
   id:r.id,name:r.n,year:r.y,family:fam,kind:fam==='linux'?'Linux 发行版':'Android 衍生系统',
   origin:'',developer:'',license:fam==='linux'?'开源（GPL 等）':'开源（Apache / GPL）',
   summary:primaryRel==='kernel'?`${r.y} 年 · 独立 Linux 发行版 · ${statusZh}`:`${r.y} 年 · 基于 ${primaryName} · ${statusZh}`,
   description:descZh,features:[],website:r.u||'',websiteLabel:r.u?'查看项目档案':'',
   sources:sourcesZh,parents,startedAt:r.s,aliases:r.al||[],renames:r.rn||[],upstreamActive:isActive,linuxTimeline:true,
   en:{
    name:r.n,kind:fam==='linux'?'Linux distribution':'Android derivative',
    origin:'',developer:'',license:fam==='linux'?'Open source (GPL et al.)':'Open source (Apache / GPL)',
    summary:primaryRel==='kernel'?`${r.y} · Independent Linux distribution · ${statusEn}`:`${r.y} · Based on ${primaryName} · ${statusEn}`,
    description:descEn,features:[],websiteLabel:r.u?'View archive record':'',sources:sourcesEn,parents:parentsEn
   }
  };
  if(r.ey){sys.endYear=r.ey;sys.endedAt=r.ed;sys.endMeaning='LinuxTimeline 记录停更';sys.en.endMeaning='Recorded discontinued in LinuxTimeline';}
  hydrated.push(sys);
  extraActivity[r.id]={status:isActive?'active':'inactive',source:{title:'GNU/Linux Distributions Timeline (FabioLolix/LinuxTimeline)',titleEn:'GNU/Linux Distributions Timeline (FabioLolix/LinuxTimeline)',url:csvUrl}};
 }
 return {allSystems:baseRawSystems.concat(hydrated),activity:extraActivity,count:hydrated.length};
}
// Leave the first paint and active gestures alone. A click can always run
// the same preparation synchronously if the browser hasn't had idle time.
function whenIdle(work,retries=3){
 const run=deadline=>{
  if(document.hidden)return;
  if(isGraphMoving()||(deadline&&deadline.timeRemaining()<6)){
   if(retries)setTimeout(()=>whenIdle(work,retries-1),200);
   return;
  }
  work();
 };
 if(window.requestIdleCallback)window.requestIdleCallback(run);
 else setTimeout(run,80);
}
function prepareTree(items,index){
 if(fullTrees.has(items)&&disclosureGraphs.has(index))return;
 requestAnimationFrame(()=>whenIdle(()=>{
  if(items!==systems)return;
  disclosureFor(index);
  whenIdle(()=>{if(items===systems)fullTreeFor(items);});
 }));
}
let timelineRequest=null,logoRequest=null;
const timelineLink=$('#linux-timeline-data');
function requestTimeline(priority){
 return timelineRequest??=fetchJSON(timelineLink.href,{priority})
  .catch(error=>{timelineRequest=null;throw error;});
}
function prepareTimeline(timeline){
 timelineRequest=null;
 linuxPanoramaData??=hydrateLinuxTimeline(timeline);
 return catalogFor(linuxPanoramaData.allSystems,getLanguage());
}
function requestLinuxLogos(){
 // Optional artwork must never hold up the tree. Patch only visible placeholders.
 logoRequest??=fetchJSON('linux-logos.json?v=20261212-2').then(extra=>{
  Object.assign(logos,extra);
  if(!linuxPanorama)return;
  for(const [id,cluster] of mountedNodes){
   if(extra[id])cluster.querySelector('.node-logo-hit').innerHTML=nodeLogo(byId[id]);
  }
  for(const span of $$('.monogram-seal[data-logo-id]')){
   const id=span.dataset.logoId;
   if(extra[id]&&byId[id])span.outerHTML=logoHTML(byId[id],span.classList[0]);
  }
 }).catch(()=>{logoRequest=null;});
}
function preloadPanorama(){
 if(linuxPanoramaLoading||linuxPanoramaData)return;
 requestTimeline('low').then(timeline=>whenIdle(()=>{
  if(linuxPanoramaData)return;
  const catalog=prepareTimeline(timeline);
  whenIdle(()=>disclosureFor(catalog.systemIndex));
 })).catch(()=>{}); // A failed speculative fetch is retried on explicit activation.
}
function syncLinuxPanoramaButton(){
 const btn=$('#linux-panorama-toggle');
 if(!btn)return;
 const count=linuxPanoramaData?.count||464;
 btn.disabled=linuxPanoramaLoading||!baseRawSystems.length;
 btn.setAttribute('aria-pressed',String(linuxPanorama));
 btn.classList.toggle('active',linuxPanorama);
 const label=linuxPanoramaLoading?'正在载入…':linuxPanorama?'Linux 全景 · 已开启':`Linux 全景 +${count}`;
 btn.textContent=t(label);
}
async function setLinuxPanorama(enabled,{targetBranch=null,silent=false,restoreRoute=false}={}){
 if(linuxPanoramaLoading||!baseRawSystems.length)return;
 const hashAtStart=location.hash;
 if(enabled)requestLinuxLogos();
 if(enabled&&!linuxPanoramaData){
  linuxPanoramaLoading=true;syncLinuxPanoramaButton();
  try{
   prepareTimeline(await requestTimeline('auto'));
  }catch(err){
   linuxPanoramaLoading=false;syncLinuxPanoramaButton();
   toast(t('Linux 全景数据载入失败，请稍后重试。'));console.error(err);return;
  }
  linuxPanoramaLoading=false;
 }
 linuxPanorama=!!enabled;
 rawSystems=linuxPanorama?linuxPanoramaData.allSystems:baseRawSystems;
 if(!linuxPanorama){
  if(/^#(?:branch|system)\/ldt-/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);
  if(branchRoot?.startsWith('ldt-')){branchRoot=null;branchSelection=null;}
  if(pinnedNodeId?.startsWith('ldt-'))pinnedNodeId=null;
  if(selected?.startsWith('ldt-'))closeDetail(false);
 }
 selectCatalog();
 renderBranchShortcuts();
 syncLinuxPanoramaButton();
 directorySignature='';
 if(linuxPanorama){
  if(restoreRoute||location.hash!==hashAtStart){
   if(view==='directory')renderDirectory();
   else if(!location.hash.startsWith('#branch/'))renderGraph(true);
   route();
  }else if(targetBranch&&byId[targetBranch]){
   closeDetail(false);
   if(targetBranch==='linux'){branchDepth=1;$('#branch-depth').value='1';}
   openBranch(targetBranch);
  }else if(isMapView()){
   if(branchRoot&&byId[branchRoot]&&(byId[branchRoot].family==='linux'||LINUX_PANORAMA_ANCHORS.has(branchRoot))){
    if(branchRoot==='linux'&&branchDepth===0){branchDepth=1;$('#branch-depth').value='1';}
    renderGraph(true);
   }else{
    branchDepth=1;$('#branch-depth').value='1';
    openBranch('linux');
   }
  }else{
   renderDirectory();
  }
  if(!silent)toast(t(`已载入 Linux 发行版全景（+${linuxPanoramaData.count} 个发行版）`));
 }else{
  if(isMapView())renderGraph(true);
  else renderDirectory();
  if(!silent)toast(t('已收起 Linux 发行版全景，恢复主图精简视图'));
 }
}
$('#linux-panorama-toggle')?.addEventListener('click',()=>setLinuxPanorama(!linuxPanorama));

async function init(){try{
 const english=getLanguage()==='en';
 const fullLinux=new URLSearchParams(location.search).get('linux')==='full';
 const needsLinux=fullLinux||/^#(?:system|branch)\/ldt-/.test(location.hash);
 if(needsLinux)requestTimeline('high').catch(()=>{});
 const [data,catalog,activity,expandedLogos]=await Promise.all([
  fetchJSON('data.json'),fetchJSON('catalog.json'),fetchJSON('activity.json'),fetchJSON('logo-expansion.json?v=20261212-2'),english?fetchTranslations():null
 ]);
 baseActivitySystems=activity.systems;logos={...data.logos,...expandedLogos};
 baseRawSystems=[...data.systems.map(s=>{const extra=catalog.enrichment?.[s.id];return extra?{...s,...extra,sources:dedupeSources(s.sources,extra.sources)}:s;}),...catalog.systems];
 rawSystems=baseRawSystems;rawEvents=[...data.events,...catalog.events];
 firstYear=Math.min(...rawSystems.map(s=>s.year),...rawEvents.map(e=>e.year));
 if(english)await prepareEnglish();
 applyLanguage(true);
 startLocalization(async next=>{
  try{if(next==='en')await prepareEnglish();return true;}
  catch(error){toast(t('资料暂时无法载入，请刷新页面重试。'));console.error(error);return false;}
 });
 syncLinuxPanoramaButton();
 document.addEventListener('atlas:languagechange',()=>{applyLanguage(false);syncLinuxPanoramaButton();});
 for(const input of [$('#global-search'),$('#branch-search'),$('#directory-query')]){
  input.addEventListener('focus',prepareSearchTranslations);
  input.addEventListener('input',prepareSearchTranslations);
  if(input===document.activeElement||input.value.trim())prepareSearchTranslations();
 }
 systemPreview=createSystemPreview({root:graphSvgEl,isBusy:isGraphMoving,selector:'.node[data-system], .chrono-event-node[data-event], .graph-event[data-event]',getSystem:id=>byId[id],getEvent:id=>eventById[id],getFamily:id=>families[id]||families.all,logoHTML,esc,safeUrl,openSystem,openEvent});
 renderGraph();if(view==='directory')renderDirectory();requestAnimationFrame(updateNav);
 if($('#search-dialog').open)renderSearch();
 if(branchSearchOpen)renderBranchResults();
 if(!needsLinux&&timelineLink.media==='all')requestAnimationFrame(()=>whenIdle(preloadPanorama));
 if(fullLinux){
  const hasRoute=!!location.hash;
  if(hasRoute&&!/^#(?:system|branch)\/ldt-/.test(location.hash))route();
  setLinuxPanorama(true,{silent:true,restoreRoute:hasRoute});
 }else route();
 }catch(error){worldEl.innerHTML=`<text x="30" y="100" fill="#b5ef83">${t('资料暂时无法载入，请刷新页面重试。')}</text>`;console.error(error)}
}
syncLinuxPanoramaButton();
init();
