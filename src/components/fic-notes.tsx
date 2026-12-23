"use client";
import {useEffect,useRef} from 'react';
function safeHTML(html:string){
 const document=new DOMParser().parseFromString(html,'text/html');
 const allowed=new Set(['P','BR','B','STRONG','I','EM','U','UL','OL','LI','DIV','BLOCKQUOTE']);
 for(const element of Array.from(document.body.querySelectorAll('*')).reverse()){
  if(['SCRIPT','STYLE','IFRAME','OBJECT','IMG','SVG','MATH'].includes(element.tagName)){element.remove();continue;}
  if(!allowed.has(element.tagName)){element.replaceWith(...Array.from(element.childNodes));continue;}
  for(const attribute of Array.from(element.attributes))element.removeAttribute(attribute.name);
 }
 return document.body.innerHTML;
}
export function FicNotes({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const editor=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(editor.current&&document.activeElement!==editor.current)editor.current.innerHTML=safeHTML(value||'');},[value]);
 function command(name:string){editor.current?.focus();document.execCommand(name);if(editor.current)onChange(editor.current.innerHTML);}
 return <div className="fic-rich-notes"><label id="fic-notes-label">Note documento</label><div className="fic-notes-toolbar" role="toolbar" aria-label="Formato note">
 {([['bold','Grassetto','B'],['italic','Corsivo','I'],['underline','Sottolineato','U'],['insertUnorderedList','Elenco puntato','•'],['insertOrderedList','Elenco numerato','1.'],['undo','Annulla','↶'],['redo','Ripeti','↷']] as const).map(([name,label,icon])=><button type="button" disabled={disabled} title={label} aria-label={label} key={name} onMouseDown={e=>e.preventDefault()} onClick={()=>command(name)}>{icon}</button>)}
 </div><div ref={editor} role="textbox" aria-multiline="true" aria-labelledby="fic-notes-label" contentEditable={!disabled} aria-disabled={disabled} suppressContentEditableWarning onInput={()=>onChange(editor.current?.innerHTML||'')} onPaste={e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));if(editor.current)onChange(editor.current.innerHTML);}}/></div>;
}
