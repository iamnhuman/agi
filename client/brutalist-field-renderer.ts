import {createWebGLProgram} from '@/lib/webgl-program';
import screenVertex from './shaders/brutalist-screen.vert?raw';
import foilFragment from './shaders/brutalist-foil.frag?raw';
import printVertex from './shaders/brutalist-print.vert?raw';
import printFragment from './shaders/brutalist-print.frag?raw';
import lensFragment from './shaders/brutalist-lens.frag?raw';
import type {Camera, Point, Projection, Size} from './brutalist-field-layout';
import type {FieldPrint} from './brutalist-prints';

type Plate = {projection: Projection; print: FieldPrint};
export type FieldFrame = {
  size: Size; camera: Camera; pointer: Point; impact: Point; flow: Point; plates: Plate[];
  ribbonPhase: number; selected: number; hover: number; lift: number;
  radius: number; strength: number; pulse: number;
};

function printMesh() {
  const cells = 12;
  // A six-vertex face suffices when the entire print occupies a few pixels.
  const vertices: number[] = [-.07,-.07, 1.07,-.07, 1.07,1.07, -.07,-.07, 1.07,1.07, -.07,1.07];
  // A margin outside the print carries its soft shadow.
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    for (const [dx, dy] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      vertices.push((x + dx) / cells * 1.14 - .07, (y + dy) / cells * 1.14 - .07);
    }
  }
  return new Float32Array(vertices);
}

