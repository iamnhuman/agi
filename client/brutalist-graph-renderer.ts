import {createWebGLProgram} from '@/lib/webgl-program';
import vertex from './shaders/brutalist-fibres.vert?raw';
import fragment from './shaders/brutalist-fibres.frag?raw';
import {projectNode, samples, vertexAt, vertexStride, type GraphCamera, type GraphModel, type GraphPose} from './brutalist-graph-model';

export function fibreRenderer(gl: WebGL2RenderingContext) {
  const program = createWebGLProgram(gl, vertex, fragment);
  const geometry = gl.createBuffer(), indices = gl.createBuffer();
  function dispose() {
    gl.deleteBuffer(geometry);
    gl.deleteBuffer(indices);
    gl.deleteProgram(program);
  }
  if (!geometry || !indices) {
    dispose();
    throw Error('Graph buffer allocation failed');
  }
  const uniforms = Object.fromEntries(['resolution', 'center', 'yaw', 'pitch', 'roll', 'scale', 'density', 'chosen', 'isolate', 'time', 'weights', 'sway', 'layer', 'reveal']
    .map(name => [name, gl.getUniformLocation(program, name)]));
  let wireCount = 0, meshCount = 0, vertexCount = 0, nodeCount = 0;
  return {
    upload(model: GraphModel) {
      wireCount = model.wires.length;
      meshCount = model.mesh.length;
      nodeCount = model.nodes.length;
      vertexCount = model.vertices.length / vertexStride;
      gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
      gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, (wireCount + meshCount + nodeCount) * 4, gl.STATIC_DRAW);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, model.wires);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, wireCount * 4, model.mesh);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, (wireCount + meshCount) * 4, model.anchors);
    },
    draw(c: GraphCamera, pose: GraphPose, density: number, active: number, group: number, time: number, reveal: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(uniforms.resolution, c.width, c.height);
      gl.uniform2f(uniforms.center, c.cx, c.cy);
      gl.uniform2fv(uniforms.yaw, c.yaw);
      gl.uniform2fv(uniforms.pitch, c.pitch);
      gl.uniform2fv(uniforms.roll, c.roll);
      gl.uniform3fv(uniforms.weights, pose.weights);
      gl.uniform3fv(uniforms.sway, pose.sway);
      gl.uniform1f(uniforms.scale, c.scale);
      gl.uniform1f(uniforms.density, density);
      gl.uniform1f(uniforms.chosen, active);
      gl.uniform1f(uniforms.isolate, group);
      gl.uniform1f(uniforms.time, time);
      gl.uniform1f(uniforms.reveal, reveal);
      gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      for (let a = 0; a < 5; a++) {
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, a === 4 ? 4 : 3, gl.FLOAT, false, vertexStride * 4, a * 12);
      }
      gl.uniform1i(uniforms.layer, 0);
      gl.drawElements(gl.LINES, wireCount, gl.UNSIGNED_INT, 0);
      gl.uniform1i(uniforms.layer, 1);
      gl.drawElements(gl.LINES, meshCount, gl.UNSIGNED_INT, wireCount * 4);
      gl.uniform1i(uniforms.layer, 2);
      gl.drawArrays(gl.POINTS, 0, vertexCount);
      gl.uniform1i(uniforms.layer, 3);
      gl.drawElements(gl.POINTS, nodeCount, gl.UNSIGNED_INT, (wireCount + meshCount) * 4);
    }, dispose,
  };
}

export type ScreenPoint = ReturnType<typeof projectNode>;
export function drawFlatFibres(ctx: CanvasRenderingContext2D, model: GraphModel, camera: GraphCamera, pose: GraphPose,
  nodes: ScreenPoint[], active: number, group: number, time: number) {
  const [cluster, cloud, stream] = pose.weights;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = .85;
  const stride = samples + 1;
  for (let k = 0; k < model.mesh.length; k += 2) {
    const i = Math.floor(model.mesh[k] / stride), j = Math.floor(model.mesh[k + 1] / stride), n = model.nodes[i];
    if (group >= 0 && n.group !== group) continue;
    ctx.strokeStyle = model.groups[n.group].color;
    ctx.globalAlpha = .28 * cluster + .14 * cloud + .05 * stream;
    ctx.beginPath();
    ctx.moveTo(nodes[i].x, nodes[i].y);
    ctx.lineTo(nodes[j].x, nodes[j].y);
    ctx.stroke();
  }
  const step = camera.width < 620 ? 4 : 2;
  for (let i = 0; i < model.nodes.length; i++) {
    const n = model.nodes[i], visible = group < 0 || n.group === group;
    ctx.strokeStyle = ctx.fillStyle = model.groups[n.group].color;
    ctx.globalAlpha = visible ? i === active ? .88 : .20 * cluster + .07 * cloud + .23 * stream : .027;
    ctx.beginPath();
    for (let j = 0; j <= samples; j += step) {
      const p = projectNode(...vertexAt(model.vertices, i * stride + j, pose), camera);
      if (!j) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      if (visible && j % 8 === 0 && j > 0 && j < samples) ctx.fillRect(p.x, p.y, 1.5, 1.5);
    }
    ctx.stroke();
    if (!visible) continue;
    const p = nodes[i];
    ctx.globalAlpha = .25;
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === active ? 7 : 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = .93;
    ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    const along = ((time * (.20 + .07 * n.seed) + n.seed) % 1) * samples;
    const k = Math.floor(along), frac = along - k;
    const a = vertexAt(model.vertices, i * stride + k, pose), b = vertexAt(model.vertices, i * stride + Math.min(samples, k + 1), pose);
    const spark = projectNode(a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac, camera);
    ctx.globalAlpha = .8;
    ctx.fillRect(spark.x - 1, spark.y - 1, 2.4, 2.4);
  }
  ctx.restore();
}
