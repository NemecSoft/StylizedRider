/**
 * ui/board —— 排行榜面板（按 Tab 或点右上角打开）。
 *
 * 读 net/leaderboard 的数据渲染列表，支持填名字后提交分数。
 * 接口不通时显示空态，不报错、不卡流程。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 21437–21504 行（已把 three 的压缩名还原）。
 */


var nu = 1.25,
  ru = 5.2,
  iu = 2.1,
  au = `
attribute float aPart;
uniform float uBend;
uniform vec3 uBendCenter;
varying vec2 vUv;
varying float vPart;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normal;
  vec2 dxz = wp.xz - uBendCenter.xz;
  wp.y += uBend * dot(dxz, dxz);            // (the valley curls up with distance, like everything else in it)
  vUv = uv;
  vPart = aPart;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
  ou = `
precision highp float;
uniform float uTime;
uniform float uAlive;
uniform float uGain;
varying vec2 vUv;
varying float vPart;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 gold = vec3(1.0, 0.66, 0.16);
  float a, cover;
  if (vPart < 0.5) {
    // the shaft: lit dust, brightest where the eye looks through most of it
    vec2 v = normalize(cameraPosition.xz - vW.xz);
    float thick = pow(abs(dot(normalize(vN.xz), v)), 1.25);
    float up = vUv.y;
    float fall = pow(1.0 - up, 0.8) * smoothstep(0.0, 0.03, up);
    float th = vUv.x * 6.2831853;
    float s1 = 0.5 + 0.5 * sin(th * 5.0 + up * 7.0 - uTime * 2.6);
    float s2 = 0.5 + 0.5 * sin(th * 9.0 - up * 11.0 + uTime * 1.7);
    float motes = pow(0.5 + 0.5 * sin(th * 17.0 + up * 31.0 - uTime * 4.0), 8.0);
    float heart = pow(thick, 5.0);                       // a white-hot core down the middle
    a = thick * fall * (0.62 + 0.38 * s1 * s2 + 0.6 * motes);
    gold = mix(gold, vec3(1.0, 0.93, 0.66), 0.75 * heart * fall);
    a *= 1.0 + 1.1 * heart;
    cover = 0.5;
  } else {
    // the rosette on the floor: two rings, eight turning petals, a hot heart
    float r = length(vUv);
    if (r > 1.0) discard;
    float th = atan(vUv.y, vUv.x);
    float ring = smoothstep(0.075, 0.0, abs(r - 0.9)) + 0.8 * smoothstep(0.05, 0.0, abs(r - 0.62 - 0.035 * sin(uTime * 2.2)));
    float petals = pow(abs(cos(th * 4.0 + uTime * 0.45)), 5.0) * smoothstep(0.9, 0.34, r) * smoothstep(0.06, 0.3, r) * 0.7;
    float rays = pow(abs(cos(th * 4.0 - uTime * 0.3 + 0.39)), 30.0) * smoothstep(0.62, 0.2, r) * 0.6;
    float core = exp(-r * r * 5.0) * 1.1;
    float wash = smoothstep(1.0, 0.5, r) * 0.22;         // the pool of light it stands in
    a = ring + petals + rays + core + wash;
    cover = 0.62;
  }
  // (laid over the picture rather than only added to it: on the pale stone of
  // a nave a purely additive light would not read as gold at all)
  float k = mix(0.25, 1.0, uAlive);
  gl_FragColor = vec4(gold * a * 2.1 * uGain * k, clamp(a * cover, 0.0, 0.9) * k);
}
`;

export { nu, ru, iu, au, ou };
