/* Hair-level cut-out (MODNet, Apache 2.0) on ONNX Runtime Web (MIT), off the main thread.
   Computers with WebGPU use the full model; everything else runs the half-size one on the CPU. */
const V='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/', M='https://huggingface.co/Xenova/modnet/resolve/main/onnx/';
let ready=null;
async function init(gpu){
  const ort=await import(V+'ort.webgpu.min.mjs'); ort.env.wasm.wasmPaths=V; ort.env.wasm.numThreads=1; ort.env.logLevel='error';
  if(gpu && self.navigator.gpu && await navigator.gpu.requestAdapter().catch(()=>null)){
    try{ const s=await ort.InferenceSession.create(M+'model.onnx',{executionProviders:['webgpu']});
      await s.run({[s.inputNames[0]]:new ort.Tensor('float32',new Float32Array(3*512*512),[1,3,512,512])}); return {ort,s,ep:'webgpu'}; }catch(e){ console.warn('webgpu matte unavailable',e); } }
  return {ort,s:await ort.InferenceSession.create(M+'model_fp16.onnx',{executionProviders:['wasm']}),ep:'wasm'};
}
onmessage=async({data:q})=>{
  try{ const {ort,s,ep}=await (ready||(ready=init(q.gpu))); if(q.warm) return;
    const N=q.w*q.h, f=new Float32Array(N*3), d=q.px; for(let i=0;i<N;i++){ f[i]=d[i*4]/127.5-1; f[N+i]=d[i*4+1]/127.5-1; f[2*N+i]=d[i*4+2]/127.5-1; }
    const o=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',f,[1,3,q.h,q.w])}))[s.outputNames[0]], a=Float32Array.from(o.data); postMessage({id:q.id,a,ep},[a.buffer]);
  }catch(e){ ready=null; postMessage({id:q.id,err:String(e)}); } };
