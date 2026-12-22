// Draws the heme as outlined balls and sticks on a WebGL2 canvas with a clear background.
import { AWAY, BONDS, FIRST_OXYGEN, FRAMES, IRON } from "./heme";
import { BLUSH, IRON_RED, LINE } from "./palette";

type Vec = [number, number, number];
export type Turn = [Vec, Vec, Vec];

/** Half the width of the square view, in ångströms, and the point it centres on. */
const HALF = 8.6;
const CENTRE = { x: 1.6, y: 0 };
/** Half the depth range; atoms past it are clipped. */
const DEEP = 16;

const ATOMS = FRAMES[0].length / 3;
const HOLLOW = 0;
const OXYGEN = 1;
const IRON_FILL = 2;

const glsl = (hex: string) =>
  `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4))})`;

const HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";

const WRITE = `
layout(location=0) out vec4 oShape;
layout(location=1) out vec4 oKind;
// kind: which shape, and how it is filled.
void put(vec3 n, float z, vec2 kind) {
  float t = clamp(z / ${DEEP.toFixed(1)} * .5 + .5, 0., 1.);
  gl_FragDepth = 1. - t;
  oShape = vec4(n.xy * .5 + .5, floor(t * 255.) / 255., fract(t * 255.));
  oKind = vec4(kind / 255., 0., 1.);
}`;

const BALL_VERTEX = `
uniform vec4 uView;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 ball;
layout(location=2) in vec2 kind;
out vec2 vAt; flat out vec4 vBall; flat out vec2 vKind;
void main() {
  vAt = corner * 1.05; vBall = ball; vKind = kind;
  gl_Position = vec4((ball.xy + vAt * ball.w - uView.zw) * uView.xy, 0., 1.);
}`;

const BALL_FRAGMENT = `${WRITE}
in vec2 vAt; flat in vec4 vBall; flat in vec2 vKind;
void main() {
  float k = 1. - dot(vAt, vAt);
  if (k < 0.) discard;
  float h = sqrt(k);
  put(vec3(vAt, h), vBall.z + h * vBall.w, vKind);
}`;

const STICK_VERTEX = `
uniform vec4 uView;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 from;
layout(location=2) in vec3 to;
layout(location=3) in vec2 kind;
out vec2 vAt; flat out vec4 vFrom; flat out vec4 vAlong; flat out vec3 vFlat; flat out vec2 vKind;
void main() {
  vec3 along = to - from.xyz;
  float size = max(length(along), 1e-4);
  along /= size;
  float lean = length(along.xy);
  vec2 way = lean > 1e-3 ? along.xy / lean : vec2(1., 0.);
  vAt = vec2(corner.x < 0. ? -from.w : size * lean + from.w, corner.y * from.w);
  vFrom = from; vAlong = vec4(along, size); vFlat = vec3(way, lean); vKind = kind;
  vec2 at = from.xy + way * vAt.x + vec2(-way.y, way.x) * vAt.y;
  gl_Position = vec4((at - uView.zw) * uView.xy, 0., 1.);
}`;

const STICK_FRAGMENT = `${WRITE}
in vec2 vAt; flat in vec4 vFrom; flat in vec4 vAlong; flat in vec3 vFlat; flat in vec2 vKind;
void main() {
  if (vFlat.z < 2e-3) discard;
  float r = vFrom.w;
  float h = sqrt(max(r * r - vAt.y * vAt.y, 0.));
  vec3 side = vec3(-vFlat.y, vFlat.x, 0.);
  vec3 up = cross(side, vAlong.xyz);
  if (up.z < 0.) up = -up;
  float along = (vAt.x - h * dot(up.xy, vFlat.xy)) / vFlat.z;
  if (along < 0. || along > vAlong.w) discard;
  put((side * vAt.y + up * h) / r, vFrom.z + vAlong.z * along + up.z * h, vKind);
}`;

