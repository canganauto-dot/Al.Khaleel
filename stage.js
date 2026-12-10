'use strict';

// The approved, registered vector layers make one relief. The contours give the metal depth.
(() => {
  const art = document.querySelector('.hero-art');
  const mark = art.querySelector('.metal-mark');
  const reduced = () => !document.documentElement.classList.contains('motion');
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);
  const makeGL = canvas => canvas.getContext('webgl', {alpha:true, antialias:true, premultipliedAlpha:true, powerPreference:'low-power'});
  function program(gl, vert, frag) {
    const shaders = [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]].map(([type,code]) => {
      const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error('Shader unavailable');
      return s;
    });
    const p=gl.createProgram();shaders.forEach(s=>gl.attachShader(p,s));gl.linkProgram(p);
    shaders.forEach(s=>gl.deleteShader(s));
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error('Model program unavailable');
    return p;
  }
  function gpuBuffer(gl, data) {
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return buffer;
  }
  function resize(gl) {
    const canvas=gl.canvas, box=canvas.getBoundingClientRect();
    const width=Math.max(1,Math.round(box.width*pixelRatio())), height=Math.max(1,Math.round(box.height*pixelRatio()));
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);
  }
  function layout(gl,p,fields) {
    let offset=0;const stride=4*fields.reduce((n,f)=>n+f[1],0);
    fields.forEach(([name,size])=>{
      const id=gl.getAttribLocation(p,name);
      if(id>=0){gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,size,gl.FLOAT,false,stride,offset);}
      offset+=4*size;
    });
  }
  const reliefVert=`
    attribute vec3 pos;attribute vec2 uv;attribute vec3 normal;
    uniform vec2 scale;uniform float depth;
    uniform float cameraYaw;uniform float cameraPitch;
    varying vec2 tex; varying vec3 sideNormal;
    vec3 aroundY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
    vec3 aroundX(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
    void main(){
      vec3 local=pos+vec3(0.,0.,depth);
      vec3 v=aroundX(aroundY(local,cameraYaw),cameraPitch);
      sideNormal=aroundX(aroundY(normal,cameraYaw),cameraPitch);
      float perspective=1.-v.z*.13;
      gl_Position=vec4(v.x*scale.x,v.y*scale.y,-v.z*.5,perspective);
      tex=uv;
    }`;
  const reliefFrag=`
    precision mediump float;uniform sampler2D paint;uniform int face;
    varying vec2 tex;varying vec3 sideNormal;
    void main(){
      if(face==1){
        vec4 c=texture2D(paint,tex);if(c.a<.025) discard;
        gl_FragColor=c;
      }else{
        float light=.22+.78*abs(dot(normalize(sideNormal),normalize(vec3(-.55,.72,.55))));
        gl_FragColor=vec4(mix(vec3(.19,.115,.045),vec3(.81,.63,.33),light*.79),1.);
      }
    }`;
  const ratio=958.0556/1238.0556;
  const reliefParts=['left','right','sword','ribbons','word'];
  function reliefGeometry(source) {
    // Draw each opaque silhouette as a textured face and a ring of outward-facing side quads.
    const tmp=document.createElement('canvas');tmp.width=310;tmp.height=Math.round(tmp.width/ratio);
    const ctx=tmp.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,tmp.width,tmp.height);
    const {width:w,height:h}=tmp, alpha=ctx.getImageData(0,0,w,h).data;
    const filled=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&alpha[4*(y*w+x)+3]>=108;
    const verts=[], xyz=(x,y,z,nx,ny)=>[(x/w-.5)*2*ratio,1-y/h*2,z,x/w,y/h,nx,ny,0];
    function edge(ax,ay,bx,by,nx,ny) {
      const a=xyz(ax,ay,0,nx,ny),b=xyz(bx,by,0,nx,ny),c=xyz(ax,ay,-.018,nx,ny),d=xyz(bx,by,-.018,nx,ny);
      verts.push(...a,...b,...d,...a,...d,...c);
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(filled(x,y)){
      if(!filled(x-1,y))edge(x,y,x,y+1,-1,0);
      if(!filled(x+1,y))edge(x+1,y+1,x+1,y,1,0);
      if(!filled(x,y-1))edge(x+1,y,x,y,0,1);
      if(!filled(x,y+1))edge(x,y+1,x+1,y+1,0,-1);
    }
    const sides=verts.length/8;
    const front=(u,v)=>[(u-.5)*2*ratio,1-v*2,0,u,v,0,0,1];
    [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]].forEach(([u,v])=>verts.push(...front(u,v)));
    return {verts,sides};
  }
  const camera={x:0,y:0};
  let drawRelief=()=>{};
  async function startRelief(canvas) {
    const gl=makeGL(canvas);if(!gl)return;
    const p=program(gl,reliefVert,reliefFrag), uniforms={};
    ['scale','depth','cameraYaw','cameraPitch','face','paint'].forEach(k=>uniforms[k]=gl.getUniformLocation(p,k));
    const parts=[];
    for(const key of reliefParts){
      const image=art.querySelector('.piece-'+key);await image.decode();
      const face=document.createElement('canvas');face.width=850;face.height=Math.round(850/ratio);
      face.getContext('2d').drawImage(image,0,0,face.width,face.height);
      const {verts,sides}=reliefGeometry(face);
      const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,face);
      parts.push({buffer:gpuBuffer(gl,verts),sides,texture});
    }
    drawRelief=()=>{
      resize(gl);const w=canvas.clientWidth,h=canvas.clientHeight;
      const fitted=Math.min(h,w/ratio);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(p);gl.uniform2f(uniforms.scale,fitted/w,fitted/h);
      gl.uniform1f(uniforms.cameraYaw,reduced()?0:camera.x*.063);gl.uniform1f(uniforms.cameraPitch,reduced()?0:camera.y*.035);
      parts.forEach((part,index)=>{
        gl.bindBuffer(gl.ARRAY_BUFFER,part.buffer);layout(gl,p,[['pos',3],['uv',2],['normal',3]]);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,part.texture);gl.uniform1i(uniforms.paint,0);
        gl.uniform1f(uniforms.depth,index*.009);
        gl.uniform1i(uniforms.face,0);gl.drawArrays(gl.TRIANGLES,0,part.sides);
        gl.uniform1i(uniforms.face,1);gl.drawArrays(gl.TRIANGLES,part.sides,6);
      });
      mark.classList.add('model-ready');
    };
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();mark.classList.remove('model-ready');drawRelief=()=>{};});
    canvas.addEventListener('webglcontextrestored',()=>startRelief(canvas).catch(()=>mark.classList.remove('model-ready')),{once:true});
    drawRelief();
  }
  let pending=false;
  function frame() {if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;drawRelief();});}
  const model=document.createElement('canvas');model.className='relief-model';model.setAttribute('aria-hidden','true');mark.append(model);
  const buildRelief=()=>startRelief(model).catch(()=>mark.classList.remove('model-ready'));
  if('requestIdleCallback' in window) requestIdleCallback(buildRelief,{timeout:900});else setTimeout(buildRelief,100);
  new ResizeObserver(frame).observe(art);
  art.addEventListener('firm-pose',frame);
  art.addEventListener('pointermove',e=>{
    if(reduced()||matchMedia('(pointer:coarse)').matches||art.dataset.departing==="true")return;
    const r=art.getBoundingClientRect();camera.x=(e.clientX-r.left)/r.width*2-1;camera.y=(e.clientY-r.top)/r.height*2-1;frame();
  });
  art.addEventListener('pointerleave',()=>{camera.x=0;camera.y=0;frame();});
})();
