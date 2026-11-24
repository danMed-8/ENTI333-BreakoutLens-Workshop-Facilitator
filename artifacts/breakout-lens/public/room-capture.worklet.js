class RoomCapture extends AudioWorkletProcessor {
  constructor(){
    super();this.buffer=new Float32Array(4096);this.offset=0;
    this.port.onmessage=event=>{
      if(event.data==="flush"){
        if(this.offset)this.port.postMessage(this.buffer.slice(0,this.offset));
        this.buffer=new Float32Array(4096);this.offset=0;
        this.port.postMessage("flushed");
      }
    };
  }
  process(inputs){
    const channels=inputs[0];
    if(channels&&channels.length&&channels[0]){
      const frames=channels[0].length;
      for(let i=0;i<frames;i++){
        let value=0;for(const channel of channels)value+=channel[i]||0;
        this.buffer[this.offset++]=value/channels.length;
        if(this.offset===this.buffer.length){
          this.port.postMessage(this.buffer,[this.buffer.buffer]);
          this.buffer=new Float32Array(4096);this.offset=0;
        }
      }
    }
    return true;
  }
}
registerProcessor("room-capture",RoomCapture);
