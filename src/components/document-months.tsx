"use client";
import {useEffect,useState} from 'react';
import {cloud} from '@/lib/supabase';
const months=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const cache=new Map<string, {at:number;counts:number[]}>();
export function DocumentMonths({endpoint,type,year,month,onChange,disabled=false,revision=0}:{endpoint:string;type:string;year:string;month:string;onChange:(month:string)=>void;disabled?:boolean;revision?:number}) {
 const displayYear=year||String(new Date().getFullYear());
 const [result,setResult]=useState<{key:string;counts:number[];complete:boolean}|null>(null);
 const key=endpoint+':'+type+':'+displayYear+':'+revision;
 useEffect(()=>{
  if(disabled)return;
  const controller=new AbortController();let alive=true;
  void(async()=>{try{
   const {data:{session}}=await cloud().auth.getSession();if(!session||!alive)return;
   const cacheKey=session.user.id+':'+key,cached=cache.get(cacheKey);
   if(cached&&Date.now()-cached.at<60000){setResult({key,counts:cached.counts,complete:true});return;}
   const counts=Array(12).fill(0);let page=1;
   do {
    const response=await fetch(endpoint+'?mode=months&type='+encodeURIComponent(type)+'&year='+displayYear+'&page='+page,{headers:{Authorization:'Bearer '+session.access_token},signal:controller.signal,cache:'no-store'});
    const data=await response.json();if(!response.ok)throw Error(data.error);
    for(const doc of data.data||[]){const match=doc.date?.match(/^(\d{4})-(\d{2})-/);if(match?.[1]===displayYear)counts[Number(match[2])-1]++;}
    const complete=page>=(data.last_page||1);
    if(!alive)return;setResult({key,counts:[...counts],complete});
    if(complete){if(cache.size>40)cache.clear();cache.set(cacheKey,{at:Date.now(),counts:[...counts]});break;}
    page++;
   }while(page<=100&&!controller.signal.aborted);
  }catch{/* Filtering remains available if counts cannot be read. */}})();
  return()=>{alive=false;controller.abort();};
 },[key,disabled,displayYear,endpoint,type]);
 return <nav className="document-months" aria-label={'Documenti per mese · '+displayYear}>
  <button type="button" className="document-month-all" aria-pressed={!month} onClick={()=>onChange('')}>Tutti i mesi<small>{year||'Tutti gli anni'}</small></button>
  {months.map((label,i)=><button type="button" key={label} aria-pressed={month===String(i+1)} onClick={()=>onChange(String(i+1))}>{label}<small>{result?.key===key?result.counts[i]+(result.complete?' doc':' +'):'—'}</small></button>)}
  {!year&&<span className="document-month-year">Mesi {displayYear}</span>}
 </nav>;
}
