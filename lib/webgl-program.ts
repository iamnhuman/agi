function compileShader(gl:WebGL2RenderingContext,type:number,source:string){
 const shader=gl.createShader(type);
 if(!shader)throw Error('Shader unavailable');
 gl.shaderSource(shader,source);
 gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
  const reason=gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw Error(reason||'Shader compile failed');
 }
 return shader;
}

export function createWebGLProgram(gl:WebGL2RenderingContext,vertex:string,fragment:string){
 const program=gl.createProgram();
 if(!program)throw Error('WebGL program unavailable');
 const shaders:WebGLShader[]=[];
 try{
  shaders.push(compileShader(gl,gl.VERTEX_SHADER,vertex));
  shaders.push(compileShader(gl,gl.FRAGMENT_SHADER,fragment));
  for(const shader of shaders)gl.attachShader(program,shader);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'WebGL link failed');
  return program;
 }catch(error){
  gl.deleteProgram(program);
  throw error;
 }finally{
  for(const shader of shaders)gl.deleteShader(shader);
 }
}
