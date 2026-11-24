import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeAudioBatch } from "./audio-input";
function wav(seconds:number,amplitude=0){
  const bytes=Buffer.alloc(44+seconds*32000);
  bytes.write("RIFF",0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write("WAVEfmt ",8);
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(16000,24);bytes.writeUInt32LE(32000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
  bytes.write("data",36);bytes.writeUInt32LE(bytes.length-44,40);
  for(let i=44;i<bytes.length;i+=2)bytes.writeInt16LE(Math.round(Math.sin(i)*amplitude),i);
  return bytes;
}
test("canonical room audio is accepted, while silence is detected without AI",()=>{
  assert.equal(decodeAudioBatch(wav(1).toString("base64")).silent,true);
  const input=decodeAudioBatch(wav(20,4000).toString("base64"));
  assert.equal(input.seconds,20);assert.equal(input.silent,false);
});
test("corrupt payloads, false headers, oversized clips and stereo are rejected",()=>{
  assert.throws(()=>decodeAudioBatch("not an audio file!"));
  const invalid=wav(1);invalid.writeUInt16LE(2,22);
  assert.throws(()=>decodeAudioBatch(invalid.toString("base64")));
  const badLength=wav(1);badLength.writeUInt32LE(5,40);
  assert.throws(()=>decodeAudioBatch(badLength.toString("base64")));
  assert.throws(()=>decodeAudioBatch(wav(26).toString("base64")));
});
