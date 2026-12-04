import { parse } from '@babel/parser';
export function applySourcePatches(source, patches) {
  const ast = parse(source, {sourceType:'module',plugins:['jsx','typescript']});
  const nodes=[];
  function visit(node) { if(!node || typeof node!=='object')return; if(node.type==='JSXElement')nodes.push(node);for(const [k,v] of Object.entries(node)){if(k==='loc')continue;if(Array.isArray(v))v.forEach(visit);else if(v && typeof v==='object')visit(v);} }
  visit(ast);
  const edits=[];
  const quote=v=>JSON.stringify(String(v)).replace(/</g,'\\u003c');
  for(const patch of patches){
    const [line,column]=patch.startLine.split(':').map(Number);
    const node=nodes.find(n=>n.loc.start.line===line && n.loc.start.column===column);
    if(!node)throw Error('Element source changed; reopen preview before saving');
    if(patch.isDeleted){edits.push([node.start,node.end,'']);continue;}
    if(patch.elementType==='svg' && patch.newSvgSrc){edits.push([node.start,node.end,`<img src={${quote(patch.newSvgSrc)}} className={${quote(patch.newClassNameSave||'')}} />`]);continue;}
    const opening=node.openingElement;
    const attr=(name,value)=>{
      const existing=opening.attributes.find(a=>a.type==='JSXAttribute' && a.name.name===name);
      if(existing)edits.push([existing.start,existing.end,`${name}=${value}`]);
      else edits.push([opening.name.end,opening.name.end,` ${name}=${value}`]);
    };
    if(patch.newClassNameSave!==undefined){
      const existing=opening.attributes.find(a=>a.name?.name==='className');
      if(existing?.value?.type==='JSXExpressionContainer' && existing.value.expression.type!=='StringLiteral') {
        // Preserve dynamic expressions unless the user changes the class itself.
        if(patch.newClassNameSave)throw Error('Dynamic classes require editing through chat');
      } else attr('className',`{${quote(patch.newClassNameSave)}}`);
    }
    if(patch.newImgUrl)attr('src',`{${quote(patch.newImgUrl)}}`);
    if(patch.styles){
      const styles=Object.fromEntries(patch.styles.split(';').filter(r=>r.includes(':')).map(r=>{const at=r.indexOf(':');return [r.slice(0,at).trim().replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),r.slice(at+1).trim()]}));
      const previous=opening.attributes.find(a=>a.name?.name==='style');
      const expr=previous?.value?.type==='JSXExpressionContainer'?source.slice(previous.value.expression.start,previous.value.expression.end):'{}';
      attr('style',`{{...(${expr}),...${JSON.stringify(styles)}}}`);
    }
    if(patch.elementType==='text' && node.children.every(n=>n.type==='JSXText' || (n.type==='JSXExpressionContainer' && n.expression.type==='StringLiteral')) && node.closingElement){
      edits.push([opening.end,node.closingElement.start,`{${quote(patch.elementText??'')}}`]);
    }

  }
  edits.sort((a,b)=>b[0]-a[0] || b[1]-a[1]);
  let boundary=source.length;
  for(const [from,to,value] of edits){if(to>boundary)throw Error('Please save parent and child element edits separately');source=source.slice(0,from)+value+source.slice(to);boundary=from;}
  parse(source,{sourceType:'module',plugins:['jsx','typescript']});
  return source;
}