export function createFieldRenderer(gl: WebGL2RenderingContext) {
  const programs: WebGLProgram[] = [];
  const textures = new Map<FieldPrint, {id: WebGLTexture; revision: number; baseRevision: number}>();
  const buffer = gl.createBuffer();
  const scene = gl.createTexture();
  const target = gl.createFramebuffer();
  let width = 0, height = 0;
  function dispose(release = false) {
    for (const {id} of textures.values()) gl.deleteTexture(id);
    textures.clear();
    for (const id of programs) gl.deleteProgram(id);
    gl.deleteFramebuffer(target); gl.deleteTexture(scene); gl.deleteBuffer(buffer);
    if (release && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  function shader(vertex: string, fragment: string, names: string[]) {
    const id = createWebGLProgram(gl, vertex, fragment);
    programs.push(id);
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of names) uniforms[name] = gl.getUniformLocation(id, name);
    return {id, uniforms};
  }
  function bind(texture: WebGLTexture) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function bindPrint(print: FieldPrint) {
    let texture = textures.get(print);
    if (!texture) {
      const id = gl.createTexture();
      if (!id) throw Error('Print texture unavailable');
      texture = {id, revision: -1, baseRevision: -1};
      textures.set(print, texture);
      bind(id);
    } else gl.bindTexture(gl.TEXTURE_2D, texture.id);
    if (texture.revision !== print.revision) {
      if (texture.baseRevision === print.baseRevision && print.titlePatch) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, print.titlePatch.y, gl.RGBA, gl.UNSIGNED_BYTE, print.titlePatch.pixels);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, print.paper);
        texture.baseRevision = print.baseRevision;
      }
      texture.revision = print.revision;
    }
  }

  try {
    if (!buffer || !scene || !target) throw Error('Field framebuffer unavailable');
    const foil = shader(screenVertex, foilFragment, ['resolution', 'origin', 'pointer', 'phase', 'focus']);
    const plate = shader(printVertex, printFragment, ['resolution', 'quad[0]', 'pointer', 'flow', 'poster', 'light', 'shade', 'motion']);
    const lens = shader(screenVertex, lensFragment, ['resolution', 'scene', 'pointer', 'impact', 'flow', 'radius', 'strength', 'pulse']);
    const mesh = printMesh();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    bind(scene);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return {
      draw(frame: FieldFrame) {
        const {size, pointer, flow, lift} = frame;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) {
          width = gl.drawingBufferWidth; height = gl.drawingBufferHeight;
          gl.bindTexture(gl.TEXTURE_2D, scene);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete field framebuffer');
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.viewport(0, 0, width, height);
        gl.disable(gl.BLEND);
        gl.useProgram(foil.id);
        gl.uniform2f(foil.uniforms.resolution, size.width, size.height);
        gl.uniform2f(foil.uniforms.origin, frame.camera.x, frame.camera.y);
        gl.uniform2f(foil.uniforms.pointer, pointer.x, pointer.y);
        gl.uniform1f(foil.uniforms.phase, frame.ribbonPhase);
        gl.uniform1f(foil.uniforms.focus, lift);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(plate.id);
        gl.uniform1i(plate.uniforms.poster, 0);
        gl.uniform2f(plate.uniforms.resolution, size.width, size.height);
        gl.uniform2f(plate.uniforms.flow, flow.x, flow.y);
        gl.uniform2f(plate.uniforms.pointer, pointer.x, pointer.y);
        gl.uniform1f(plate.uniforms.motion, Math.min(1, Math.hypot(flow.x, flow.y)));
        for (const {projection, print} of frame.plates) {
          const index = projection.mount.index;
          bindPrint(print);
          gl.uniform2fv(plate.uniforms['quad[0]'], projection.corners);
          gl.uniform1f(plate.uniforms.light, index === frame.selected ? lift : index === frame.hover ? .9 : 0);
          gl.uniform1f(plate.uniforms.shade, index === frame.selected ? 1 : 1 - .46 * lift);
          if (print.paper.width <= 72) gl.drawArrays(gl.TRIANGLES, 0, 6);
          else gl.drawArrays(gl.TRIANGLES, 6, mesh.length / 2 - 6);
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.BLEND);
        gl.useProgram(lens.id);
        gl.bindTexture(gl.TEXTURE_2D, scene);
        gl.uniform1i(lens.uniforms.scene, 0);
        gl.uniform2f(lens.uniforms.resolution, size.width, size.height);
        gl.uniform2f(lens.uniforms.pointer, pointer.x, pointer.y);
        gl.uniform2f(lens.uniforms.impact, frame.impact.x, frame.impact.y);
        gl.uniform2f(lens.uniforms.flow, flow.x, flow.y);
        gl.uniform1f(lens.uniforms.radius, frame.radius);
        gl.uniform1f(lens.uniforms.strength, frame.strength);
        gl.uniform1f(lens.uniforms.pulse, frame.pulse);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      forget(print: FieldPrint) {
        const texture = textures.get(print);
        if (texture) gl.deleteTexture(texture.id);
        textures.delete(print);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function drawFlatRibbon(ctx: CanvasRenderingContext2D, frame: FieldFrame) {
  const {width, height} = frame.size;
  const phase = frame.ribbonPhase;
  const bendOffset = .32 * Math.sin(phase);
  const shiftX = Math.sin(frame.camera.x * .0008) * .45;
  const shiftY = Math.sin(frame.camera.y * .0011) * -.21;
  const sections = Math.max(48, Math.min(208, Math.ceil(width / 8)));
  const spine = [], radius = [];
  for (let i = 0; i <= sections; i++) {
    const x = (i / sections - .5) * 2 * width / height + shiftX;
    const twist = 1.48 * x + .48 + .31 * Math.sin(.83 * phase - .55 * x);
    const curve = .43 * Math.sin(1.9 * x - .66 + bendOffset) + .19 * x + .075 * Math.sin(1.12 * x + .74 * phase);
    spine.push((1 - curve + shiftY) * height / 2);
    radius.push(Math.hypot(.327 * Math.cos(twist), .074 * Math.sin(twist)) * height / 2);
  }
  const ribbon = new Path2D();
  for (let i = 0; i <= sections; i++) {
    const x = i * width / sections, y = spine[i] - radius[i];
    if (!i) ribbon.moveTo(x, y); else ribbon.lineTo(x, y);
  }
  for (let i = sections; i >= 0; i--) ribbon.lineTo(i * width / sections, spine[i] + radius[i]);
  ribbon.closePath();
  ctx.fillStyle = '#1b202e'; ctx.fill(ribbon);
  const highlights = ctx.createLinearGradient(0,0,width,height*.17);
  highlights.addColorStop(0,'#75829e'); highlights.addColorStop(.38,'#9da6ba');
  highlights.addColorStop(.64,'#87bea9'); highlights.addColorStop(1,'#a3a5c4');
  ctx.save(); ctx.strokeStyle = highlights; ctx.lineWidth = 1.15;
  for (let line = -21; line <= 21; line++) {
    const s = line / 21;
    ctx.beginPath();
    for (let i = 0; i <= sections; i++) {
      const a = i / sections;
      const cross = s + (1 - s*s) * .29 * Math.sin(a*5.6 - phase);
      const x = a * width, y = spine[i] + cross * radius[i];
      if (!i) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.globalAlpha = (.10 + .54 * Math.exp(-((s+.27)**2)*21) + .29 * s**8) * (1 - .4 * frame.lift);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFlatField(ctx: CanvasRenderingContext2D, frame: FieldFrame) {
  const {width, height} = frame.size;
  ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0);
  const ground = ctx.createLinearGradient(0, height, width, 0);
  ground.addColorStop(0, '#08090e');
  ground.addColorStop(.49, '#202631');
  ground.addColorStop(1, '#0c0d12');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  drawFlatRibbon(ctx,frame);
  for (const {projection, print} of frame.plates) {
    const c = projection.corners, paper = print.paper;
    for (const first of [true, false]) {
      const b = first ? 2 : 4, d = first ? 4 : 6;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c[0], c[1]); ctx.lineTo(c[b], c[b + 1]); ctx.lineTo(c[d], c[d + 1]); ctx.closePath();
      ctx.clip();
      const xx = first ? c[2] - c[0] : c[4] - c[6];
      const xy = first ? c[3] - c[1] : c[5] - c[7];
      const yx = first ? c[4] - c[2] : c[6] - c[0];
      const yy = first ? c[5] - c[3] : c[7] - c[1];
      ctx.transform(xx / paper.width, xy / paper.width, yx / paper.height, yy / paper.height, c[0], c[1]);
      ctx.beginPath(); ctx.roundRect(0, 0, paper.width, paper.height, paper.width * .052); ctx.clip();
      ctx.globalAlpha = projection.mount.index === frame.selected ? 1 : 1 - .35 * frame.lift;
      ctx.drawImage(paper, 0, 0);
      ctx.restore();
    }
  }
}
