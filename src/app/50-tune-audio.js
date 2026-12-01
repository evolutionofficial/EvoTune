/* EvoTune: microphone input. Raw signal on purpose: echo cancellation, noise suppression and auto gain
   are all OFF, because they distort pitch and level. */
const TuneMic=(()=>{
  let ctx=null,stream=null,an=null,buf=null;
  const api={
    get on(){return !!an},
    get sampleRate(){return ctx?ctx.sampleRate:48000},
    async start(){
      if(an)return;
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('nomic');
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}});
      /* open the audio context at the microphone's own sample rate when the browser tells us, so nothing is resampled */
      let rate=0;try{rate=stream.getAudioTracks()[0].getSettings().sampleRate||0}catch(e){}
      const AC=window.AudioContext||window.webkitAudioContext;
      try{ctx=rate?new AC({latencyHint:'interactive',sampleRate:rate}):new AC({latencyHint:'interactive'})}catch(e){ctx=new AC({latencyHint:'interactive'})}
      if(ctx.state==='suspended')await ctx.resume();
      const src=ctx.createMediaStreamSource(stream);
      an=ctx.createAnalyser();an.fftSize=4096;an.smoothingTimeConstant=0;
      src.connect(an);buf=new Float32Array(an.fftSize);
    },
    /* pause/resume keep the permission and the stream (no new prompt) but stop the clock and the work */
    async resume(){if(ctx&&ctx.state!=='running'){try{await ctx.resume()}catch(e){}}if(stream)stream.getAudioTracks().forEach(t=>t.enabled=true)},
    async pause(){if(stream)stream.getAudioTracks().forEach(t=>t.enabled=false);if(ctx&&ctx.state==='running'){try{await ctx.suspend()}catch(e){}}},
    get trackRate(){try{return stream?stream.getAudioTracks()[0].getSettings().sampleRate||0:0}catch(e){return 0}},
    get running(){return !!ctx&&ctx.state==='running'},
    read(){if(!an)return null;an.getFloatTimeDomainData(buf);return buf},
    stop(){
      if(stream)stream.getTracks().forEach(t=>t.stop());
      if(ctx)ctx.close();
      ctx=stream=an=buf=null;
    }
  };
  return api;
})();
