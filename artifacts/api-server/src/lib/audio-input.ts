import { HttpError } from "./http-error";

// Accept the canonical 16kHz mono PCM WAV emitted by our capture hook, not
// arbitrary media containers. There is no need to retain or transcode audio.
export function decodeAudioBatch(base64:string){
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new HttpError(400,"Invalid audio encoding.");
  const wav=Buffer.from(base64,"base64");
  if(wav.length<46 || wav.length>800044 || wav.toString("ascii",0,4)!=="RIFF" ||
     wav.toString("ascii",8,12)!=="WAVE" || wav.toString("ascii",12,16)!=="fmt " ||
     wav.readUInt32LE(16)!==16 || wav.readUInt16LE(20)!==1 || wav.readUInt16LE(22)!==1 ||
     wav.readUInt32LE(24)!==16000 || wav.readUInt32LE(28)!==32000 ||
     wav.readUInt16LE(32)!==2 || wav.readUInt16LE(34)!==16 ||
     wav.toString("ascii",36,40)!=="data" || wav.readUInt32LE(40)!==wav.length-44 ||
     wav.readUInt32LE(4)!==wav.length-8 || (wav.length-44)%2)
    throw new HttpError(400,"Expected a short 16kHz mono PCM WAV audio batch.");
  let energy=0;
  for(let offset=44;offset<wav.length;offset+=2){const n=wav.readInt16LE(offset)/32768;energy+=n*n;}
  return {wav,seconds:(wav.length-44)/32000,silent:Math.sqrt(energy/((wav.length-44)/2))<0.0015};
}
