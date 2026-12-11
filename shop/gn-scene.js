/* ==========================================================================
   GORY NOCH · «Горы. Ночь» — живая сцена
   Один холст, закреплённый за страницей. Над ночными горами вместо луны висит
   блюдо из меню; раз в несколько секунд — затмение, и луной становится другое.
   Картинка — поле температуры, пропущенное через тепловую карту, плюс зерно.
   Светлые разделы страницы закрывают холст, «ночные» — окна в него.

   API:  const s = GNScene(canvas, { onDish(i) });
         s.setDishes([{ src, box }]);  s.look('hero' | 'glass' | 'foot');
         s.run(true|false);  s.next();
   ========================================================================== */
(function () {
  'use strict';

  var VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

  // Два прохода. Первый считает поле температуры: он тяжёлый, зато мягкий, и его
  // можно считать мельче экрана. Второй — в родном разрешении экрана: краска, зерно,
  // звёзды, блюдо и надпись. Поэтому буквы чёткие на любой видеокарте.
  var COMMON = [
    'precision highp float;',
    'uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uSeed;',
    'uniform float uIntro,uCam,uReed,uText,uMoon,uDish,uE,uHeat;',
    'uniform vec3 uDisc;',                       // x, y (в долях высоты от центра), радиус
    'uniform sampler2D uType;',
    'float h1(float n){n=fract(n*.1031);n*=n+33.33;n*=n+n;return fract(n);}',
    'float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
    'float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}',
    'float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*n2(p);p=p*2.03+17.1;a*=.5;}return s/.875;}'
  ];

  // проход 1: r — температура, g — закрыто любой горой, b — закрыто ближними горами
  var FIELD = COMMON.concat([
    // гребень горы: острые вершины, мягкие седловины
    'float peak(float x,float sd){float s=0.,a=.56,f=1.;',
    ' for(int i=0;i<5;i++){float n=1.-abs(2.*n1(x*f+sd)-1.);s+=a*n*mix(1.,n,.7);f*=2.11;a*=.41;sd+=31.7;}return s;}',
    'void main(){',
    ' vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;',
    ' vec2 p=vec2((uv.x-.5)*asp,uv.y-.5);float t=uTime;float px=1./uRes.y;',
    ' vec2 mc=vec2(uDisc.x,uDisc.y-(1.-uIntro)*.62)+uMouse*vec2(.010,.008);float R=uDisc.z;',
    ' float ecl=exp(-pow((uE-.5)/.15,2.));',
    // ---- небо
    ' vec2 q=p*1.5+vec2(t*.012,-t*.008);',
    ' float w=fbm(q*1.2+vec2(0.,t*.02));float f=fbm(q*vec2(1.,1.5)+w*1.5-vec2(t*.016,0.));',
    ' float T=.055+.17*smoothstep(.55,-.32,p.y)*uHeat;',
    ' T+=uHeat*.62*smoothstep(.46,.86,f)*smoothstep(.62,-.1,p.y+.1*w);',
    ' T+=uHeat*.15*exp(-pow((p.y+.17+.05*w)/.12,2.));',
    ' vec2 mp=vec2(uMouse.x*asp*.5,uMouse.y*.5);T+=.10*exp(-dot(p-mp,p-mp)*16.)*(1.-uReed);',
    ' vec2 dv=p-mc;float d=length(dv);float o=max(d-R,0.);float an=atan(dv.y,dv.x);',
    ' float ray=.62+.38*fbm(vec2(an*2.2+3.,t*.10))+.5*ecl*(fbm(vec2(an*5.,t*.3))-.3);',
    ' float halo=(.58+.34*ecl)*exp(-o/(R*(.085+.10*ecl)))*ray+.34*exp(-o/(R*.50));',
    ' T+=halo*uMoon*mix(.5,1.,uIntro);',
    ' vec4 ty=texture2D(uType,uv)*uText;',
    // за буквами жар ограничен: светлая надпись не тонет в белом ореоле
    ' T+=ty.g*.10+ty.b*.10;T=mix(T,min(T,.60),smoothstep(.05,.42,ty.b+ty.g*.8));',
    // ---- гряды гор, от дальней к ближней
    ' float any=0.,nr=0.;',
    ' for(int i=0;i<4;i++){float k=float(i);',
    '  float sc2=1.05+k*.40;float x=p.x*sc2+uMouse.x*(.006+.013*k)*sc2+uSeed+k*9.31;',
    '  float y0=-.335-.066*k+uCam*(.05+.11*k)-(1.-uIntro)*(.05+.05*k);',
    '  float wide=smoothstep(.10,.92,abs(p.x)/(asp*.5));',
    '  float am=(.34-.05*k)*(1.+(1.-k*.24)*.75*wide);float h=y0+am*(peak(x,k*57.3+uSeed)-.36);',
    '  float dd=p.y-h;float ins=smoothstep(px,-px,dd);if(ins<=0.)continue;',
    '  float e=.012;float sl=(peak(x+e,k*57.3+uSeed)-peak(x-e,k*57.3+uSeed))/(2.*e)*am*sc2;',
    '  float side=clamp((mc.x-p.x)*5.,-1.,1.);float lit=clamp(.5+.62*sl*side*-1.,0.,1.);',
    '  float near=exp(-abs(p.x-mc.x)*(.75+.25*k));',
    '  float dep=-dd;float str=n2(vec2(p.x*30.+sl*dep*44.,dep*22.+k*7.));float str2=n2(vec2(p.x*84.+sl*dep*90.,dep*58.));',
    '  float body=mix(.235,.030,k/3.);',
    '  float rim=exp(-dep*(26.+k*16.));float shade=exp(-dep*(5.+2.2*k));',
    '  float M=body+rim*(.34+.30*near)*(.30+.85*lit)*uHeat;',
    '  M+=shade*.30*near*lit*(.35+.9*str*str2*1.6)*uHeat*(1.-.16*k);',
    '  M+=smoothstep(.02,.34,dep)*(.15-.047*k)*(.6+.5*f)*uHeat;',
    '  M+=(ty.b*.10+ty.g*.06)*step(k,1.5);if(k<1.5)M=mix(M,min(M,.52),smoothstep(.05,.42,ty.b+ty.g*.8));',
    '  M+=ecl*uMoon*rim*.20*near;',
    '  T=mix(T,M,ins);any=max(any,ins);if(k>1.5)nr=max(nr,ins);}',
    ' gl_FragColor=vec4(clamp(T,0.,1.),any,nr,1.);}'
  ]).join('\n');

  // проход 2: краска и всё, что должно быть резким
  var PAINT = COMMON.concat([
    'uniform sampler2D uLut,uA,uField;',
    'vec3 heat(float t){return texture2D(uLut,vec2(clamp(t,0.004,.996),.5)).rgb;}',
    'void main(){',
    ' vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;',
    ' vec2 p=vec2((uv.x-.5)*asp,uv.y-.5);float t=uTime;vec2 fv=uv;',
    // рифлёное стекло
    ' float fl=0.;',
    ' if(uReed>.002){float n=max(9.,floor(asp*17.));float u=fract(uv.x*n);float o=(u-.5)/n*asp;',
    '  float dx=o*uReed*(5.5+2.*sin(t*.2));p.x+=dx;fv.x=abs(uv.x+dx/asp);fv.x=1.-abs(1.-fv.x);',
    '  fl=pow(abs(u-.5)*2.,7.)*uReed;}',
    ' vec4 b=texture2D(uField,fv);float T=b.r;float px=1.4/uRes.y;',
    ' vec2 mc=vec2(uDisc.x,uDisc.y-(1.-uIntro)*.62)+uMouse*vec2(.010,.008);float R=uDisc.z;',
    ' float ecl=exp(-pow((uE-.5)/.15,2.));vec2 dv=p-mc;float d=length(dv);',
    // звёзды
    ' vec2 sc=p*vec2(34.);vec2 si=floor(sc);float sh=h2(si+uSeed);vec2 so=fract(sc)-.5-(vec2(h2(si+3.1),h2(si+7.7))-.5)*.7;',
    ' float st=step(.955,sh)*smoothstep(.075,.0,length(so))*smoothstep(-.12,.3,p.y)*(.45+.55*sin(t*(.6+sh*2.)+sh*40.));',
    ' float gr=h2(gl_FragCoord.xy+fract(t*7.)*61.)-.5;float sky=1.-b.g;',
    ' vec3 col=heat(T+gr*(.055+.10*T));col+=st*.75*(1.-uReed)*sky;',
    // ---- луна: блюдо или сам месяц
    ' if(d<R*1.22&&uMoon>.01){vec2 l=dv/R;float ca=cos(t*.035),sa=sin(t*.035);vec2 lr=mat2(ca,-sa,sa,ca)*l;',
    '  vec4 ds=texture2D(uA,lr*.5/1.06+.5);float am=smoothstep(.55,.92,ds.a);',
    '  vec3 dc=ds.rgb;float rr=dot(l,l);',
    '  dc=dc*(1.06-.12*rr)+heat(.60)*smoothstep(.70,1.02,rr)*(.16+.34*smoothstep(.35,-1.,l.y));',
    '  dc+=heat(.95)*.20*smoothstep(.80,1.,rr)*smoothstep(.1,1.,l.y+l.x*-.4);',
    '  float disc=smoothstep(R+px,R-px,d);',
    '  float cr=fbm(lr*2.6+4.);vec3 mn=heat(.99-.10*smoothstep(.36,.78,cr)-.05*rr);',
    '  col=mix(col,mix(mn,dc,uDish),mix(disc,am,uDish)*uMoon*sky);',
    '  float sx=(uE<.0001||uE>.9999)?9.:mix(2.2,-2.2,uE);float sd=length(l-vec2(sx,sx*.10));',
    '  float sm=smoothstep(1.03,.985,sd)*smoothstep(1.012,.995,sqrt(rr));',
    '  col=mix(col,heat(.035+.26*smoothstep(.80,1.06,sqrt(rr))*ecl+gr*.05),sm*uMoon*sky);}',
    // ---- надпись: перед дальними горами, за ближними
    ' if(uText>.01){vec4 ty=texture2D(uType,uv)*uText;float oc=1.-b.b;',
    '  vec3 tc=mix(vec3(.955,.955,.995),heat(.86),smoothstep(-.12,-.34,p.y)*.5);',
    '  col*=1.-.42*ty.g*(1.-ty.r)*oc;col=mix(col,tc,ty.r*oc);}',
    ' col*=1.-.20*fl;col+=heat(.9)*.04*fl;',
    ' col+=(h2(gl_FragCoord.xy*1.7+fract(t*5.)*37.)-.5)*.030;',
    ' float vg=smoothstep(1.25,.35,length(p*vec2(.82/max(asp,.8),1.)));col*=mix(.74,1.,vg);',
    ' gl_FragColor=vec4(col,1.);}'
  ]).join('\n');

  var STOPS = [[0, '0B0617'], [0.20, '1C0B38'], [0.38, '571043'], [0.54, 'C5173F'],
    [0.68, 'FF5B2E'], [0.80, 'FFAE72'], [0.90, 'F4DCE2'], [1, 'DEE5F8']];

  function lutBytes() {
    var n = 256, out = new Uint8Array(n * 4), c = STOPS.map(function (s) {
      return [0, 2, 4].map(function (i) { return Math.pow(parseInt(s[1].substr(i, 2), 16) / 255, 2.2); });
    });
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), k = 0;
      while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
      var f = (t - STOPS[k][0]) / (STOPS[k + 1][0] - STOPS[k][0]);
      for (var j = 0; j < 3; j++) out[i * 4 + j] = Math.round(255 * Math.pow(c[k][j] + (c[k + 1][j] - c[k][j]) * f, 1 / 2.2));
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  var LOOKS = {
    hero:  { cam: 0,    reed: 0, text: 1, moon: 1, dish: 1, heat: 1, mx: 0 },
    glass: { cam: -0.9, reed: 1, text: 0, moon: 0, dish: 0, heat: 1.45, mx: 0 },
    foot:  { cam: -0.35, reed: 0, text: 0, moon: 1, dish: 0, heat: 0.9, mx: 0.5 }
  };

  window.GNScene = function (canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(frag) {
      var pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
      gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      var U = { pr: pr };
      ['uRes', 'uTime', 'uMouse', 'uSeed', 'uIntro', 'uCam', 'uReed', 'uText', 'uMoon', 'uDish', 'uE', 'uHeat', 'uDisc', 'uLut', 'uType', 'uA', 'uField']
        .forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
      gl.useProgram(pr);
      gl.uniform1i(U.uLut, 0); gl.uniform1i(U.uType, 1); gl.uniform1i(U.uA, 2); gl.uniform1i(U.uField, 3);
      return U;
    }
    var P1, P2;
    try { P1 = program(FIELD); P2 = program(PAINT); }
    catch (e) { if (window.console) console.warn('GNScene:', e.message); return null; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    function tex(unit, filter) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    }
    tex(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutBytes());
    var tType = tex(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    var tDish = tex(2, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(gl.TEXTURE_2D);
    var tField = tex(3), fbo = gl.createFramebuffer();

    /* ---------- надпись Gory Noch: росчерк + плотный гротеск ---------- */

    var W = 0, H = 0, FW = 0, FH = 0, quality = 1, half = false, odd = false, geo = { x: 0, y: 0.1, r: 0.24 };
    var SCRIPT = '"Monsieur La Doulaise"', SANS = '"TikTok Sans"';

    function layout() {
      // всё в долях высоты экрана; y — вверх от центра
      var a = W / H, tall = a < 0.82;
      if (tall) return { tall: true, moon: { x: 0, y: 0.128, r: Math.min(0.195, a * 0.39) }, width: 0.80, base: [0.612, 0.738] };
      return { tall: false, moon: { x: 0, y: 0.135, r: Math.min(0.262, a * 0.17) }, width: 0.885, base: [0.755] };
    }

    function drawType() {
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      var L = layout(), K = 1.78;
      var words = [['G', 'ory'], ['N', 'och']];
      function setSans(s) { x.font = '700 ' + s + 'px ' + SANS + ', Arial, sans-serif'; if ('letterSpacing' in x) x.letterSpacing = (-0.062 * s) + 'px'; }
      function setScript(s) { if ('letterSpacing' in x) x.letterSpacing = '0px'; x.font = '400 ' + s * K + 'px ' + SCRIPT + ', cursive'; }
      function wordW(w, s) { setScript(s); var a = x.measureText(w[0]).width; setSans(s); return { cap: a - 0.15 * s, all: a - 0.15 * s + x.measureText(w[1]).width }; }
      var s0 = 100, w0 = wordW(words[0], s0), w1 = wordW(words[1], s0), gap = 0.10 * s0;
      var s = L.tall ? (W * L.width) / Math.max(w0.all, w1.all) * s0
        : (W * L.width) / (w0.all + gap + w1.all) * s0;
      if (!L.tall) s = Math.min(s, H * 0.36);
      var spots = [];
      var m0 = wordW(words[0], s), m1 = wordW(words[1], s);
      if (L.tall) {
        spots.push([W * 0.075, H * L.base[0], words[0], m0]);
        spots.push([W * 0.965 - m1.all, H * L.base[1], words[1], m1]);
      } else {
        var total = m0.all + gap / s0 * s + m1.all, left = (W - total) / 2 + 0.02 * s;
        spots.push([left, H * L.base[0], words[0], m0]);
        spots.push([left + m0.all + gap / s0 * s, H * L.base[0], words[1], m1]);
      }
      function paint(dx) {
        spots.forEach(function (q) {
          setScript(s); x.fillText(q[2][0], q[0] + dx, q[1]);
          setSans(s); x.fillText(q[2][1], q[0] + q[3].cap + dx, q[1]);
        });
      }
      x.globalCompositeOperation = 'lighter'; x.textBaseline = 'alphabetic';
      x.fillStyle = '#f00'; paint(0);
      x.fillStyle = '#fff';
      var far = W * 3;                                   // размытие через тень: работает и в Safari
      [['#0f0', s * 0.10], ['#00f', s * 0.55]].forEach(function (g) {
        x.save(); x.shadowColor = g[0]; x.shadowBlur = g[1]; x.shadowOffsetX = far; paint(-far); x.restore();
      });
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tType);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      geo = L.moon;
      canvas.dispatchEvent(new CustomEvent('gn:layout', { detail: { moon: L.moon, tall: L.tall } }));
    }

    // поле температуры: не больше ~0,8 млн точек, на слабой видеокарте ещё мельче
    function resizeField() {
      var k = Math.min(1, Math.sqrt(0.8e6 / (W * H))) * quality;
      FW = Math.max(2, Math.round(W * k)); FH = Math.max(2, Math.round(H * k));
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tField);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tField, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // сам холст всегда в родном разрешении экрана: плотность надписи не снижаем
    function resize(force) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h || (!force && w === W && h === H)) return;
      W = canvas.width = w; H = canvas.height = h;
      resizeField(); drawType();
    }

    /* ---------- блюда ---------- */

    var dishes = [], cur = 0, ready = {};
    function load(i) {
      var d = dishes[i]; if (!d) return Promise.reject();
      if (ready[i]) return ready[i];
      return (ready[i] = new Promise(function (ok, no) {
        var im = new Image(); im.decoding = 'async';
        im.onload = function () {
          var N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
          var b = d.box || [0, 0, 1, 1], bw = b[2] * im.width, bh = b[3] * im.height;
          var side = Math.max(bw, bh) * 1.06, cx = (b[0] + b[2] / 2) * im.width, cy = (b[1] + b[3] / 2) * im.height;
          var g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
          g.drawImage(im, cx - side / 2, cy - side / 2, side, side, 0, 0, N, N); ok(c);
        };
        im.onerror = no; im.src = d.src;
      }));
    }
    function show(i) {
      return load(i).then(function (c) {
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tDish);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
        cur = i; plate = 1; if (opts.onDish) opts.onDish(i); dirty = true;
      });
    }

    /* ---------- время ---------- */

    var look = 'hero', v = {}, k;
    for (k in LOOKS.hero) v[k] = LOOKS.hero[k];
    var plate = 0; v.dish = 0;                           // пока фото не загрузилось, в небе обычная луна
    var mouse = [0, 0], aim = [0, 0], on = false, raf = 0, dirty = true;
    var clock = 11.3, last = 0, intro = reduce ? 1 : 0, ecl = 0, hold = 0, swapped = false, slow = 0, seen = 0;
    var EVERY = 6.5, DUR = 2.7, wait = false;

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      aim = [e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2];
    }, { passive: true });

    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

    function frame(now) {
      raf = on ? requestAnimationFrame(frame) : 0;
      if (now - last < (reduce ? 250 : 15)) return;
      if (half && (odd = !odd)) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016), real = now - last; last = now;
      if (reduce && !dirty) return;
      if (!reduce) {
        clock += dt;
        // пока открыто окно выбора, блюдо только выглядывает из-за гор
        if (intro < 1) intro = wait ? intro + Math.max(0, 0.13 - intro) * 0.04 : Math.min(1, intro + dt / 2.6);
        mouse[0] += (aim[0] - mouse[0]) * 0.045; mouse[1] += (aim[1] - mouse[1]) * 0.045;
        // слабая видеокарта: сначала мельче считаем фон, потом рисуем через кадр
        if (!half && real < 400 && intro >= 1) {
          seen++; if (real > 27) slow++;
          if (seen > 70) {
            if (slow > 42) { if (quality > 0.5) { quality = Math.max(0.5, quality - 0.2); resizeField(); } else half = true; }
            seen = slow = 0;
          }
        }
        if (look === 'hero' && dishes.length > 1 && intro >= 1) {
          if (ecl === 0) { hold += dt; if (hold > EVERY) { hold = 0; ecl = 0.0001; swapped = false; load((cur + 1) % dishes.length).catch(function () {}); } }
          else {
            ecl = Math.min(1, ecl + dt / DUR);
            if (!swapped && ecl >= 0.5) { swapped = true; show((cur + 1) % dishes.length).catch(function () {}); }
            if (ecl >= 1) ecl = 0;
          }
        }
      }
      for (var n in v) v[n] += (LOOKS[look][n] * (n === 'dish' ? plate : 1) - v[n]) * (reduce ? 1 : 0.09);
      pass(P1, fbo, FW, FH); pass(P2, null, W, H); dirty = false;
    }

    function pass(U, target, w, h) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.useProgram(U.pr);
      gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uTime, clock); gl.uniform2f(U.uMouse, mouse[0], mouse[1]);
      gl.uniform1f(U.uSeed, 4.37); gl.uniform1f(U.uIntro, 1 - Math.pow(1 - intro, 4));
      gl.uniform1f(U.uCam, v.cam); gl.uniform1f(U.uReed, v.reed); gl.uniform1f(U.uMoon, v.moon);
      gl.uniform1f(U.uText, v.text * Math.max(0, Math.min(1, (intro - 0.25) / 0.5)));
      gl.uniform1f(U.uDish, v.dish); gl.uniform1f(U.uE, look === 'hero' ? (ecl ? ease(ecl) : 0) : 0); gl.uniform1f(U.uHeat, v.heat);
      gl.uniform3f(U.uDisc, geo.x + v.mx * Math.min(1, W / H / 1.6), geo.y + v.mx * 0.08, geo.r * (1 - v.mx * 0.3));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    window.addEventListener('resize', function () { resize(); dirty = true; });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); on = false; document.documentElement.classList.add('no-scene'); });

    resize();
    var fonts = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('400 80px ' + SCRIPT, 'GN'), document.fonts.load('700 80px ' + SANS, 'ory och')]) : Promise.resolve();
    fonts.then(function () { resize(true); dirty = true; }, function () {});

    return {
      setDishes: function (list) { dishes = list; ready = {}; return show(0).then(function () { load(1).catch(function () {}); }); },
      look: function (n) { if (LOOKS[n] && n !== look) { look = n; hold = 0; dirty = true; } },
      next: function () { if (dishes.length > 1) { if (reduce) show((cur + 1) % dishes.length); else if (!ecl) hold = EVERY + 1; } },
      hold: function (yes) { wait = yes && !reduce; },
      run: function (yes) { if (yes === on) return; on = yes; last = performance.now(); if (on && !raf) raf = requestAnimationFrame(frame); },
      debug: function (o) { if ('ecl' in o) { ecl = o.ecl; hold = 0; swapped = o.ecl > 0.5; } if ('intro' in o) intro = o.intro; if ('quality' in o) { quality = o.quality; resizeField(); } frame(performance.now() + 99); return { W: W, H: H, field: [FW, FH], q: quality, half: half }; }
    };
  };
})();
