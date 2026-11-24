/** Lossless boundaries: joining the parts returns precisely the input string. */
export function splitMeetingNotes(content:string,maxPart=4000){
  const parts:string[]=[];
  let offset=0;
  while(offset<content.length){
    let end=Math.min(content.length,offset+maxPart);
    if(end<content.length){
      const line=content.lastIndexOf("\n",end-1);
      if(line>offset+maxPart/2)end=line+1;
      else if(/[\uD800-\uDBFF]/.test(content[end-1]))end--;
    }
    parts.push(content.slice(offset,end));offset=end;
  }
  return parts;
}