const SHADE_VERTEX = `
layout(location=0) in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;

const SHADE_FRAGMENT = `
uniform sampler2D uShape;
uniform sampler2D uKind;
/** Pixels in a CSS pixel. */
uniform float uPixel;
out vec4 o;
const vec3 FIELD = ${glsl(BLUSH)};
const vec3 LINE = ${glsl(LINE)};
const vec3 IRON = ${glsl(IRON_RED)};
ivec2 inside(ivec2 p) { return clamp(p, ivec2(0), textureSize(uShape, 0) - 1); }
vec4 kind(ivec2 p) { return texelFetch(uKind, inside(p), 0); }
float depth(ivec2 p) {
  vec4 s = texelFetch(uShape, inside(p), 0);
  return kind(p).a < .5 ? -99. : ((s.z * 255. + s.w) / 255. * 2. - 1.) * ${DEEP.toFixed(1)};
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = kind(p);
  float z = depth(p);
  float nearest = z;
  float seam = 0.;
  float rim = 0.;
  float solid = here.g;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * .3927;
    vec2 way = vec2(cos(a), sin(a)) * uPixel;
    ivec2 q = p + ivec2(round(way * .55));
    vec4 there = kind(q);
    seam += there.a != here.a || abs(there.r - here.r) > .002 ? 1. : 0.;
    solid = max(solid, there.g);
    ivec2 f = p + ivec2(round(way * .95));
    float d = depth(f);
    rim += abs(d - z) > .9 ? 1. : 0.;
    nearest = max(nearest, max(d, depth(q)));
  }
  float line = max(smoothstep(.5, 5., seam), smoothstep(.5, 5., rim));
  float near = smoothstep(-6., 5., nearest);
  vec3 ink = mix(FIELD, LINE, solid > 0. ? 1. : mix(.42, 1., near));
  if (here.a < .5) { o = vec4(ink * line, line); return; }
  float fill = here.g * 255.;
  vec3 c = mix(FIELD, LINE, mix(.03, .15, near));
  if (fill > 1.5) c = IRON;
  else if (fill > .5) c = LINE;
  o = vec4(mix(c, ink, line), 1.);
}`;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ball and stick instances for a view of the molecule. `bound` runs from 0, oxygen waiting, to 1. */
function shapesOf(turn: Turn, bound: number) {
  const at = bound * (FRAMES.length - 1);
  const k = Math.min(FRAMES.length - 2, Math.floor(at));
  const [from, to] = [FRAMES[k], FRAMES[k + 1]];
  const atoms = Array.from({ length: ATOMS }, (_, i) => {
    const v = [0, 1, 2].map(
      (j) =>
        (mix(from[i * 3 + j], to[i * 3 + j], at - k) +
          (i >= FIRST_OXYGEN ? AWAY[j] * (1 - bound) ** 2 : 0)) /
        100,
    );
    return turn.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  });

  const fillOf = (i: number) =>
    i === IRON ? IRON_FILL : i >= FIRST_OXYGEN ? OXYGEN : HOLLOW;
  const balls = atoms.flatMap((a, i) => [
    ...a,
    i === IRON ? mix(0.68, 0.58, bound) : i >= FIRST_OXYGEN ? 0.5 : 0.32,
    i,
    fillOf(i),
  ]);
  const sticks: number[] = [];
  let id = ATOMS;
  const stick = (
    a: number,
    b: number,
    r: number,
    u: number,
    v: number,
    fill: number,
  ) =>
    sticks.push(
      ...atoms[a].map((x, j) => mix(x, atoms[b][j], u)),
      r,
      ...atoms[a].map((x, j) => mix(x, atoms[b][j], v)),
      id++,
      fill,
    );
  for (const [a, b, kind] of BONDS) {
    if (kind === 2)
      for (let i = 1; i < 6; i++)
        stick(a, b, 0.08, i / 6 - 0.045, i / 6 + 0.045, OXYGEN);
    else if (a >= FIRST_OXYGEN) stick(a, b, 0.2, 0, 1, OXYGEN);
    else stick(a, b, kind ? 0.1 : 0.17, 0, 1, HOLLOW);
  }
  return { balls, sticks };
}

/** Throws where WebGL2 is missing. */
export function createHemeRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) throw new Error("WebGL2 is not available");

  const program = (vertex: string, fragment: string) => {
    const p = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, HEAD + source);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(
        gl.getProgramInfoLog(p) || "The heme shaders didn't link",
      );
    return p;
  };
  const ball = program(BALL_VERTEX, BALL_FRAGMENT);
  const stick = program(STICK_VERTEX, STICK_FRAGMENT);
  const shade = program(SHADE_VERTEX, SHADE_FRAGMENT);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const instances = (sizes: number[]) => {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    const each = sizes.reduce((a, b) => a + b, 0);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(
        i + 1,
        size,
        gl.FLOAT,
        false,
        each * 4,
        offset * 4,
      );
      gl.vertexAttribDivisor(i + 1, 1);
      offset += size;
    });
    return (data: number[]) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / each);
    };
  };
  const drawBalls = instances([4, 2]);
  const drawSticks = instances([4, 3, 2]);
  const drawScreen = instances([1]);

  const frame = gl.createFramebuffer();
  const textures = [gl.createTexture(), gl.createTexture()];
  const depth = gl.createRenderbuffer();
  const resize = (w: number, h: number) => {
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    textures.forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        w,
        h,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0 + i,
        gl.TEXTURE_2D,
        texture,
        0,
      );
    });
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      depth,
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  };

  return {
    /** `w` and `h` are CSS pixels. */
    draw(turn: Turn, bound: number, w: number, h: number) {
      if (!w || !h || gl.isContextLost()) return;
      // The shaders don't antialias; the browser scaling the canvas down does.
      const px = Math.min(3, Math.max(2, devicePixelRatio * 1.5));
      resize(Math.round(w * px), Math.round(h * px));
      const scale = Math.min(w, h) / (2 * HALF);
      const { balls, sticks } = shapesOf(turn, bound);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.clearColor(0, 0, 0, 0);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (const [p, drawShapes, data] of [
        [ball, drawBalls, balls],
        [stick, drawSticks, sticks],
      ] as const) {
        gl.useProgram(p);
        gl.uniform4f(
          gl.getUniformLocation(p, "uView"),
          (2 * scale) / w,
          (2 * scale) / h,
          CENTRE.x,
          CENTRE.y,
        );
        drawShapes(data);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shade);
      gl.uniform1i(gl.getUniformLocation(shade, "uShape"), 0);
      gl.uniform1i(gl.getUniformLocation(shade, "uKind"), 1);
      gl.uniform1f(gl.getUniformLocation(shade, "uPixel"), px);
      drawScreen([0]);
    },
  };
}
