/* Worlex aurora: folds of light that rise from the foot of the page and climb its sides, breaking up into
   a field of small dots where they fade. Pressing a button sends a ring of light through it.
   Drawn on the graphics chip. dither.js starts it and falls back to its own drawing if this can't run. */
(function () {
  if (window.WXAurora) return;
  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 R;uniform float T,S,L,E;uniform vec3 K,A,B,H;uniform vec2 M;uniform vec3 P[3];',
    'float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
    // one fold of cloth: bright along its crest, soft on one side
    'float fold(float d,float w){return d>0.?exp(-d*d/(w*w*9.)):exp(-d*d/(w*w));}',
    'void main(){',
    ' vec2 c=gl_FragCoord.xy/S;vec2 u=c/R;float as=R.x/R.y;',        // c: page pixels from the bottom left
    ' float w=min(R.x,R.y*1.7);float x=(u.x-.5)*as;float t=T;',
    // distance from the foot and from both sides
    ' float side=min(u.x,1.-u.x)*R.x/min(w,900.);',
    ' float climb=.34+.10*sin(t*.23)+.05*sin(t*.41+1.);',
    ' float sway=n(vec2(x*1.6+t*.10,t*.13))*.26-.10;',
    ' float foot=u.y-sway*.7;',
    ' float g=exp(-max(foot,0.)*mix(5.6,4.6,L))+.62*exp(-side*6.5)*smoothstep(1.02,.05,u.y-climb*.5);',
    ' vec2 q=vec2(x*1.25,u.y*1.5);',
    ' float a1=n(q*1.3+vec2(t*.09,-t*.12)),a2=n(q*1.9+vec2(-t*.11,t*.07)+a1*1.4);',
    // folds
    ' float f=0.,m=0.;',
    ' for(int i=0;i<5;i++){float k=float(i);',
    '  float y=.05+k*.062+.10*sin(x*(1.5+k*.33)+t*(.26+k*.05)+k*1.9)+.17*(a2-.5)+x*x*(.10+.03*k);',
    '  float r=fold(u.y-y,.011+.005*k);f+=r*(.60-.07*k);m+=r*sin(k*1.7+x*1.3+t*.2);}',
    // tall curtains at the sides
    ' float cu=pow(.5+.5*sin((u.x*R.x/min(w,900.))*17.+a1*7.+sin(u.y*4.+t*.4)*1.3+t*.3),5.);',
    ' f+=cu*.55*exp(-side*5.)*smoothstep(.95,.15,u.y);',
    // pointer warms the light near it
    ' vec2 pd=(c-M)/360.;float warm=exp(-dot(pd,pd))*.13;',
    // rings from presses
    ' float ring=0.;for(int i=0;i<3;i++){float ag=P[i].z;if(ag<1.6){float d=length(c-P[i].xy);float rr=ag*760.;float e=(d-rr)/(26.+ag*46.);ring+=exp(-e*e)*(1.-ag/1.6)*.55;}}',
    ' float glow=g*mix(.16+.62*a1*a1,.42+.62*a1,L)+f*(.34+.85*g)+ring+warm+E*g*.5;',
    // the fading edge breaks into dots
    ' float cs=6.;vec2 dc=c/cs;dc.x+=mod(floor(dc.y),2.)*.5;vec2 cell=fract(dc)-.5;',
    ' float band=smoothstep(.03,.22,glow)*(1.-smoothstep(.34,.75,glow));',
    ' float rad=.10+.36*smoothstep(.03,.42,glow);float dotm=1.-smoothstep(rad-.09,rad+.09,length(cell));',
    ' float hue=clamp(.5+.62*sin(x*1.7+t*.17+a2*2.4)+m*.34,0.,1.);vec3 col=mix(A,B,hue);',
    ' vec3 o;',
    ' if(L<.5){',
    '  o=K+col*glow*.78+col*band*dotm*.26;o=mix(o,o+H*.5,smoothstep(.82,1.7,glow)*.62);',
    '  o=1.-exp(-o*1.18);',
    ' }else{',
    '  float k=clamp(glow*.62,0.,.74);o=mix(K,mix(col,vec3(1.),.24),k);o=mix(o,mix(col,vec3(1.),.05),band*dotm*.24);',
    '  float top=smoothstep(.45,1.,u.y)*(.35+.4*a2);o=mix(o,mix(H,vec3(1.),.35),top*.55);',
    ' }',
    ' o+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)/160.;',                 // grain, so slow gradients don't band
    ' gl_FragColor=vec4(o,1.);}'
  ].join('\n');

  function make(cv) {
    var gl = null, opt = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
    try { gl = cv.getContext('webgl', opt); } catch (e) {}
    if (!gl) return null;
    var shown = false, U = {}, scale = 1, W = 1, H = 1, M = [-9999, -9999], to = [-9999, -9999], rings = [], look = null, lost = false;
    var now = null, slow = 0, fast = 0, lastDraw = 0;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    function build() {
      var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return false;
      var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var l = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
      ['R', 'T', 'S', 'L', 'E', 'K', 'A', 'B', 'H', 'M', 'P'].forEach(function (k) { U[k] = gl.getUniformLocation(p, k); });
      return true;
    }
    if (!build()) return null;
    // Changing a canvas's size wipes it, so the change waits for the next drawing: the page never shows a black frame.
    var stale = true;
    function size() { stale = true; }
    function fit() {
      stale = false;
      W = innerWidth; H = innerHeight;
      var cap = Math.min(1, Math.sqrt(1300000 / (W * H)));           // never more than about 1.3 million pixels
      var s = Math.max(0.4, cap * scale);
      var w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, cv.width, cv.height);
    }
    function mix3(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
    function v3(c) { return [c[0] / 255, c[1] / 255, c[2] / 255]; }
    // c: { light, k, a, b, h }. Colours melt from the old palette to the new one.
    function colours(c, atOnce) {
      look = { light: c.light, k: v3(c.k), a: v3(c.a), b: v3(c.b), h: v3(c.h) };
      if (!now || atOnce || now.light !== look.light) now = { light: look.light, k: look.k, a: look.a, b: look.b, h: look.h };
    }
    function draw(ms, still) {
      if (lost || !now) return;
      if (stale) fit();
      ['k', 'a', 'b', 'h'].forEach(function (n) { now[n] = still ? look[n] : mix3(now[n], look[n], 0.07); });
      M[0] += (to[0] - M[0]) * 0.08; M[1] += (to[1] - M[1]) * 0.08;
      var P = new Float32Array(9), push = 0;
      for (var i = 0; i < 3; i++) {
        var r = rings[i], age = r && !still ? (ms - r.t) / 1000 : 9;
        P[i * 3] = r ? r.x : 0; P[i * 3 + 1] = r ? r.y : 0; P[i * 3 + 2] = age;
        if (age < 1.6) push = Math.max(push, 1 - age / 1.6);
      }
      gl.uniform2f(U.R, W, H); gl.uniform1f(U.S, cv.width / W);
      // clock time, so the light carries on from where it was on the page before
      gl.uniform1f(U.T, still ? 40 : (Date.now() % 3600000) / 1000);
      gl.uniform1f(U.L, now.light ? 1 : 0); gl.uniform1f(U.E, push);
      gl.uniform3fv(U.K, now.k); gl.uniform3fv(U.A, now.a); gl.uniform3fv(U.B, now.b); gl.uniform3fv(U.H, now.h);
      gl.uniform2f(U.M, M[0], M[1]); gl.uniform3fv(U.P, P);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!shown) { shown = true; cv.style.opacity = '1'; }
      // A device that can't keep up gets a coarser picture, not a slower page.
      if (!still) {
        var gap = ms - lastDraw; lastDraw = ms;
        if (gap > 55 && gap < 400) { if (++slow > 20 && scale > 0.45) { scale *= 0.75; slow = 0; size(); } } else if (++fast > 60) { slow = 0; fast = 0; }
      }
    }
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; shown = false; cv.style.opacity = '0'; });
    cv.addEventListener('webglcontextrestored', function () { lost = !build(); size(); });
    cv.style.opacity = '0'; // hidden until the first picture is drawn
    cv.style.transition = 'opacity .35s'; // it comes up over the last page's picture (theme.js, ground)
    fit();
    return { size: size, colours: colours, draw: draw,
      point: function (x, y) { if (to[0] < -999) M = [x, H - y]; to = [x, H - y]; },
      ring: function (x, y) { rings.unshift({ x: x, y: H - y, t: performance.now() }); rings.length = Math.min(3, rings.length); } };
  }
  window.WXAurora = { make: make };
})();
