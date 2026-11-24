const RATE=16000;
export function pcmWav(samples:Float32Array,inputRate:number):Uint8Array{
  const count=Math.floor(samples.length*RATE/inputRate);
  const bytes=new Uint8Array(44+count*2),view=new DataView(bytes.buffer);
  const tag=(offset:number,text:string)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));};
  tag(0,"RIFF");view.setUint32(4,bytes.length-8,true);tag(8,"WAVE");tag(12,"fmt ");
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,RATE,true);view.setUint32(28,RATE*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  tag(36,"data");view.setUint32(40,count*2,true);
  for(let i=0;i<count;i++){
    const pos=i*inputRate/RATE,left=Math.floor(pos),weight=pos-left;
    const value=Math.max(-1,Math.min(1,(samples[left]||0)*(1-weight)+(samples[Math.min(left+1,samples.length-1)]||0)*weight));
    view.setInt16(44+i*2,Math.round(value*(value<0?32768:32767)),true);
  }
  return bytes;
}
export function audioBase64(bytes:Uint8Array){
  let text="";for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
export function combinedWav(clips:Uint8Array[]){
  const size=clips.reduce((n,c)=>n+Math.max(0,c.length-44),0);
  const out=new Uint8Array(44+size);
  if(!clips.length)return out;
  out.set(clips[0].subarray(0,44));let offset=44;
  for(const clip of clips){out.set(clip.subarray(44),offset);offset+=clip.length-44;}
  const view=new DataView(out.buffer);view.setUint32(4,out.length-8,true);view.setUint32(40,size,true);
  return out;
}
