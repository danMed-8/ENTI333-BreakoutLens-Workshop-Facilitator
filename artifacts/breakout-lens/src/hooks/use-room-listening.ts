import { useEffect, useRef, useState } from "react";
import { transcribeRoomAudio, updateRoomListening } from "@workspace/api-client-react";
import type { Workshop, RoomAudioInput } from "@workspace/api-client-react";
import { audioBase64, combinedWav, pcmWav } from "@/lib/audio";

type Status="idle"|"starting"|"listening"|"paused"|"stopped"|"error";
type Options={code:string;roomId:string;stage:number;interventionId?:string;onUpdate:(w:Workshop)=>void};
type Batch={input:RoomAudioInput;wav:Uint8Array};
const errorText=(error:unknown)=>{
  const e=error as {data?:{error?:string};message?:string};
  return e?.data?.error||e?.message||"Audio could not be saved. Retry or download the unsaved audio before leaving.";
};

export function useRoomListening(options:Options){
  const opts=useRef(options);opts.current=options;
  const owner=useRef({code:options.code,roomId:options.roomId});
  const mounted=useRef(true);
  const [status,setStatus]=useState<Status>("idle");
  const statusRef=useRef<Status>("idle");
  const [error,setError]=useState<string|null>(null),[pending,setPending]=useState(0),[level,setLevel]=useState(0),[elapsedSeconds,setElapsed]=useState(0);
  const [activeElsewhere,setElsewhere]=useState(false);
  const canStart=typeof window!=="undefined" && !!navigator.mediaDevices?.getUserMedia && !!window.AudioContext;
  const capture=useRef(""),sequence=useRef(0),queue=useRef<Batch[]>([]),processing=useRef(false),failed=useRef(false);
  const media=useRef<MediaStream|null>(null),context=useRef<AudioContext|null>(null),node=useRef<AudioNode|null>(null);
  const parts=useRef<Float32Array[]>([]),length=useRef(0),rate=useRef(16000),energy=useRef(0),batchMeta=useRef({stage:options.stage,interventionId:options.interventionId});
  const clock=useRef(0),lastMeter=useRef(0),heartbeat=useRef<ReturnType<typeof setInterval>|null>(null);
  const finishPacket=useRef<(()=>void)|null>(null);
  const startAttempt=useRef(0);
  const changeStatus=(s:Status)=>{statusRef.current=s;if(mounted.current)setStatus(s);};
  const showError=(s:string|null)=>{if(mounted.current)setError(s);};
  const countPending=()=>{if(mounted.current)setPending(queue.current.length);};
  const apply=(w:Workshop)=>{if(mounted.current)opts.current.onUpdate(w);};
  const lease=async(action:"start"|"heartbeat"|"pause"|"stop",captureId=capture.current)=>{
    const {code,roomId}=owner.current;
    const w=await updateRoomListening(code,roomId,{captureId,action});
    if(captureId===capture.current)apply(w);
  };
  const release=()=>{
    if(heartbeat.current){clearInterval(heartbeat.current);heartbeat.current=null;}
    media.current?.getTracks().forEach(t=>t.stop());media.current=null;
    node.current?.disconnect();node.current=null;
    void context.current?.close().catch(()=>{});context.current=null;
    if(mounted.current)setLevel(0);
  };
  const drainRef=useRef<()=>Promise<void>>(async()=>{});
  const flush=()=>{
    if(!length.current)return;
    const n=length.current,clips=parts.current;
    const rms=Math.sqrt(energy.current/n);
    parts.current=[];length.current=0;energy.current=0;
    if(n<rate.current*0.2 || rms<0.0015)return;
    const samples=new Float32Array(n);let offset=0;
    for(const part of clips){samples.set(part,offset);offset+=part.length;}
    const wav=pcmWav(samples,rate.current);
    queue.current.push({wav,input:{captureId:capture.current,sequence:sequence.current++,stage:batchMeta.current.stage,
      ...(batchMeta.current.interventionId?{interventionId:batchMeta.current.interventionId}:{}),audioBase64:audioBase64(wav)}});
    countPending();
    void drainRef.current();
  };
  const halt=async(next:"paused"|"stopped"|"error",message?:string)=>{
    const closingContext=context.current,closingCapture=capture.current;
    if(statusRef.current==="starting")++startAttempt.current;
    if(typeof AudioWorkletNode!=="undefined" && node.current instanceof AudioWorkletNode && context.current?.state==="running"){
      await new Promise<void>(resolve=>{
        const timer=setTimeout(()=>{finishPacket.current=null;resolve();},150);
        finishPacket.current=()=>{clearTimeout(timer);finishPacket.current=null;resolve();};
        (node.current as AudioWorkletNode).port.postMessage("flush");
      });
    }
    // A second stop may already have closed this context and started a new one.
    if(context.current!==closingContext)return;
    ++startAttempt.current;
    flush();release();changeStatus(next);
    if(message)showError(message);
    if(closingCapture)try{await lease(next==="stopped"?"stop":"pause",closingCapture);}catch{/* local mic has stopped regardless of network state */}
  };
  const drain=async()=>{
    if(processing.current||failed.current)return;
    processing.current=true;
    try{
      while(queue.current.length&&!failed.current){
        const batch=queue.current[0];
        try{
          const {code,roomId}=owner.current;
          const result=await transcribeRoomAudio(code,roomId,batch.input);
          queue.current.shift();countPending();apply(result.workshop);
        }catch(e){
          failed.current=true;
          // Retain this clip and any in-progress audio for retry/download.
          await halt("error",errorText(e));countPending();break;
        }
      }
    }finally{processing.current=false;}
  };
  drainRef.current=drain;
  const start=async()=>{
    if(statusRef.current==="listening"||statusRef.current==="starting")return;
    if(!canStart){showError("Microphone capture is not supported here. Try a current Chrome, Edge, Firefox or Safari browser.");return;}
    if(queue.current.length){showError("Unsaved audio is waiting to upload. Retry before starting again, or download a backup before leaving.");return;}
    changeStatus("starting");showError(null);setElsewhere(false);failed.current=false;
    const attempt=++startAttempt.current;
    try{
      const ac=new AudioContext({sampleRate:16000});context.current=ac;
      await ac.resume();
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
      if(!mounted.current||attempt!==startAttempt.current){stream.getTracks().forEach(t=>t.stop());return;}
      media.current=stream;rate.current=ac.sampleRate;
      const sessionCapture=crypto.randomUUID();capture.current=sessionCapture;sequence.current=0;
      await lease("start",sessionCapture);
      if(!mounted.current||attempt!==startAttempt.current){
        stream.getTracks().forEach(t=>t.stop());void lease("stop",sessionCapture).catch(()=>{});return;
      }
      const source=ac.createMediaStreamSource(stream);
      const sink=ac.createGain();sink.gain.value=0;sink.connect(ac.destination);
      const receive=(samples:Float32Array)=>{
        if(statusRef.current!=="listening"||attempt!==startAttempt.current)return;
        if(!length.current)batchMeta.current={stage:opts.current.stage,interventionId:opts.current.interventionId};
        parts.current.push(samples);length.current+=samples.length;
        let sum=0;for(const s of samples)sum+=s*s;energy.current+=sum;
        clock.current+=samples.length/rate.current;
        if(Date.now()-lastMeter.current>200){
          lastMeter.current=Date.now();
          if(mounted.current){setLevel(Math.min(1,Math.sqrt(sum/samples.length)*8));setElapsed(Math.floor(clock.current));}
        }
        if(length.current>=rate.current*20)flush();
        if(queue.current.length>=3)void halt("paused","Uploads are falling behind. Listening is paused to protect your unsaved audio. Wait for uploads or retry.");
      };
      let workletReady=false;
      if(ac.audioWorklet){
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{
          await Promise.race([
            ac.audioWorklet.addModule(`${import.meta.env.BASE_URL}room-capture.worklet.js`),
            new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error("Audio worklet initialization timed out")),3000);}),
          ]);
          workletReady=true;
        }catch{/* Some browser sandboxes expose AudioWorklet but cannot load it. */}
        finally{if(timer)clearTimeout(timer);}
      }
      if(!mounted.current||attempt!==startAttempt.current){stream.getTracks().forEach(t=>t.stop());return;}
      if(workletReady){
        const processor=new AudioWorkletNode(ac,"room-capture");
        processor.port.onmessage=e=>{if(e.data==="flushed")finishPacket.current?.();else receive(e.data as Float32Array);};
        source.connect(processor);processor.connect(sink);node.current=processor;
      }else{
        // Older browsers still support PCM capture; no browser speech service is used.
        const processor=ac.createScriptProcessor(4096,1,1);
        processor.onaudioprocess=e=>receive(new Float32Array(e.inputBuffer.getChannelData(0)));
        source.connect(processor);processor.connect(sink);node.current=processor;
      }
      stream.getTracks().forEach(track=>{track.onended=()=>{if(statusRef.current==="listening")void halt("error","The microphone disconnected. Reconnect it, save any pending audio, and resume.");};});
      changeStatus("listening");
      heartbeat.current=setInterval(()=>{void lease("heartbeat",sessionCapture).catch(e=>{
        if(attempt===startAttempt.current)void halt("error",errorText(e));
      });},15000);
    }catch(e){
      if(attempt!==startAttempt.current)return;
      release();
      if(capture.current)void lease("pause").catch(()=>{});
      const name=(e as {name?:string}).name;
      if((e as {status?:number}).status===409)setElsewhere(true);
      const message=name==="NotAllowedError"||name==="SecurityError"
        ?"Microphone access was blocked. Allow microphone access in your browser, or open this room in a separate tab and try again."
        :name==="NotFoundError"?"No microphone was found. Connect one and try again.":errorText(e);
      changeStatus("error");showError(message);
    }
  };
  const pause=async()=>{await halt("paused");};
  const stop=async()=>{await halt("stopped");await drain();};
  const retry=async()=>{
    if(processing.current)return;
    failed.current=false;showError(null);await drain();
    if(!queue.current.length&&statusRef.current==="error")changeStatus("paused");
  };
  const downloadPending=()=>{
    if(!queue.current.length)return;
    const bytes=combinedWav(queue.current.map(b=>b.wav));
    const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:"audio/wav"}));
    const a=document.createElement("a");a.href=url;a.download=`breakoutlens-unsaved-${opts.current.roomId}.wav`;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const methods=useRef({halt,flush,release,stop});methods.current={halt,flush,release,stop};
  useEffect(()=>{
    // End the current batch at a stage/question boundary, preserving capture metadata.
    methods.current.flush();
  },[options.stage,options.interventionId]);
  useEffect(()=>{
    mounted.current=true;
    const hidden=()=>{if(document.hidden&&statusRef.current==="listening")void methods.current.halt("paused","Listening paused because this tab was hidden. Return here and resume when ready.");};
    const unload=(e:BeforeUnloadEvent)=>{if(statusRef.current==="listening"||queue.current.length){e.preventDefault();e.returnValue="";}};
    const navigate=(event:MouseEvent)=>{
      const a=(event.target as Element)?.closest?.("a");
      if(!a || a.target==="_blank" || a.hasAttribute("download") || event.ctrlKey||event.metaKey||event.shiftKey)return;
      const target=new URL(a.href,window.location.href);
      if(target.pathname===location.pathname||target.origin!==location.origin)return;
      if(statusRef.current!=="listening"&&!queue.current.length)return;
      event.preventDefault();event.stopPropagation();
      if(!window.confirm("Stop listening and save pending transcript batches before leaving this room?"))return;
      void(async()=>{
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{
          await Promise.race([
            (async()=>{await methods.current.stop();while(processing.current)await new Promise(r=>setTimeout(r,100));})(),
            new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error("Save deadline reached")),25000);}),
          ]);
          if(!queue.current.length)window.location.assign(target.href);
          else showError("Audio has not been saved. Retry or download it before leaving.");
        }catch{showError("Saving is taking too long. You are still in this room; wait, retry, or download unsaved audio before leaving.");}
        finally{clearTimeout(timer);}
      })();
    };
    document.addEventListener("visibilitychange",hidden);window.addEventListener("beforeunload",unload);
    document.addEventListener("click",navigate,true);
    return()=>{
      mounted.current=false;
      document.removeEventListener("visibilitychange",hidden);window.removeEventListener("beforeunload",unload);
      document.removeEventListener("click",navigate,true);
      methods.current.flush();methods.current.release();
      if(capture.current)void lease("stop").catch(()=>{});
    };
  },[options.code,options.roomId]);
  return {status,start,pause,stop,retry,error,pending,elapsedSeconds,level,
    unsavedAudio:pending>0,downloadPending,canStart,activeElsewhere};
}
