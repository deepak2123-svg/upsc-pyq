"use client";

import {Fragment,useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {PREPARATION_EXAMS,type PreparationExam,type PreparationView} from '../../lib/preparation-exams';

type Props={exam?:PreparationExam;views?:PreparationView[];activeView?:PreparationView;pendingExam?:PreparationExam;onPrefetchExam?:(exam:PreparationExam)=>void;mobileDialog?:boolean;disabled:boolean;onExam:(exam:PreparationExam)=>void;onView:(view:PreparationView)=>void};

/** Presentation state is independent of the saved exam, cart and syllabus view. */
export function PreparationSelector({exam,views,activeView,pendingExam,onPrefetchExam,mobileDialog=false,disabled,onExam,onView}:Props){
 // A resolved exam + paper is the selector's resting state. Keep the large
 // editor for first-time/incomplete choices, then return to the compact path.
 const [expanded,setExpanded]=useState(()=>!mobileDialog&&(!exam||!activeView));
 const [narrow,setNarrow]=useState(false);
 const shell=useRef<HTMLDivElement>(null),editor=useRef<HTMLDivElement>(null),summary=useRef<HTMLButtonElement>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const before=useRef<DOMRect|null>(null);
 const editorId=useId();
 const labels=exam?[`UPSC ${exam}`,...(activeView?[activeView.paper,...(exam==='NDA'&&activeView.paper==='GAT'?[activeView.label]:[])]:[])]:[];
 function toggle(next:boolean){if(disabled&&next)return;before.current=shell.current?.getBoundingClientRect()??null;setExpanded(next);}
 function selectView(view:PreparationView){if(disabled)return;before.current=shell.current?.getBoundingClientRect()??null;onView(view);setExpanded(false);}

 useEffect(()=>{
  if(!mobileDialog)return;
  const mobile=window.matchMedia('(max-width: 820px)');
  const update=()=>setNarrow(mobile.matches);
  update();
  mobile.addEventListener('change',update);
  return()=>mobile.removeEventListener('change',update);
 },[mobileDialog]);

 useLayoutEffect(()=>{
  if(!narrow||!expanded)return;
  const current=dialog.current;
  const opener=summary.current;
  current?.showModal();
  return()=>{
   current?.close();
   window.requestAnimationFrame(()=>{if(!document.querySelector('dialog[open]'))opener?.focus({preventScroll:true});});
  };
 },[narrow,expanded]);

 useLayoutEffect(()=>{
  if(narrow){before.current=null;return;}
  const box=shell.current,options=editor.current,selection=summary.current,start=before.current;
  if(!box||!options||!selection||!start)return;
  before.current=null;
  const collapsed=!expanded;
  options.hidden=collapsed;selection.hidden=!collapsed;
  const end=box.getBoundingClientRect();
  const outgoing=collapsed?options:selection,incoming=collapsed?selection:options;
  let cancelled=false;
  const animations:Animation[]=[];
  function moveFocus(){
   if(incoming.contains(document.activeElement))return;
   const target=collapsed?selection:options!.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:enabled')
     ?? options!.querySelector<HTMLButtonElement>('button:enabled');
   target?.focus({preventScroll:true});
  }
  const cleanStyles=()=>{
   for(const element of [options,selection])for(const key of ['position','left','top','width'])element.style.removeProperty(key);
   for(const key of ['height','width','overflow'])box.style.removeProperty(key);
  };
  function finish(){
   if(cancelled)return;
   options!.hidden=collapsed;selection!.hidden=!collapsed;
   animations.forEach(animation=>animation.cancel());cleanStyles();
   if(document.activeElement===document.body||box!.contains(document.activeElement))moveFocus();
  }
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){moveFocus();finish();return;}
  for(const [element,width]of [[outgoing,start.width],[incoming,end.width]] as const){
   element.hidden=false;Object.assign(element.style,{position:'absolute',left:'0',top:'0',width:`${Math.max(0,width-2)}px`});
  }
  Object.assign(box.style,{height:`${end.height}px`,width:`${end.width}px`,overflow:'clip'});
  const easing='cubic-bezier(.25,.8,.25,1)';
  animations.push(box.animate([{height:`${start.height}px`,width:`${start.width}px`},{height:`${end.height}px`,width:`${end.width}px`}],{duration:520,easing}));
  animations.push(outgoing.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-4px)'}],{duration:130,easing,fill:'both'}));
  animations.push(incoming.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,delay:160,easing,fill:'both'}));
  moveFocus();
  void Promise.all(animations.map(animation=>animation.finished.catch(()=>{}))).then(finish);
  return()=>{cancelled=true;animations.forEach(animation=>animation.cancel());cleanStyles();};
 },[expanded,narrow]);

 const options = <>
    <div className="preparation-choice-row"><span className="preparation-choice-label">Preparing for</span><div role="group" aria-label="Preparing for">{PREPARATION_EXAMS.map(target=><button type="button" key={target} disabled={disabled} aria-pressed={(pendingExam||exam)===target} onPointerEnter={()=>onPrefetchExam?.(target)} onFocus={()=>onPrefetchExam?.(target)} onClick={()=>{if(target!==exam)onExam(target);else if(activeView&&!narrow)toggle(false);}}>UPSC {target}</button>)}</div></div>
    {pendingExam?<small role="status">Switching to UPSC {pendingExam}…</small>:null}
    {views?<div className="preparation-choice-row preparation-choice-divider"><span className="preparation-choice-label">Paper</span><div role="group" aria-label="Paper">{[...new Set(views.map(view=>view.paper))].map(paper=><button type="button" key={paper} disabled={disabled} aria-pressed={activeView?.paper===paper} onClick={()=>{
     const view=views.find(item=>item.paper===paper)!;
     if(exam==='NDA'&&paper==='GAT')onView(activeView?.paper==='GAT'?activeView:view);
     else selectView(view);
    }}>{paper}</button>)}</div></div>:null}
    {exam==='NDA'&&activeView?.paper==='GAT'?<div className="preparation-choice-row preparation-choice-divider"><span className="preparation-choice-label">GAT section</span><div role="group" aria-label="GAT section">{views?.filter(view=>view.paper==='GAT').map(view=><button type="button" key={view.id} disabled={disabled} aria-pressed={activeView.id===view.id} onClick={()=>selectView(view)}>{view.label}</button>)}</div></div>:null}
    {exam==='CDS'?<small className="preparation-selector-note">OTA: English + General Knowledge. Mathematics: IMA / INA / AFA.</small>:null}
 </>;
 return <section className="preparation-navigation" aria-label="Preparation exam and paper" onKeyDown={event=>{if(event.key==='Escape'&&expanded&&!narrow){event.preventDefault();toggle(false);}}}>
  <div className="preparation-selector-shell" ref={shell} data-collapsed={!expanded}>
   <button type="button" className="preparation-selection" ref={summary} hidden={expanded&&!narrow} inert={expanded&&!narrow} disabled={disabled} aria-label="Change preparation selection" aria-expanded={expanded} aria-controls={expanded?editorId:undefined} aria-haspopup={narrow?'dialog':undefined} onClick={()=>toggle(true)}>
    <span className="preparation-selection-path">{labels.length?labels.map((label,i)=><Fragment key={`${i}:${label}`}>{i?<span className="preparation-selection-separator" aria-hidden="true">›</span>:null}{i?<span>{label}</span>:<strong>{label}</strong>}</Fragment>):<strong>Choose preparation</strong>}</span>
    <span className="preparation-change">Change <span className="preparation-chevron" aria-hidden="true"/></span>
   </button>
   {narrow ? expanded ? <dialog ref={dialog} className="library-panel library-preparation-dialog" id={editorId} aria-labelledby={`${editorId}-title`}
     onCancel={event=>{event.preventDefault();toggle(false);}}>
      <header className="library-panel-heading"><h2 id={`${editorId}-title`}>Choose preparation</h2><button type="button" aria-label="Close preparation" onClick={()=>toggle(false)}>×</button></header>
      <div className="library-panel-content">{options}</div>
    </dialog> : null : <div className="preparation-selector-options" ref={editor} id={editorId} hidden={!expanded} inert={!expanded}>{options}</div>}
  </div>
 </section>;
}
