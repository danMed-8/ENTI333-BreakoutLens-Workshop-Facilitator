export function validateFlowStructure(flow:{nodes:{id:string}[];edges:{from:string;to:string}[]}){
  const ids=new Set(flow.nodes.map(n=>n.id));
  if(ids.size!==flow.nodes.length||!ids.size)throw new Error("Flow node identifiers must be unique");
  const incoming=new Map(flow.nodes.map(n=>[n.id,0]));
  for(const e of flow.edges){
    if(!ids.has(e.from)||!ids.has(e.to)||e.from===e.to)throw new Error("Invalid flow edge");
    incoming.set(e.to,incoming.get(e.to)!+1);
  }
  const roots=flow.nodes.filter(n=>incoming.get(n.id)===0);
  if(roots.length!==1)throw new Error("Flow must have one root");
  const visiting=new Set<string>(),visited=new Set<string>();
  const visit=(id:string)=>{
    if(visiting.has(id))throw new Error("Flow cannot contain cycles");
    if(visited.has(id))return;
    visiting.add(id);
    for(const edge of flow.edges.filter(e=>e.from===id))visit(edge.to);
    visiting.delete(id);visited.add(id);
  };
  visit(roots[0].id);
  if(visited.size!==ids.size)throw new Error("Flow contains disconnected branches");
}
