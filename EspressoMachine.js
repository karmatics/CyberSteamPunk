class EspressoMachine {

  static get MODES() {
    return [
      { id: 'espresso',  label: '☕ Brew Espresso',     gearSpd: 1.30, govFlare: 0.45, steamRate: 0.70, shakeSpd: 0.20, brewFlow: 1.0, nixieMode: 'temp' },
      { id: 'milkshake', label: '🥤 Vortex Milkshake',  gearSpd: 1.85, govFlare: 0.65, steamRate: 0.35, shakeSpd: 1.00, brewFlow: 0.0, nixieMode: 'rpm' },
      { id: 'overdrive', label: '⚡ Full Overdrive',    gearSpd: 3.25, govFlare: 1.00, steamRate: 1.55, shakeSpd: 1.35, brewFlow: 1.0, nixieMode: 'chaos' },
      { id: 'idle',      label: '🕰️ Simmer Idle',       gearSpd: 0.40, govFlare: 0.12, steamRate: 0.22, shakeSpd: 0.06, brewFlow: 0.0, nixieMode: 'clock' }
    ];
  }

  static mountInto(appOrThree, parentGroup, options = {}) {
    const inst = new EspressoMachine(appOrThree, options);
    const parent = parentGroup || (appOrThree?.scene ? appOrThree.scene : null);
    if (parent && inst.rootGroup) {
      parent.add(inst.rootGroup);
      inst.rootGroup.updateMatrixWorld(true);
    }
    return inst;
  }

  constructor(appOrThree, options = {}) {
      const isLoader = Boolean(appOrThree && appOrThree.THREE);
      this.app = isLoader ? appOrThree : null;
      this.THREE = isLoader
        ? appOrThree.THREE
        : (appOrThree && appOrThree.Vector3 ? appOrThree : globalThis.THREE);

      if (!this.THREE) {
        throw new Error('[EspressoMachine] Requires a ThreeJSLoader instance or THREE namespace.');
      }

      this.options = {
        position: [0, 0, 0],
        rotationY: 0,
        scale: 1.0,
        mode: 'espresso',
        interactive: true,
        soundEnabled: false,
        showPlinth: true,
        showEspressoCup: true,
        domElement: this.app?.renderer?.domElement || null,
        camera: this.app?.camera || null,
        renderer: this.app?.renderer || null,
        env: null,
        onStateChange: null,
        ...options
      };

      this.mode = this.options.mode || 'espresso';
      this.params = {
        neonHue: 0.52,
        shakeFlavor: 0,
        steamIntensity: 1.0,
        gearSpeedMult: 1.0,
        soundEnabled: Boolean(this.options.soundEnabled),
        soundVolume: 0.45,
        autoShowcase: false,
        showPlinth: Boolean(this.options.showPlinth),
        showEspressoCup: Boolean(this.options.showEspressoCup),
        ...(options.params || {})
      };

      this.rootGroup = null;
      this._plinthGroup = null;
      this._cupGroup = null;
      this._gears = [];
      this._govGroup = null;
      this._govArms = [];
      this._govSleeve = null;
      this._govLinkage = null;
      this._crankArm = null;
      this._pistonPlunger = null;
      this._pistonRod = null;
      this._brewLever = null;
      this._safetyLever = null;
      this._augerMesh = null;
      this._shakeImpeller = null;
      this._shakeLiquidMat = null;
      this._shakeTumblerFluid = null;
      this._espressoStream = null;
      this._espressoCupFluid = null;
      this._cremaRing = null;
      this._sightBubbles = [];
      this._hopperBeans = [];
      this._gaugeNeedles = [];
      this._nixiePanels = [];
      this._nixieTextures = {};
      this._triodeMats = [];
      this._plasmaGlowMats = [];
      this._stainedGlassMat = null;
      this._hearthGlowMat = null;
      this._oscilloscopeMat = null;
      this._valveWheels = [];
      this._toggleArms = [];
      this._arcLine = null;
      this._arcMat = null;
      this._steamPts = null;
      this._steamMat = null;
      this._steamData = [];
      this._boilerLight = null;
      this._neonLight = null;

      this._buttons = [];
      this._modeLedMats = {};
      this._hoveredBtn = null;
      this._cleanupClick = null;

      this._textures = [];
      this._disposables = [];
      this._uiBindings = [];
      this.dialog = null;

      this._audio = null;
      this._time = 0;
      this._gearAngle = 0;
      this._steamBlastTimer = 0;
      this._brewFill = 0.42;
      this._nixieTimer = 0;
      this._nixieDisplay = '094C';
      this._autoTimer = 10.0;
      this._curGearSpd = 1.2;
      this._curGovFlare = 0.4;
      this._curShakeSpd = 0.2;
      this._curBrewFlow = 1.0;

      this._tmpCol = new this.THREE.Color();
      this._tmpCol2 = new this.THREE.Color();
      this._tmpScale = new this.THREE.Vector3(1, 1, 1);

      this._build();
      this._applyTransform(this.options.position, this.options.rotationY, this.options.scale);
      if (this.options.interactive) this._installPointerTrigger();
    }
  getObject3D() { return this.rootGroup; }

  setPosition(x, y, z) {
    if (!this.rootGroup) return;
    if (Array.isArray(x)) this.rootGroup.position.set(x[0] || 0, x[1] || 0, x[2] || 0);
    else if (x && typeof x === 'object') this.rootGroup.position.set(x.x || 0, x.y || 0, x.z || 0);
    else this.rootGroup.position.set(x || 0, y || 0, z || 0);
    this.rootGroup.updateMatrixWorld(true);
  }

  _applyTransform(pos, rotY, scale) {
    if (!this.rootGroup) return;
    this.setPosition(pos || [0, 0, 0]);
    this.rootGroup.rotation.y = Number(rotY) || 0;
    this.rootGroup.scale.setScalar(Number(scale) || 1.0);
    this.rootGroup.updateMatrixWorld(true);
  }

  _notifyState() {
    this._syncUI();
    if (typeof this.options.onStateChange === 'function') {
      try { this.options.onStateChange(this); } catch (e) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Geometry & Detail Helpers
  // ---------------------------------------------------------------------------
  _regGeo(g) { this._disposables.push(g); return g; }
  _regMat(m) { this._disposables.push(m); return m; }
  _regTex(t) { this._textures.push(t); return t; }

  _scaleBoxUV(geo, w, h, d, tileSize = 0.14) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (ax >= ay && ax >= az) uv.setXY(i, (z + d * 0.5) / tileSize, (y + h * 0.5) / tileSize);
      else if (ay >= az)        uv.setXY(i, (x + w * 0.5) / tileSize, (z + d * 0.5) / tileSize);
      else                      uv.setXY(i, (x + w * 0.5) / tileSize, (y + h * 0.5) / tileSize);
    }
    uv.needsUpdate = true;
    return geo;
  }

  _createFilletedLathe(rawCorners, radialSegs = 48) {
      const THREE = this.THREE;
      const corners = rawCorners.slice();
      const n = corners.length;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const prev = corners[(i - 1 + n) % n];
        const curr = corners[i];
        const next = corners[(i + 1) % n];
        const f = curr.fillet || 0;
        if (f > 1e-4 && i > 0 && i < n - 1) {
          const dr1 = curr.r - prev.r, dy1 = curr.y - prev.y;
          const l1 = Math.hypot(dr1, dy1) || 1;
          const dr2 = next.r - curr.r, dy2 = next.y - curr.y;
          const l2 = Math.hypot(dr2, dy2) || 1;
          const d = Math.min(f, l1 * 0.42, l2 * 0.42);
          const p1 = { r: curr.r - (dr1 / l1) * d, y: curr.y - (dy1 / l1) * d };
          const p2 = { r: curr.r + (dr2 / l2) * d, y: curr.y + (dy2 / l2) * d };
          const segs = curr.segs || 5;
          for (let s = 0; s <= segs; s++) {
            const t = s / segs, omt = 1 - t;
            pts.push(new THREE.Vector2(
              Math.max(0.0002, omt * omt * p1.r + 2 * omt * t * curr.r + t * t * p2.r),
              omt * omt * p1.y + 2 * omt * t * curr.y + t * t * p2.y
            ));
          }
        } else {
          pts.push(new THREE.Vector2(Math.max(0.0002, curr.r), curr.y));
        }
      }

      // Subdivide long straight spans so arc-length V interpolation stays smooth & distortion-free
      const densePts = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const sub = Math.max(1, Math.ceil(dist / 0.035));
        for (let s = 1; s <= sub; s++) {
          const t = s / sub;
          densePts.push(new THREE.Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
        }
      }

      const cumLen = [0];
      let totalLen = 0;
      for (let i = 1; i < densePts.length; i++) {
        totalLen += Math.hypot(densePts[i].x - densePts[i - 1].x, densePts[i].y - densePts[i - 1].y);
        cumLen.push(totalLen);
      }
      const invTotal = totalLen > 1e-6 ? 1.0 / totalLen : 1.0;

      const geo = new THREE.LatheGeometry(densePts, radialSegs);
      const uv = geo.attributes.uv;
      const stride = densePts.length;
      for (let r = 0; r <= radialSegs; r++) {
        const uVal = r / radialSegs;
        for (let j = 0; j < stride; j++) {
          uv.setXY(r * stride + j, uVal, cumLen[j] * invTotal);
        }
      }
      uv.needsUpdate = true;
      return this._regGeo(geo);
    }
  _createTube(points, radius, mat, tubularSegs = 28, radialSegs = 12) {
    const THREE = this.THREE;
    const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))));
    const geo = this._regGeo(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false));
    return { mesh: new THREE.Mesh(geo, mat), curve };
  }

  _createFlangedJoint(pos, dir, pipeR, collarMat, boltMat) {
    const THREE = this.THREE;
    const grp = new THREE.Group();
    grp.position.set(pos[0], pos[1], pos[2]);
    const up = new THREE.Vector3(0, 1, 0);
    const vDir = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    grp.quaternion.setFromUnitVectors(up, vDir);

    const flGeo = this._regGeo(new THREE.CylinderGeometry(pipeR * 1.68, pipeR * 1.68, 0.013, 18));
    grp.add(new THREE.Mesh(flGeo, collarMat));
    const boltGeo = this._regGeo(new THREE.CylinderGeometry(0.0032, 0.0032, 0.017, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(boltGeo, boltMat);
      b.position.set(Math.cos(a) * pipeR * 1.32, 0, Math.sin(a) * pipeR * 1.32);
      grp.add(b);
    }
    return grp;
  }

  _createHandWheelValve(pos, rot, radius, wheelMat, stemMat) {
    const THREE = this.THREE;
    const grp = new THREE.Group();
    grp.position.set(...pos);
    grp.rotation.set(...rot);

    const stem = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.008, 0.010, 0.052, 12)), stemMat);
    stem.position.y = -0.022;
    const gland = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.015, 0.016, 0.016, 6)), stemMat);
    gland.position.y = -0.036;
    grp.add(stem, gland);

    const wheel = new THREE.Group();
    const rim = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(radius, radius * 0.14, 12, 28)), wheelMat);
    rim.rotation.x = Math.PI * 0.5;
    const hub = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(radius * 0.24, radius * 0.28, 0.014, 14)), stemMat);
    const nut = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(radius * 0.18, 12, 10)), stemMat);
    nut.position.y = 0.008;
    wheel.add(rim, hub, nut);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(radius * 0.07, radius * 0.07, radius * 1.9, 8)), wheelMat);
      sp.rotation.z = Math.PI * 0.5;
      sp.rotation.y = a;
      wheel.add(sp);
    }
    grp.add(wheel);
    this._valveWheels.push(wheel);
    return grp;
  }

  _createSpurGearMesh(teeth, pitchR, thickness, boreR, mat) {
      const THREE = this.THREE;
      const shape = new THREE.Shape();
      const m = (2 * pitchR) / teeth;
      const rAdd = pitchR + 0.72 * m;
      const rRoot = Math.max(boreR + 0.012, pitchR - 0.96 * m);
      const step = (Math.PI * 2) / teeth;

      for (let i = 0; i < teeth; i++) {
        const a = i * step;
        const p = [
          [rRoot * Math.cos(a - step * 0.36), rRoot * Math.sin(a - step * 0.36)],
          [rRoot * Math.cos(a - step * 0.22), rRoot * Math.sin(a - step * 0.22)],
          [rAdd  * Math.cos(a - step * 0.11), rAdd  * Math.sin(a - step * 0.11)],
          [rAdd  * Math.cos(a + step * 0.11), rAdd  * Math.sin(a + step * 0.11)],
          [rRoot * Math.cos(a + step * 0.22), rRoot * Math.sin(a + step * 0.22)],
          [rRoot * Math.cos(a + step * 0.36), rRoot * Math.sin(a + step * 0.36)]
        ];
        if (i === 0) shape.moveTo(p[0][0], p[0][1]);
        else shape.lineTo(p[0][0], p[0][1]);
        for (let k = 1; k < p.length; k++) shape.lineTo(p[k][0], p[k][1]);
      }
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      if (rRoot - boreR > 0.042 && teeth >= 14) {
        const winCount = 5;
        const rInW = boreR + 0.014;
        const rOutW = rRoot - 0.015;
        const wSpan = (Math.PI * 2) / winCount;
        for (let w = 0; w < winCount; w++) {
          const wa0 = w * wSpan + 0.14;
          const wa1 = (w + 1) * wSpan - 0.14;
          const win = new THREE.Path();
          win.absarc(0, 0, rInW, wa0, wa1, false);
          win.absarc(0, 0, rOutW, wa1, wa0, true);
          win.closePath();
          shape.holes.push(win);
        }
      }

      const geo = this._regGeo(new THREE.ExtrudeGeometry(shape, {
        depth: thickness, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0010, bevelSegments: 2, curveSegments: 8
      }));
      geo.translate(0, 0, -thickness * 0.5);
      return new THREE.Mesh(geo, mat);
    }

  _makeProceduralTextures() {
      const THREE = this.THREE;

      // 1. Deep Hammered Copper Bump Map
      const cuCv = document.createElement('canvas');
      cuCv.width = 256; cuCv.height = 256;
      const cuCtx = cuCv.getContext('2d');
      cuCtx.fillStyle = '#808080';
      cuCtx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) {
        const x = Math.random() * 256, y = Math.random() * 256, r = 3 + Math.random() * 6.5;
        const g = cuCtx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(26,26,26,0.58)');
        g.addColorStop(0.68, 'rgba(196,196,196,0.34)');
        g.addColorStop(1, 'rgba(128,128,128,0)');
        cuCtx.fillStyle = g;
        cuCtx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      const copperBump = this._regTex(new THREE.CanvasTexture(cuCv));
      copperBump.wrapS = copperBump.wrapT = THREE.RepeatWrapping;
      copperBump.repeat.set(4, 2);

      // 2. High-Contrast Burled Walnut Albedo + Matching Wood Grain Bump Map
      const wCv = document.createElement('canvas');
      wCv.width = 512; wCv.height = 512;
      const wCtx = wCv.getContext('2d');

      const wbCv = document.createElement('canvas');
      wbCv.width = 512; wbCv.height = 512;
      const wbCtx = wbCv.getContext('2d');

      wCtx.fillStyle = '#734022';
      wCtx.fillRect(0, 0, 512, 512);
      wbCtx.fillStyle = '#808080';
      wbCtx.fillRect(0, 0, 512, 512);

      for (let y = 0; y < 512; y += 2) {
        const n = Math.sin(y * 0.065) * 18 + Math.sin(y * 0.21) * 9 + Math.cos(y * 0.53) * 5;
        const r = Math.max(42, Math.min(155, Math.round(112 + n)));
        const g = Math.max(20, Math.min(92,  Math.round(62 + n * 0.55)));
        const b = Math.max(10, Math.min(50,  Math.round(32 + n * 0.30)));
        wCtx.fillStyle = `rgb(${r},${g},${b})`;
        wCtx.fillRect(0, y, 512, 2);

        const bv = Math.max(60, Math.min(195, Math.round(128 + n * 1.4)));
        wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        wbCtx.fillRect(0, y, 512, 2);
      }
      // Sweeping dark walnut cathedral grain arcs & fine wood pores
      for (let i = 0; i < 56; i++) {
        const dark = i % 3 !== 0;
        wCtx.strokeStyle = dark ? 'rgba(34, 15, 6, 0.52)' : 'rgba(176, 114, 62, 0.24)';
        wbCtx.strokeStyle = dark ? 'rgba(32, 32, 32, 0.55)' : 'rgba(210, 210, 210, 0.35)';
        const lw = 1.2 + Math.random() * 2.8;
        wCtx.lineWidth = lw;
        wbCtx.lineWidth = lw;
        const yy = Math.random() * 512;
        wCtx.beginPath(); wbCtx.beginPath();
        wCtx.moveTo(0, yy); wbCtx.moveTo(0, yy);
        for (let x = 0; x <= 512; x += 32) {
          const dy = Math.sin(x * 0.022 + i * 0.9) * 16 + Math.cos(x * 0.06 + i) * 5;
          wCtx.lineTo(x, yy + dy);
          wbCtx.lineTo(x, yy + dy);
        }
        wCtx.stroke(); wbCtx.stroke();
      }
      for (let p = 0; p < 1600; p++) {
        wCtx.fillStyle = 'rgba(24, 10, 4, 0.35)';
        wCtx.fillRect(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 14, 1.2);
      }

      const woodMap = this._regTex(new THREE.CanvasTexture(wCv));
      woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
      if (THREE.SRGBColorSpace) woodMap.colorSpace = THREE.SRGBColorSpace;

      const woodBump = this._regTex(new THREE.CanvasTexture(wbCv));
      woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;

      // 3. Muted Jade-Teal & Slate Architectural Mosaic Tiles
      const mCv = document.createElement('canvas');
      mCv.width = 256; mCv.height = 256;
      const mCtx = mCv.getContext('2d');
      mCtx.fillStyle = '#181410';
      mCtx.fillRect(0, 0, 256, 256);
      const tilePalette = ['#234948', '#2c5957', '#1d3c3b', '#36645e', '#264347', '#1f3738'];
      const nGrid = 8;
      const ts = 256 / nGrid;
      for (let r = 0; r < nGrid; r++) {
        for (let c = 0; c < nGrid; c++) {
          const px = c * ts, py = r * ts;
          mCtx.fillStyle = tilePalette[(r * 5 + c * 3 + Math.floor(Math.random() * 2)) % tilePalette.length];
          mCtx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
          mCtx.fillStyle = 'rgba(255, 248, 230, 0.08)';
          mCtx.fillRect(px + 3, py + 3, ts - 6, 3);
          mCtx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          mCtx.fillRect(px + 3, py + ts - 6, ts - 6, 3);
        }
      }
      const mosaicMap = this._regTex(new THREE.CanvasTexture(mCv));
      mosaicMap.wrapS = mosaicMap.wrapT = THREE.RepeatWrapping;
      if (THREE.SRGBColorSpace) mosaicMap.colorSpace = THREE.SRGBColorSpace;

      // 4. Antique Ivory Pressure Gauge Dial
      const dCv = document.createElement('canvas');
      dCv.width = 256; dCv.height = 256;
      const dCtx = dCv.getContext('2d');
      const rg = dCtx.createRadialGradient(128, 128, 20, 128, 128, 124);
      rg.addColorStop(0, '#fbf5e6');
      rg.addColorStop(1, '#dfd1b4');
      dCtx.fillStyle = rg;
      dCtx.beginPath();
      dCtx.arc(128, 128, 124, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.strokeStyle = '#3b2814';
      dCtx.lineWidth = 6;
      dCtx.stroke();
      dCtx.strokeStyle = '#991b1b';
      dCtx.lineWidth = 8;
      dCtx.beginPath();
      dCtx.arc(128, 128, 96, -0.35, 0.72);
      dCtx.stroke();
      for (let i = 0; i <= 24; i++) {
        const a = Math.PI * 0.75 + (i / 24) * Math.PI * 1.5;
        const r0 = i % 4 === 0 ? 82 : 93;
        dCtx.strokeStyle = '#1e1b18';
        dCtx.lineWidth = i % 4 === 0 ? 4 : 2;
        dCtx.beginPath();
        dCtx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
        dCtx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
        dCtx.stroke();
      }
      dCtx.fillStyle = '#292018';
      dCtx.font = 'bold 17px Georgia, serif';
      dCtx.textAlign = 'center';
      dCtx.fillText('BAR / PSI', 128, 184);
      dCtx.font = 'bold 12px monospace';
      dCtx.fillText('ATELIER NO.9', 128, 86);
      const dialMap = this._regTex(new THREE.CanvasTexture(dCv));
      if (THREE.SRGBColorSpace) dialMap.colorSpace = THREE.SRGBColorSpace;

      // 5. Mini VFD Status Display Texture
      const vCv = document.createElement('canvas');
      vCv.width = 256; vCv.height = 96;
      const vCtx = vCv.getContext('2d');
      vCtx.fillStyle = '#071412';
      vCtx.fillRect(0, 0, 256, 96);
      vCtx.strokeStyle = '#134e4a';
      vCtx.lineWidth = 4;
      vCtx.strokeRect(4, 4, 248, 88);
      vCtx.fillStyle = '#34d399';
      vCtx.font = 'bold 26px monospace';
      vCtx.textAlign = 'center';
      vCtx.fillText('9.2 BAR  93C', 128, 42);
      vCtx.fillStyle = '#fbbf24';
      vCtx.font = 'bold 18px monospace';
      vCtx.fillText('VORTEX READY', 128, 72);
      const plaqueMap = this._regTex(new THREE.CanvasTexture(vCv));
      if (THREE.SRGBColorSpace) plaqueMap.colorSpace = THREE.SRGBColorSpace;

      // 6. Nixie Tube Digits
      const chars = ['0','1','2','3','4','5','6','7','8','9','C','E','M','X','⚡','-'];
      this._nixieTextures = {};
      for (const ch of chars) {
        const nCv = document.createElement('canvas');
        nCv.width = 128; nCv.height = 192;
        const nCtx = nCv.getContext('2d');
        nCtx.clearRect(0, 0, 128, 192);
        nCtx.strokeStyle = 'rgba(110, 62, 32, 0.28)';
        nCtx.lineWidth = 1.5;
        for (let y = 16; y < 180; y += 14) {
          nCtx.beginPath(); nCtx.moveTo(16, y); nCtx.lineTo(112, y); nCtx.stroke();
        }
        for (let x = 20; x < 112; x += 14) {
          nCtx.beginPath(); nCtx.moveTo(x, 16); nCtx.lineTo(x, 178); nCtx.stroke();
        }
        nCtx.font = 'bold 132px "Courier New", monospace';
        nCtx.textAlign = 'center';
        nCtx.textBaseline = 'middle';
        nCtx.shadowColor = '#ff5200';
        nCtx.shadowBlur = 22;
        nCtx.fillStyle = '#ff7214';
        nCtx.fillText(ch, 64, 102);
        nCtx.shadowBlur = 6;
        nCtx.fillStyle = '#ffd596';
        nCtx.fillText(ch, 64, 102);
        const nt = this._regTex(new THREE.CanvasTexture(nCv));
        if (THREE.SRGBColorSpace) nt.colorSpace = THREE.SRGBColorSpace;
        this._nixieTextures[ch] = nt;
      }

      return { copperBump, woodMap, woodBump, mosaicMap, dialMap, plaqueMap };
    }
  // ---------------------------------------------------------------------------
  // Modular Build Pipeline
  // ---------------------------------------------------------------------------
  _build() {
    const THREE = this.THREE;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'CyberSteampunkEspressoMachine';

    const tex = this._makeProceduralTextures();
    this._buildMaterials(THREE, tex);

    this._buildPlinthAndFeet(THREE);
    this._buildDripTrayAndGrate(THREE);
    this._buildControlConsole(THREE);
    this._buildBackplateAndSunburst(THREE);
    this._buildChassisAndBrewBay(THREE);

    this._buildBoilerCore(THREE);
    this._buildCondenserAndChimney(THREE);
    this._buildSightGlass(THREE);

    this._buildGroupHeadAndPortafilter(THREE);
    this._buildEspressoCupAndSaucer(THREE);
    this._buildMilkshakeVortexStation(THREE);

    this._buildGearTrain(THREE);
    this._buildFlyballGovernor(THREE);
    this._buildBeanHopper(THREE);
    this._buildSteamWandAndValves(THREE);

    this._buildNixieBank(THREE);
    this._buildTriodeTubes(THREE);
    this._buildOscilloscopeCRT(THREE);
    this._buildPressureGauges(THREE);
    this._buildPipingAndManifolds(THREE);

    this._buildSteamSystem(THREE);
    this._buildPlasmaArcs(THREE);
    this._buildLights(THREE);
  }

  _buildMaterials(THREE, tex) {
      this.mats = {
        brassMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0xd4a24c, metalness: 0.90, roughness: 0.20, clearcoat: 0.35, clearcoatRoughness: 0.14
        })),
        darkBrassMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0x8e6426, metalness: 0.86, roughness: 0.28, clearcoat: 0.20
        })),
        copperMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0xc96b3b, bumpMap: tex.copperBump, bumpScale: 0.018,
          metalness: 0.88, roughness: 0.22, clearcoat: 0.32
        })),
        chromeMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0xd6dfe9, metalness: 0.94, roughness: 0.14, clearcoat: 0.42
        })),
        ironMat: this._regMat(new THREE.MeshStandardMaterial({
          color: 0x1a2029, metalness: 0.78, roughness: 0.40
        })),
        slateMat: this._regMat(new THREE.MeshStandardMaterial({
          color: 0x10161e, metalness: 0.45, roughness: 0.62
        })),
        // White tint multiplier so the rich burled walnut grain & bump map read vividly as real wood!
        walnutMat: this._regMat(new THREE.MeshPhysicalMaterial({
          map: tex.woodMap, bumpMap: tex.woodBump, bumpScale: 0.008,
          color: 0xffffff, roughness: 0.44, metalness: 0.04, clearcoat: 0.22, clearcoatRoughness: 0.28
        })),
        mosaicMat: this._regMat(new THREE.MeshPhysicalMaterial({
          map: tex.mosaicMap, roughness: 0.20, metalness: 0.22, clearcoat: 0.85, clearcoatRoughness: 0.12
        })),
        porcelainMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0xf4ead5, roughness: 0.16, metalness: 0.02, clearcoat: 0.85, clearcoatRoughness: 0.12
        })),
        redEnamelMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0x8f1d24, roughness: 0.24, metalness: 0.12, clearcoat: 0.7
        })),
        creamMat: this._regMat(new THREE.MeshStandardMaterial({
          color: 0xfff3e0, roughness: 0.45
        })),
        glassMat: this._regMat(new THREE.MeshPhysicalMaterial({
          color: 0xe6f6ff, transparent: true, opacity: 0.26,
          roughness: 0.05, metalness: 0.05, clearcoat: 1.0, depthWrite: false
        })),
        dialMap: tex.dialMap,
        plaqueMap: tex.plaqueMap
      };
    }

  _buildPlinthAndFeet(THREE) {
      const { brassMat, darkBrassMat, ironMat, walnutMat, mosaicMat } = this.mats;
      const base = new THREE.Group();
      base.name = 'PlinthAndFeet';

      for (const sx of [-0.70, 0.70]) {
        for (const sz of [-0.34, 0.34]) {
          const foot = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.040, 0.048, 0.036, 20)), darkBrassMat);
          foot.position.set(sx, 0.018, sz);
          const trim = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.042, 0.005, 8, 20)), brassMat);
          trim.rotation.x = Math.PI * 0.5;
          trim.position.set(sx, 0.032, sz);
          base.add(foot, trim);
        }
      }

      // Bottom Walnut Skirting Rail
      const step1Geo = this._scaleBoxUV(this._regGeo(new THREE.BoxGeometry(1.58, 0.048, 0.84)), 1.58, 0.048, 0.84, 0.35);
      const step1 = new THREE.Mesh(step1Geo, walnutMat);
      step1.position.set(0, 0.060, 0);

      const step2Geo = this._scaleBoxUV(this._regGeo(new THREE.BoxGeometry(1.50, 0.115, 0.76)), 1.50, 0.115, 0.76, 0.35);
      const step2 = new THREE.Mesh(step2Geo, walnutMat);
      step2.position.set(0, 0.142, -0.01);

      // Rich Polished Walnut Main Countertop Deck (framed by sleek outer brass rim molding!)
      const topWoodGeo = this._scaleBoxUV(this._regGeo(new THREE.BoxGeometry(1.52, 0.026, 0.78)), 1.52, 0.026, 0.78, 0.35);
      const topDeck = new THREE.Mesh(topWoodGeo, walnutMat);
      topDeck.position.set(0, 0.212, -0.01);

      const rimFront = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(1.58, 0.022, 0.022)), brassMat);
      rimFront.position.set(0, 0.212, 0.39);
      const rimBack = rimFront.clone();
      rimBack.position.z = -0.41;
      const rimL = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.022, 0.022, 0.82)), brassMat);
      rimL.position.set(-0.779, 0.212, -0.01);
      const rimR = rimL.clone();
      rimR.position.x = 0.779;
      base.add(step1, step2, topDeck, rimFront, rimBack, rimL, rimR);

      const tileSize = 0.064;
      const frontGeo = this._scaleBoxUV(this._regGeo(new THREE.BoxGeometry(1.40, 0.072, 0.014)), 1.40, 0.072, 0.014, tileSize);
      const mosaicFront = new THREE.Mesh(frontGeo, mosaicMat);
      mosaicFront.position.set(0, 0.142, 0.372);
      const frameTop = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(1.42, 0.009, 0.018)), brassMat);
      frameTop.position.set(0, 0.181, 0.373);
      const frameBot = frameTop.clone();
      frameBot.position.y = 0.103;
      base.add(mosaicFront, frameTop, frameBot);

      const sideGeo = this._scaleBoxUV(this._regGeo(new THREE.BoxGeometry(0.014, 0.072, 0.64)), 0.014, 0.072, 0.64, tileSize);
      for (const sx of [-0.752, 0.752]) {
        const mSide = new THREE.Mesh(sideGeo, mosaicMat);
        mSide.position.set(sx, 0.142, -0.01);
        const sTop = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.018, 0.009, 0.66)), brassMat);
        sTop.position.set(sx, 0.181, -0.01);
        const sBot = sTop.clone();
        sBot.position.y = 0.103;
        base.add(mSide, sTop, sBot);
      }

      for (const sx of [-0.755, 0.755]) {
        for (const sz of [-0.385, 0.365]) {
          const pil = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.044, 0.128, 0.044)), darkBrassMat);
          pil.position.set(sx, 0.142, sz);
          base.add(pil);
        }
      }
      const ros = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.024, 0.016, 16)), brassMat);
      ros.rotation.x = Math.PI * 0.5;
      ros.position.set(0.32, 0.142, 0.382);
      const rosCenter = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.022, 12)), ironMat);
      rosCenter.rotation.x = Math.PI * 0.5;
      rosCenter.position.set(0.32, 0.142, 0.385);
      base.add(ros, rosCenter);

      base.visible = Boolean(this.params.showPlinth);
      this._plinthGroup = base;
      this.rootGroup.add(base);
    }
  _buildDripTrayAndGrate(THREE) {
      const { darkBrassMat, chromeMat, ironMat } = this.mats;
      const tray = new THREE.Group();
      tray.name = 'DripTrayAndGrate';

      const cx = -0.15;
      const lip = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.84, 0.030, 0.24)), darkBrassMat);
      lip.position.set(cx, 0.238, 0.295);
      const basin = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.78, 0.012, 0.19)), ironMat);
      basin.position.set(cx, 0.252, 0.295);
      const gratePlate = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.76, 0.006, 0.17)), chromeMat);
      gratePlate.position.set(cx, 0.258, 0.295);
      tray.add(lip, basin, gratePlate);

      for (let i = -8; i <= 8; i++) {
        const slot = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.011, 0.008, 0.15)), ironMat);
        slot.position.set(cx + i * 0.042, 0.260, 0.295);
        tray.add(slot);
      }
      this.rootGroup.add(tray);
    }

  _buildControlConsole(THREE) {
      const { brassMat, darkBrassMat, ironMat, slateMat, creamMat, plaqueMap } = this.mats;
      const desk = new THREE.Group();
      desk.name = 'ControlConsole';
      desk.position.set(0.53, 0.256, 0.295);
      desk.rotation.x = 0.22;

      const deskTrim = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.35, 0.022, 0.18)), brassMat);
      deskTrim.position.y = -0.008;
      const deskBox = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.33, 0.034, 0.165)), ironMat);
      const facePlate = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.305, 0.008, 0.142)), slateMat);
      facePlate.position.y = 0.017;
      desk.add(deskTrim, deskBox, facePlate);

      const vfdMat = this._regMat(new THREE.MeshBasicMaterial({ map: plaqueMap, toneMapped: false }));
      const vfdScreen = new THREE.Mesh(this._regGeo(new THREE.PlaneGeometry(0.105, 0.042)), vfdMat);
      vfdScreen.rotation.x = -Math.PI * 0.5;
      vfdScreen.position.set(0.0, 0.023, -0.040);
      const vfdBezel = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.116, 0.008, 0.050)), darkBrassMat);
      vfdBezel.position.set(0.0, 0.019, -0.040);
      desk.add(vfdBezel, vfdScreen);

      const actionKeys = [
        { mode: 'espresso',  x: -0.114, z: -0.040, col: 0xd97706 },
        { mode: 'milkshake', x: -0.078, z: -0.040, col: 0xbe185d },
        { mode: 'steam',     x:  0.078, z: -0.040, col: 0x0d9488 },
        { mode: 'overdrive', x:  0.114, z: -0.040, col: 0x7e22ce }
      ];
      for (const cfg of actionKeys) {
        const kMat = this._regMat(new THREE.MeshStandardMaterial({
          color: cfg.col, emissive: cfg.col, emissiveIntensity: 0.65, roughness: 0.35
        }));
        const keyMesh = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.026, 0.014, 0.025)), kMat);
        keyMesh.position.set(cfg.x, 0.026, cfg.z);
        keyMesh.userData.restY = 0.026;
        keyMesh.userData.machineAction = cfg.mode;
        this._buttons.push(keyMesh);
        this._modeLedMats[cfg.mode] = kMat;
        desk.add(keyMesh);
      }

      const keyCols = [creamMat, creamMat, brassMat, creamMat, darkBrassMat, creamMat];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 6; c++) {
          const kx = -0.110 + c * 0.044;
          const kz = 0.004 + r * 0.032;
          const k = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.032, 0.012, 0.022)), keyCols[(r * 3 + c) % keyCols.length]);
          k.position.set(kx, 0.025, kz);
          if (r === 1 && c === 5) {
            k.userData.restY = 0.025;
            k.userData.machineAction = 'idle';
            this._buttons.push(k);
          }
          desk.add(k);
        }
      }

      this.rootGroup.add(desk);
    }

  _buildBackplateAndSunburst(THREE) {
      const { brassMat, darkBrassMat, ironMat, slateMat, mosaicMat } = this.mats;
      const grp = new THREE.Group();
      grp.name = 'BackplateAndSunburst';

      const archShape = new THREE.Shape();
      archShape.moveTo(-0.50, 0.22);
      archShape.lineTo( 0.50, 0.22);
      archShape.lineTo( 0.50, 1.04);
      archShape.absarc(0, 1.04, 0.50, 0, Math.PI, false);
      archShape.closePath();

      const archGeo = this._regGeo(new THREE.ExtrudeGeometry(archShape, {
        depth: 0.055, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 32
      }));
      const backMesh = new THREE.Mesh(archGeo, ironMat);
      backMesh.position.set(0.04, 0, -0.31);
      grp.add(backMesh);

      const decoRing = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.45, 0.014, 12, 48)), brassMat);
      decoRing.position.set(0.04, 1.04, -0.248);
      const backMedallion = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.43, 0.43, 0.012, 40)), slateMat);
      backMedallion.rotation.x = Math.PI * 0.5;
      backMedallion.position.set(0.04, 1.04, -0.252);
      grp.add(backMedallion, decoRing);

      // Clean cyan neon rim hugging the cathedral arch crown (no loose floating white arc!)
      const haloMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 1.35, toneMapped: false
      }));
      this._plasmaGlowMats.push(haloMat);
      const rearHaloArc = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.51, 0.008, 10, 44, Math.PI * 1.0)), haloMat);
      rearHaloArc.position.set(0.04, 1.04, -0.265);
      grp.add(rearHaloArc);

      this._stainedGlassMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0x0f766e, emissive: 0x14b8a6, emissiveIntensity: 0.70, roughness: 0.22, metalness: 0.1
      }));
      for (const sx of [-0.33, 0.33]) {
        const win = new THREE.Mesh(this._regGeo(new THREE.CapsuleGeometry(0.052, 0.34, 8, 16)), this._stainedGlassMat);
        win.scale.z = 0.25;
        win.position.set(0.04 + sx, 0.92, -0.244);
        const winFrame = new THREE.Mesh(this._regGeo(new THREE.CapsuleGeometry(0.060, 0.34, 8, 16)), darkBrassMat);
        winFrame.scale.z = 0.16;
        winFrame.position.set(0.04 + sx, 0.92, -0.248);
        grp.add(winFrame, win);
      }

      for (const sx of [-0.46, 0.54]) {
        const pil = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.052, 0.82, 0.08)), darkBrassMat);
        pil.position.set(sx, 0.63, -0.26);
        grp.add(pil);
      }

      for (let r = -7; r <= 7; r++) {
        const a = r * 0.19;
        const len = r % 2 === 0 ? 0.42 : 0.32;
        const ray = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.015, len, 0.012)), brassMat);
        ray.position.set(0.04 + Math.sin(a) * (len * 0.5 + 0.06), 1.04 + Math.cos(a) * (len * 0.5 + 0.06), -0.240);
        ray.rotation.z = -a;
        grp.add(ray);
      }

      const stripGeo = this._scaleBoxUV(this._regGeo(new THREE.BoxGeometry(0.76, 0.075, 0.014)), 0.76, 0.075, 0.014, 0.064);
      const strip = new THREE.Mesh(stripGeo, mosaicMat);
      strip.position.set(0.04, 0.33, -0.245);
      grp.add(strip);

      this.rootGroup.add(grp);
    }
  _buildChassisAndBrewBay(THREE) {
      const { brassMat, darkBrassMat, copperMat, chromeMat, ironMat, walnutMat } = this.mats;
      const body = new THREE.Group();
      body.name = 'ChassisAndBrewBay';

      const mainCabinet = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.58, 0.52, 0.23)), ironMat);
      mainCabinet.position.set(0.02, 0.49, -0.10);
      const cabWalnutFront = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.52, 0.46, 0.024)), walnutMat);
      cabWalnutFront.position.set(0.02, 0.49, 0.012);
      const cabTopTrim = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.62, 0.032, 0.27)), brassMat);
      cabTopTrim.position.set(0.02, 0.765, -0.09);
      body.add(mainCabinet, cabWalnutFront, cabTopTrim);

      // 3 Brass Petcock Valve Knobs along Left Bulkhead Wall (clear of pressure gauge!)
      for (const [py, pCol] of [[0.55, 0xd97706], [0.46, 0x0d9488], [0.37, 0xd4a24c]]) {
        const pStem = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.010, 0.012, 0.032, 12)), darkBrassMat);
        pStem.rotation.x = Math.PI * 0.5;
        pStem.position.set(-0.20, py, 0.036);
        const pKnob = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 14)), brassMat);
        pKnob.rotation.x = Math.PI * 0.5;
        pKnob.position.set(-0.20, py, 0.052);
        const pGem = new THREE.Mesh(
          this._regGeo(new THREE.SphereGeometry(0.008, 10, 8)),
          this._regMat(new THREE.MeshStandardMaterial({ color: pCol, emissive: pCol, emissiveIntensity: 0.75 }))
        );
        pGem.position.set(-0.20, py, 0.058);
        body.add(pStem, pKnob, pGem);
      }

      for (const sx of [-0.26, 0.30]) {
        const col = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.025, 0.029, 0.52, 16)), darkBrassMat);
        col.position.set(sx, 0.49, 0.032);
        const capT = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.034, 0.030, 0.024, 16)), brassMat);
        capT.position.set(sx, 0.75, 0.032);
        const capB = capT.clone();
        capB.position.y = 0.232;
        body.add(col, capT, capB);
      }

      this._furnaceMat = this._regMat(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime;
          uniform float uIntensity;
          varying vec2 vUv;
          void main() {
            float y = vUv.y;
            float flicker = 0.85 + 0.15 * sin(uTime * 11.0 + vUv.x * 16.0) * cos(uTime * 7.0);
            float tongues = 0.5 + 0.5 * sin(vUv.x * 22.0 + sin(uTime * 6.0 + y * 5.0));
            float heat = (1.0 - y * 0.65) * (0.7 + 0.35 * tongues) * flicker * uIntensity;
            vec3 deep = vec3(0.55, 0.12, 0.01);
            vec3 gold = vec3(1.00, 0.68, 0.18);
            vec3 core = vec3(1.00, 0.94, 0.72);
            vec3 col = heat < 0.6 ? mix(deep, gold, heat / 0.6) : mix(gold, core, clamp((heat - 0.6) / 0.6, 0.0, 1.0));
            gl_FragColor = vec4(col * (1.1 + heat * 0.4), 1.0);
          }
        `,
        toneMapped: false
      }));
      const hearthBack = new THREE.Mesh(this._regGeo(new THREE.PlaneGeometry(0.24, 0.16)), this._furnaceMat);
      hearthBack.position.set(0.02, 0.40, 0.026);
      const hearthFrame = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.27, 0.19, 0.018)), brassMat);
      hearthFrame.position.set(0.02, 0.40, 0.016);
      body.add(hearthFrame, hearthBack);
      for (let i = -3; i <= 3; i++) {
        const bar = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 8)), ironMat);
        bar.position.set(0.02 + i * 0.032, 0.40, 0.033);
        body.add(bar);
      }

      const hexDrum = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.38, 24)), copperMat);
      hexDrum.rotation.z = Math.PI * 0.5;
      hexDrum.position.set(0.02, 0.61, 0.04);
      body.add(hexDrum);
      for (const bx of [-0.12, 0.02, 0.16]) {
        const ring = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.070, 0.007, 10, 24)), brassMat);
        ring.rotation.y = Math.PI * 0.5;
        ring.position.set(bx, 0.61, 0.04);
        body.add(ring);
      }

      // Overhanging Brew Head Canopy centered at x = 0.02
      const canopyBox = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.32, 0.11, 0.28)), ironMat);
      canopyBox.position.set(0.02, 0.79, 0.12);
      const canopyTrim = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.34, 0.026, 0.30)), brassMat);
      canopyTrim.position.set(0.02, 0.735, 0.12);
      const canopyWalnutCap = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.31, 0.032, 0.26)), walnutMat);
      canopyWalnutCap.position.set(0.02, 0.86, 0.11);
      const switchPlate = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.28, 0.068, 0.012)), darkBrassMat);
      switchPlate.position.set(0.02, 0.795, 0.262);
      body.add(canopyBox, canopyTrim, canopyWalnutCap, switchPlate);

      this._toggleArms = [];
      for (const [tx, jCol] of [[-0.08, 0xf59e0b], [0.02, 0x22d3ee], [0.12, 0xe11d48]]) {
        const nut = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 6)), chromeMat);
        nut.rotation.x = Math.PI * 0.5;
        nut.position.set(tx, 0.78, 0.269);
        const arm = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0022, 0.0035, 0.022, 8)), chromeMat);
        arm.position.set(tx, 0.78, 0.280);
        arm.rotation.x = Math.PI * 0.42;
        const jewel = new THREE.Mesh(
          this._regGeo(new THREE.SphereGeometry(0.0065, 10, 8)),
          this._regMat(new THREE.MeshStandardMaterial({ color: jCol, emissive: jCol, emissiveIntensity: 1.35 }))
        );
        jewel.position.set(tx, 0.812, 0.269);
        body.add(nut, arm, jewel);
        this._toggleArms.push(arm);
      }

      for (const sx of [-0.09, 0.13]) {
        body.add(this._createTube([
          [sx, 0.54, 0.02],
          [sx, 0.67, 0.08],
          [sx, 0.73, 0.18]
        ], 0.012, brassMat, 14, 10).mesh);
      }

      for (const sx of [-0.09, 0.13]) {
        const dPipe = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.30, 10)), chromeMat);
        dPipe.position.set(sx, 0.40, 0.11);
        const collar = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 12)), brassMat);
        collar.position.set(sx, 0.265, 0.11);
        body.add(dPipe, collar);
      }

      this.rootGroup.add(body);
    }
  _buildBoilerCore(THREE) {
    const { brassMat, darkBrassMat, copperMat, chromeMat } = this.mats;
    const boilerGrp = new THREE.Group();
    boilerGrp.name = 'GaudiBoilerCore';

    // Twin Gaudí parabolic brass buttress arches placed cleanly inboard (x = ±0.22) so they NEVER hit the gears!
    for (const sx of [-1, 1]) {
      boilerGrp.add(this._createTube([
        [0.04 + sx * 0.22, 0.78, -0.09],
        [0.04 + sx * 0.26, 0.98, -0.06],
        [0.04 + sx * 0.19, 1.18, -0.07],
        [0.04 + sx * 0.10, 1.32, -0.07]
      ], 0.018, brassMat, 22, 10).mesh);
    }

    // Main Gaudí Ribbed Hammered-Copper Dome Boiler
    const drum = new THREE.Group();
    drum.position.set(0.05, 0.90, -0.07);
    const boilerProfile = [
      { r: 0.001, y: 0.00, fillet: 0 },
      { r: 0.15,  y: 0.00, fillet: 0.03, segs: 5 },
      { r: 0.225, y: 0.08, fillet: 0.04, segs: 6 },
      { r: 0.235, y: 0.34, fillet: 0.04, segs: 6 },
      { r: 0.205, y: 0.46, fillet: 0.05, segs: 6 },
      { r: 0.125, y: 0.55, fillet: 0.03, segs: 5 },
      { r: 0.075, y: 0.60, fillet: 0.02, segs: 4 },
      { r: 0.001, y: 0.61, fillet: 0 }
    ];
    drum.add(new THREE.Mesh(this._createFilletedLathe(boilerProfile, 48), copperMat));

    for (const [by, rBand] of [[0.10, 0.234], [0.24, 0.239], [0.38, 0.226]]) {
      const band = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(rBand, 0.010, 12, 48)), brassMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = by;
      drum.add(band);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rv = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.006, 8, 6)), darkBrassMat);
        rv.position.set(Math.cos(a) * (rBand + 0.009), by, Math.sin(a) * (rBand + 0.009));
        drum.add(rv);
      }
    }

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const c = Math.cos(a), s = Math.sin(a);
      drum.add(this._createTube([
        [c * 0.228, 0.08, s * 0.228],
        [c * 0.242, 0.24, s * 0.242],
        [c * 0.214, 0.44, s * 0.214],
        [c * 0.095, 0.58, s * 0.095]
      ], 0.0085, brassMat, 20, 8).mesh);
    }

    const crown = new THREE.Mesh(this._createFilletedLathe([
      { r: 0.092, y: 0.58, fillet: 0.01, segs: 4 },
      { r: 0.105, y: 0.62, fillet: 0.01, segs: 4 },
      { r: 0.068, y: 0.67, fillet: 0.01, segs: 4 },
      { r: 0.076, y: 0.71, fillet: 0.008, segs: 4 },
      { r: 0.032, y: 0.77, fillet: 0.01, segs: 4 },
      { r: 0.001, y: 0.81, fillet: 0 }
    ], 32), chromeMat);
    drum.add(crown);
    boilerGrp.add(drum);

    // Secondary Auxiliary Copper Pressure Accumulator Drum mounted solidly on Left Side Deck
    const aux = new THREE.Group();
    aux.position.set(-0.28, 0.84, -0.10);
    const auxBody = new THREE.Mesh(this._createFilletedLathe([
      { r: 0.001, y: 0.00, fillet: 0 },
      { r: 0.075, y: 0.00, fillet: 0.02, segs: 4 },
      { r: 0.096, y: 0.05, fillet: 0.02, segs: 5 },
      { r: 0.096, y: 0.25, fillet: 0.02, segs: 5 },
      { r: 0.068, y: 0.31, fillet: 0.02, segs: 4 },
      { r: 0.001, y: 0.32, fillet: 0 }
    ], 32), copperMat);
    const auxBand = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.098, 0.007, 10, 32)), brassMat);
    auxBand.rotation.x = Math.PI * 0.5;
    auxBand.position.y = 0.15;
    aux.add(auxBody, auxBand);
    boilerGrp.add(aux);

    // Overhead Pressure Bridge + Lever-Weighted Safety Blow-Off Valve
    boilerGrp.add(this._createTube([
      [-0.20, 1.12, -0.10],
      [-0.08, 1.18, -0.09],
      [ 0.00, 1.16, -0.07]
    ], 0.014, brassMat, 14, 10).mesh);

    const valveStem = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.055, 14)), brassMat);
    valveStem.position.set(-0.10, 1.21, -0.09);
    const safetyLever = new THREE.Group();
    safetyLever.position.set(-0.12, 1.23, -0.09);
    const lBar = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.14, 0.008, 0.008)), chromeMat);
    lBar.position.x = 0.05;
    const weight = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.032, 16)), darkBrassMat);
    weight.position.set(0.105, -0.006, 0);
    safetyLever.add(lBar, weight);
    this._safetyLever = safetyLever;
    boilerGrp.add(valveStem, safetyLever);

    this.rootGroup.add(boilerGrp);
  }

  _buildCondenserAndChimney(THREE) {
    const { brassMat, darkBrassMat, copperMat, glassMat } = this.mats;
    const cond = new THREE.Group();
    cond.name = 'CondenserAndSteamHorn';

    // Swan-Neck Vapor Conduit from Boiler Crown into Glass Condenser & down into Aux Tank
    cond.add(this._createTube([
      [ 0.05, 1.56, -0.07],
      [-0.02, 1.78, -0.08],
      [-0.22, 1.76, -0.10],
      [-0.28, 1.54, -0.10]
    ], 0.017, copperMat, 26, 12).mesh);
    cond.add(this._createFlangedJoint([0.05, 1.56, -0.07], [0, 1, 0], 0.019, brassMat, darkBrassMat));

    const cylPos = [-0.28, 1.38, -0.10];
    const condGlass = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.30, 28)), glassMat);
    condGlass.position.set(...cylPos);
    const capTop = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 28)), brassMat);
    capTop.position.set(cylPos[0], cylPos[1] + 0.155, cylPos[2]);
    const capBot = capTop.clone();
    capBot.position.y = cylPos[1] - 0.155;
    cond.add(condGlass, capTop, capBot);

    // Vertical copper neck joining condenser bottom cleanly into Auxiliary Accumulator Tank!
    const neck = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.024, 0.10, 16)), copperMat);
    neck.position.set(-0.28, 1.18, -0.10);
    cond.add(neck);
    cond.add(this._createFlangedJoint([-0.28, 1.19, -0.10], [0, 1, 0], 0.022, brassMat, darkBrassMat));

    const helixPts = [];
    for (let i = 0; i <= 90; i++) {
      const t = i / 90, a = t * 5.5 * Math.PI * 2;
      helixPts.push([
        cylPos[0] + Math.cos(a) * 0.038,
        cylPos[1] + 0.12 - t * 0.24,
        cylPos[2] + Math.sin(a) * 0.038
      ]);
    }
    cond.add(this._createTube(helixPts, 0.0075, copperMat, 90, 8).mesh);

    // Tapered Brass Steam Horn Chimney
    cond.add(this._createTube([
      [ 0.05, 1.48, -0.18],
      [ 0.08, 1.68, -0.22],
      [ 0.02, 1.88, -0.18],
      [-0.02, 2.02, -0.14]
    ], 0.032, brassMat, 24, 14).mesh);
    const bellGeo = this._createFilletedLathe([
      { r: 0.032, y: 0.00, fillet: 0 },
      { r: 0.042, y: 0.04, fillet: 0.015, segs: 4 },
      { r: 0.078, y: 0.10, fillet: 0.012, segs: 5 },
      { r: 0.084, y: 0.115, fillet: 0.006, segs: 4 },
      { r: 0.070, y: 0.115, fillet: 0 },
      { r: 0.028, y: 0.01, fillet: 0 }
    ], 32);
    const bell = new THREE.Mesh(bellGeo, copperMat);
    bell.position.set(-0.02, 2.00, -0.14);
    bell.rotation.z = 0.16;
    bell.rotation.x = 0.14;
    cond.add(bell);

    this.rootGroup.add(cond);
  }

  _buildSightGlass(THREE) {
      const { brassMat, glassMat } = this.mats;
      const sightGrp = new THREE.Group();
      sightGrp.name = 'BoilerSightGlass';
      // Moved cleanly outward & forward from the boiler wall so it clears the copper tank & brass ribs!
      sightGrp.position.set(0.285, 1.14, 0.115);

      const sBot = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.022, 0.024, 16)), brassMat);
      sBot.position.y = -0.11;
      const sTop = sBot.clone();
      sTop.position.y = 0.11;
      const sGlass = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.20, 20)), glassMat);
      const sFluidMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0xd97706, emissive: 0xb45309, emissiveIntensity: 0.75, roughness: 0.15, transparent: true, opacity: 0.78
      }));
      const sFluid = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 16)), sFluidMat);
      sFluid.position.y = -0.015;
      sightGrp.add(sBot, sTop, sGlass, sFluid);

      // Angled horizontal brass mounting standoffs linking sight glass cleanly into the copper tank
      for (const sy of [-0.11, 0.11]) {
        const arm = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.095, 10)), brassMat);
        arm.rotation.set(Math.PI * 0.5, 0, 0.65);
        arm.position.set(-0.028, sy, -0.036);
        sightGrp.add(arm);
      }

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const rod = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0026, 0.0026, 0.21, 8)), brassMat);
        rod.position.set(Math.cos(a) * 0.019, 0, Math.sin(a) * 0.019);
        sightGrp.add(rod);
      }

      this._sightBubbles = [];
      for (let b = 0; b < 8; b++) {
        const bm = new THREE.Mesh(
          this._regGeo(new THREE.SphereGeometry(0.0038 + Math.random() * 0.0025, 8, 6)),
          this._regMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }))
        );
        bm.userData = { t: Math.random(), spd: 0.55 + Math.random() * 0.55, r: Math.random() * 0.006, ang: Math.random() * 6.28 };
        sightGrp.add(bm);
        this._sightBubbles.push(bm);
      }
      this.rootGroup.add(sightGrp);
    }
  _buildGroupHeadAndPortafilter(THREE) {
      const { brassMat, darkBrassMat, chromeMat, walnutMat } = this.mats;
      const grp = new THREE.Group();
      grp.name = 'BrewGroupHead';
      grp.position.set(0.02, 0.26, 0.22);

      const groupBell = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.001, y: 0.315, fillet: 0 },
        { r: 0.074, y: 0.315, fillet: 0.006, segs: 4 },
        { r: 0.076, y: 0.355, fillet: 0.012, segs: 4 },
        { r: 0.104, y: 0.425, fillet: 0.016, segs: 5 },
        { r: 0.094, y: 0.480, fillet: 0.010, segs: 4 },
        { r: 0.001, y: 0.485, fillet: 0 }
      ], 36), brassMat);
      const groupCollar = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.098, 0.008, 10, 36)), darkBrassMat);
      groupCollar.rotation.x = Math.PI * 0.5;
      groupCollar.position.y = 0.435;
      grp.add(groupBell, groupCollar);

      // Classic Pull-Lever mounted on TOP of canopy walnut cap, cleanly below the raised Nixie shelf!
      const leverPivot = new THREE.Group();
      leverPivot.position.set(0, 0.625, -0.05);
      const clevis = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.020, 0.042, 14)), brassMat);
      clevis.rotation.z = Math.PI * 0.5;
      const leverArm = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0085, 0.010, 0.18, 12)), chromeMat);
      leverArm.position.set(0, 0.078, 0.046);
      leverArm.rotation.x = 0.52;
      const leverKnob = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.010, y: 0.00, fillet: 0.004, segs: 4 },
        { r: 0.018, y: 0.035, fillet: 0.009, segs: 5 },
        { r: 0.015, y: 0.08, fillet: 0.007, segs: 4 },
        { r: 0.001, y: 0.09, fillet: 0 }
      ], 16), walnutMat);
      leverKnob.position.set(0, 0.145, 0.088);
      leverKnob.rotation.x = 0.52;
      leverPivot.add(clevis, leverArm, leverKnob);
      this._brewLever = leverPivot;
      grp.add(leverPivot);

      const haloMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0x06b6d4, emissiveIntensity: 1.25, toneMapped: false
      }));
      this._plasmaGlowMats.push(haloMat);
      const heaterHalo = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.075, 0.0045, 10, 32)), haloMat);
      heaterHalo.rotation.x = Math.PI * 0.5;
      heaterHalo.position.y = 0.325;
      grp.add(heaterHalo);

      const pf = new THREE.Group();
      pf.position.set(0, 0.30, 0);
      pf.rotation.y = 0.42;
      const basket = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.068, 0.058, 0.048, 28)), chromeMat);
      const spoutBase = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.018, 0.016, 0.024, 16)), brassMat);
      spoutBase.position.y = -0.032;
      for (const sx of [-0.020, 0.020]) {
        const sp = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0065, 0.0048, 0.026, 12)), brassMat);
        sp.position.set(sx, -0.044, 0);
        sp.rotation.z = sx > 0 ? -0.42 : 0.42;
        pf.add(sp);
      }
      const stem = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.010, 0.012, 0.06, 12)), chromeMat);
      stem.rotation.x = Math.PI * 0.5;
      stem.position.set(0, 0.004, 0.085);
      const handle = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.013, y: 0.00, fillet: 0.005, segs: 4 },
        { r: 0.020, y: 0.08, fillet: 0.01, segs: 5 },
        { r: 0.016, y: 0.14, fillet: 0.008, segs: 4 },
        { r: 0.001, y: 0.15, fillet: 0 }
      ], 20), walnutMat);
      handle.rotation.x = Math.PI * 0.5;
      handle.position.set(0, 0.004, 0.11);
      const pommel = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.015, 12, 10)), brassMat);
      pommel.position.set(0, 0.004, 0.258);
      pf.add(basket, spoutBase, stem, handle, pommel);
      grp.add(pf);

      const streamGrp = new THREE.Group();
      const streamMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0xb45309, emissive: 0x6b2f06, emissiveIntensity: 0.55, roughness: 0.1, transparent: true, opacity: 0.92
      }));
      for (const sx of [-0.018, 0.018]) {
        const sMesh = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0036, 0.0026, 0.21, 10)), streamMat);
        sMesh.position.set(sx, 0.145, 0.03);
        streamGrp.add(sMesh);
      }
      this._espressoStream = streamGrp;
      grp.add(streamGrp);

      this.rootGroup.add(grp);
    }

  _buildEspressoCupAndSaucer(THREE) {
      const { brassMat, darkBrassMat, porcelainMat } = this.mats;
      const cupGrp = new THREE.Group();
      cupGrp.name = 'EspressoCupAndSaucer';
      cupGrp.position.set(0.02, 0.262, 0.27);

      const saucer = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.001, y: 0.00, fillet: 0 },
        { r: 0.045, y: 0.00, fillet: 0.005, segs: 4 },
        { r: 0.092, y: 0.018, fillet: 0.005, segs: 4 },
        { r: 0.088, y: 0.022, fillet: 0.004, segs: 3 },
        { r: 0.040, y: 0.008, fillet: 0 },
        { r: 0.001, y: 0.008, fillet: 0 }
      ], 32), brassMat);
      cupGrp.add(saucer);

      const spoon = new THREE.Group();
      spoon.position.set(-0.052, 0.018, 0.055);
      spoon.rotation.set(0.08, 0.55, -0.06);
      const spHandle = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.002, 0.0025, 0.075, 8)), brassMat);
      spHandle.rotation.z = Math.PI * 0.5;
      const spBowl = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.009, 10, 8)), brassMat);
      spBowl.scale.set(1.3, 0.35, 0.9);
      spBowl.position.x = 0.040;
      spoon.add(spHandle, spBowl);
      cupGrp.add(spoon);

      const cupBody = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.001, y: 0.009, fillet: 0 },
        { r: 0.036, y: 0.009, fillet: 0.008, segs: 4 },
        { r: 0.056, y: 0.085, fillet: 0.012, segs: 5 },
        { r: 0.060, y: 0.115, fillet: 0.005, segs: 4 },
        { r: 0.053, y: 0.115, fillet: 0 },
        { r: 0.034, y: 0.022, fillet: 0 },
        { r: 0.001, y: 0.022, fillet: 0 }
      ], 32), porcelainMat);
      const goldRim = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.056, 0.0028, 8, 32)), brassMat);
      goldRim.rotation.x = Math.PI * 0.5;
      goldRim.position.y = 0.113;
      const goldBelt = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.049, 0.0022, 8, 32)), brassMat);
      goldBelt.rotation.x = Math.PI * 0.5;
      goldBelt.position.y = 0.055;
      const cupHandle = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.025, 0.005, 10, 20, Math.PI * 1.25)), darkBrassMat);
      cupHandle.position.set(0.056, 0.066, 0);
      cupHandle.rotation.z = -Math.PI * 0.62;
      cupGrp.add(cupBody, goldRim, goldBelt, cupHandle);

      const coffeeMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0x3b1a08, emissive: 0x260d02, emissiveIntensity: 0.45, roughness: 0.18
      }));
      this._espressoCupFluid = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.049, 0.037, 0.080, 24)), coffeeMat);
      this._espressoCupFluid.position.y = 0.062;
      const cremaRing = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0495, 0.0495, 0.008, 24)),
        this._regMat(new THREE.MeshStandardMaterial({ color: 0xd99148, roughness: 0.45 }))
      );
      cremaRing.position.y = 0.040;
      this._cremaRing = cremaRing;
      this._espressoCupFluid.add(cremaRing);
      cupGrp.add(this._espressoCupFluid);

      cupGrp.visible = Boolean(this.params.showEspressoCup);
      this._cupGroup = cupGrp;
      this.rootGroup.add(cupGrp);
    }
  _buildMilkshakeVortexStation(THREE) {
      const { brassMat, darkBrassMat, copperMat, chromeMat, ironMat, glassMat, creamMat, redEnamelMat } = this.mats;
      const wing = new THREE.Group();
      wing.name = 'MilkshakeVortexStation';
      wing.position.set(-0.46, 0.24, 0.12);

      // Pedestal column cleanly directly beneath the rear of the Milkshake Jar's brass cradle (never sticks above!)
      const colBase = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.045, 0.058, 0.038, 20)), darkBrassMat);
      colBase.position.set(-0.04, 0.005, -0.09);
      const colShaft = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.39, 16)), ironMat);
      colShaft.position.set(-0.04, 0.21, -0.09);
      const cradleRing = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.032, 20)), brassMat);
      cradleRing.position.set(0.0, 0.405, 0.0);
      const cradleArm = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.06, 0.026, 0.11)), brassMat);
      cradleArm.position.set(-0.02, 0.405, -0.045);
      wing.add(colBase, colShaft, cradleRing, cradleArm);

      // Horizontal brass manifold pipe from Main Chassis directly into the Bottom Brass Cradle (below glass!)
      wing.add(this._createTube([
        [0.22, 0.405, -0.10],
        [0.11, 0.405, -0.04],
        [0.00, 0.405,  0.00]
      ], 0.017, brassMat, 16, 10).mesh);

      // Top copper vapor pipe arching gracefully into the CENTER TOP of the Milkshake Chrome Lid!
      wing.add(this._createTube([
        [0.18, 0.90, -0.22],
        [0.10, 0.98, -0.10],
        [0.00, 0.85,  0.00]
      ], 0.011, copperMat, 18, 10).mesh);

      const mixer = new THREE.Group();
      mixer.position.set(0, 0.42, 0);

      const glassJar = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.055, y: 0.00, fillet: 0.01, segs: 4 },
        { r: 0.092, y: 0.10, fillet: 0.02, segs: 5 },
        { r: 0.102, y: 0.34, fillet: 0.02, segs: 5 },
        { r: 0.084, y: 0.39, fillet: 0.01, segs: 4 }
      ], 36), glassMat);
      const botCap = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.068, 0.078, 0.042, 24)), brassMat);
      botCap.position.y = -0.012;
      const topCap = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.094, 0.088, 0.042, 24)), chromeMat);
      topCap.position.y = 0.40;
      const topFinial = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.032, 16)), brassMat);
      topFinial.position.y = 0.432;
      mixer.add(glassJar, botCap, topCap, topFinial);

      // Brass Tap Spigot on front-bottom of milkshake jar
      const tapPipe = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.060, 12)), brassMat);
      tapPipe.rotation.x = Math.PI * 0.5;
      tapPipe.position.set(0.01, 0.02, 0.085);
      const tapSpout = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.007, 0.005, 0.030, 10)), copperMat);
      tapSpout.position.set(0.01, 0.005, 0.112);
      mixer.add(tapPipe, tapSpout);

      // Compact Helical Copper Cooling Spiral tucked neatly under the Mixer (clears tumbler & cherry!)
      const coolPts = [];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48, a = t * 3.0 * Math.PI * 2;
        coolPts.push([Math.cos(a) * 0.030, -0.04 - t * 0.14, -0.02 + Math.sin(a) * 0.030]);
      }
      mixer.add(this._createTube(coolPts, 0.008, copperMat, 48, 8).mesh);

      this._shakeLiquidMat = this._regMat(new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: 1.0 },
          uColA: { value: new THREE.Color(0xc06c84) },
          uColB: { value: new THREE.Color(0x6b3e26) },
          uColC: { value: new THREE.Color(0xfdf2f8) }
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vLocal;
          void main() {
            vUv = uv;
            vLocal = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uSpeed;
          uniform vec3 uColA;
          uniform vec3 uColB;
          uniform vec3 uColC;
          varying vec2 vUv;
          varying vec3 vLocal;
          void main() {
            float ang = atan(vLocal.z, vLocal.x);
            float swirl = 0.5 + 0.5 * sin(ang * 4.0 + vUv.y * 16.0 - uTime * (4.0 + uSpeed * 7.0));
            float froth = smoothstep(0.68, 0.96, vUv.y + 0.05 * sin(ang * 5.0 - uTime * 5.0));
            vec3 body = mix(uColA, uColB, swirl * 0.65);
            vec3 col = mix(body, uColC, froth * 0.85);
            gl_FragColor = vec4(col * (0.82 + 0.25 * swirl), 0.86);
          }
        `,
        transparent: true,
        depthWrite: false
      }));
      const fluidCone = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.084, 0.048, 0.30, 28, 8)), this._shakeLiquidMat);
      fluidCone.position.y = 0.17;
      mixer.add(fluidCone);

      const imp = new THREE.Group();
      const shaft = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 12)), chromeMat);
      shaft.position.y = 0.21;
      imp.add(shaft);
      for (let k = 0; k < 3; k++) {
        const blade = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.11, 0.018, 0.006)), chromeMat);
        blade.position.y = 0.09 + k * 0.08;
        blade.rotation.y = k * 1.05;
        blade.rotation.x = 0.35;
        imp.add(blade);
      }
      this._shakeImpeller = imp;
      mixer.add(imp);
      wing.add(mixer);

      // Tall Frosted Milkshake Tumbler seated squarely on the left end of the drip grate
      const tumbler = new THREE.Group();
      tumbler.position.set(0.02, 0.022, 0.16);
      const tGlass = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.001, y: 0.00, fillet: 0 },
        { r: 0.040, y: 0.00, fillet: 0.008, segs: 4 },
        { r: 0.054, y: 0.17, fillet: 0.006, segs: 4 },
        { r: 0.048, y: 0.17, fillet: 0 },
        { r: 0.036, y: 0.012, fillet: 0 }
      ], 28), glassMat);
      const tRing = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.043, 0.004, 8, 28)), darkBrassMat);
      tRing.rotation.x = Math.PI * 0.5;
      tRing.position.y = 0.024;
      this._shakeTumblerFluid = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.045, 0.035, 0.13, 24)), this._shakeLiquidMat);
      this._shakeTumblerFluid.position.y = 0.075;

      const whip = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.042, y: 0.14, fillet: 0.008, segs: 4 },
        { r: 0.031, y: 0.165, fillet: 0.008, segs: 4 },
        { r: 0.018, y: 0.188, fillet: 0.006, segs: 4 },
        { r: 0.002, y: 0.205, fillet: 0 }
      ], 20), creamMat);
      const cherry = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.012, 12, 10)), redEnamelMat);
      cherry.position.set(-0.005, 0.208, 0.004);

      const straw = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0042, 0.0042, 0.23, 10)), copperMat);
      straw.position.set(0.015, 0.13, 0.0);
      straw.rotation.z = -0.20;
      tumbler.add(tGlass, tRing, this._shakeTumblerFluid, whip, cherry, straw);
      wing.add(tumbler);

      // Pair of Warm Vacuum Tubes seated cleanly on the flat rear-left brass deck (zero grate overlap!)
      for (const [dx, dz] of [[0.14, -0.04], [0.14, -0.14]]) {
        const sock = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.024, 16)), darkBrassMat);
        sock.position.set(dx, 0.00, dz);
        const tGlassTube = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 16)), glassMat);
        tGlassTube.position.set(dx, 0.048, dz);
        const filMat = this._regMat(new THREE.MeshStandardMaterial({
          color: 0xffd596, emissive: 0xff6b1a, emissiveIntensity: 1.5, toneMapped: false
        }));
        const fil = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.052, 10)), filMat);
        fil.position.set(dx, 0.044, dz);
        wing.add(sock, tGlassTube, fil);
      }

      this.rootGroup.add(wing);
    }

  _buildGearTrain(THREE) {
      const { brassMat, darkBrassMat, copperMat, chromeMat, ironMat, glassMat } = this.mats;
      const mech = new THREE.Group();
      mech.name = 'GearTrain';
      mech.position.set(0.55, 0.225, -0.02);

      const framePlate = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.32, 0.77, 0.036)), ironMat);
      framePlate.position.set(0.02, 0.39, 0.00);
      const frameBaseFoot = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.36, 0.036, 0.24)), darkBrassMat);
      frameBaseFoot.position.set(0.02, 0.018, -0.04);
      const frameTopDeck = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.35, 0.036, 0.18)), brassMat);
      frameTopDeck.position.set(0.02, 0.785, -0.02);
      mech.add(framePlate, frameBaseFoot, frameTopDeck);

      const motorGroup = new THREE.Group();
      motorGroup.position.set(0.01, 0.16, -0.11);
      const mBody = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.19, 24)), ironMat);
      mBody.rotation.x = Math.PI * 0.5;
      motorGroup.add(mBody);
      for (let f = -3; f <= 3; f++) {
        const fin = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.100, 0.100, 0.008, 24)), copperMat);
        fin.rotation.x = Math.PI * 0.5;
        fin.position.z = f * 0.022;
        motorGroup.add(fin);
      }
      const mEndBell = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.088, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), darkBrassMat);
      mEndBell.rotation.x = -Math.PI * 0.5;
      mEndBell.position.z = -0.095;
      const mStand = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.14, 0.12, 0.16)), ironMat);
      mStand.position.y = -0.10;
      motorGroup.add(mEndBell, mStand);
      mech.add(motorGroup);

      const N0 = 18, r0 = 0.125;
      const N1 = 12, r1 = 0.083333;
      const N2 = 22, r2 = 0.152778;

      const x0 = 0.01, y0 = 0.21;
      const theta01 = 1.42;
      const x1 = x0 + (r0 + r1) * Math.cos(theta01);
      const y1 = y0 + (r0 + r1) * Math.sin(theta01);

      const theta12 = 1.62;
      const x2 = x1 + (r1 + r2) * Math.cos(theta12);
      const y2 = y1 + (r1 + r2) * Math.sin(theta12);

      const phase0 = 0.0;
      const phase1 = theta01 * (1 + N0 / N1) + Math.PI * (1 - 1 / N1);
      const phase2 = theta12 * (1 + N1 / N2) - (N1 / N2) * phase1 + Math.PI * (1 - 1 / N2);

      this._gears = [];
      const gearSpecs = [
        { teeth: N0, r: r0, th: 0.024, bore: 0.026, x: x0, y: y0, z: 0.056, mat: brassMat,     ratio: 1.0,      phase: phase0 },
        { teeth: N1, r: r1, th: 0.026, bore: 0.020, x: x1, y: y1, z: 0.056, mat: copperMat,    ratio: -N0 / N1, phase: phase1 },
        { teeth: N2, r: r2, th: 0.022, bore: 0.030, x: x2, y: y2, z: 0.056, mat: darkBrassMat, ratio: N0 / N2,  phase: phase2 }
      ];
      for (const gs of gearSpecs) {
        const gMesh = this._createSpurGearMesh(gs.teeth, gs.r, gs.th, gs.bore, gs.mat);
        gMesh.position.set(gs.x, gs.y, gs.z);
        const hub = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(gs.bore * 1.15, gs.bore * 1.15, gs.th + 0.026, 16)), chromeMat);
        hub.rotation.x = Math.PI * 0.5;
        gMesh.add(hub);

        const axle = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(gs.bore * 0.72, gs.bore * 0.72, 0.08, 14)), chromeMat);
        axle.rotation.x = Math.PI * 0.5;
        axle.position.set(gs.x, gs.y, gs.z - 0.04);

        const block = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.056, 0.056, 0.038)), darkBrassMat);
        block.position.set(gs.x, gs.y, 0.020);
        const oilCup = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.007, 0.005, 0.018, 10)), brassMat);
        oilCup.position.set(gs.x, gs.y + 0.038, 0.020);
        mech.add(gMesh, axle, block, oilCup);
        this._gears.push({ mesh: gMesh, ratio: gs.ratio, phase: gs.phase });
      }

      // Articulated Front-Mounted Eccentric Crank Arm + Connecting Rod + Crosshead Piston!
      const crankArm = new THREE.Group();
      crankArm.position.set(x0, y0, 0.076);
      const crankWeb = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.050, 0.018, 0.010)), brassMat);
      crankWeb.position.x = 0.021;
      const crankPin = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.024, 12)), chromeMat);
      crankPin.rotation.x = Math.PI * 0.5;
      crankPin.position.set(0.042, 0, 0.006);
      crankArm.add(crankWeb, crankPin);
      this._crankArm = crankArm;
      mech.add(crankArm);

      // Hydraulic Glass Press Cylinder & Lower Guide Bushing cleanly aligned at z = 0.078
      const cx = -0.18, cz = 0.078;
      const ramGlass = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 20)), glassMat);
      ramGlass.position.set(cx, 0.50, cz);
      const ramCapT = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.030, 0.030, 0.016, 20)), brassMat);
      ramCapT.position.set(cx, 0.585, cz);
      const ramCapB = ramCapT.clone();
      ramCapB.position.y = 0.415;
      const guideBushing = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 16)), darkBrassMat);
      guideBushing.position.set(cx, 0.37, cz);
      const guideBracket = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.06, 0.014, 0.05)), ironMat);
      guideBracket.position.set(cx + 0.02, 0.37, cz - 0.02);
      mech.add(ramGlass, ramCapT, ramCapB, guideBushing, guideBracket);

      const plunger = new THREE.Group();
      plunger.position.set(cx, 0.34, cz);
      const clevisEye = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 14)), brassMat);
      clevisEye.rotation.x = Math.PI * 0.5;
      const pShaft = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.14, 12)), chromeMat);
      pShaft.position.y = 0.07;
      const pHead = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.024, 18)), copperMat);
      pHead.position.y = 0.14;
      plunger.add(clevisEye, pShaft, pHead);
      this._pistonPlunger = plunger;

      const rodLen = 0.255;
      const rodGrp = new THREE.Group();
      rodGrp.position.set(-0.08, 0.28, 0.086);
      const rodBar = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(rodLen, 0.010, 0.008)), brassMat);
      const eyeL = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 14)), brassMat);
      eyeL.rotation.x = Math.PI * 0.5;
      eyeL.position.x = -rodLen * 0.5;
      const eyeR = eyeL.clone();
      eyeR.position.x = rodLen * 0.5;
      rodGrp.add(rodBar, eyeL, eyeR);
      this._pistonRod = rodGrp;
      mech.add(plunger, rodGrp);

      this.rootGroup.add(mech);
    }
  _buildFlyballGovernor(THREE) {
      const { brassMat, chromeMat, ironMat } = this.mats;

      // Grounded to the right outer shoulder of the Gearbox Top Deck (x = 0.69), clear of Bean Hopper at x = 0.44!
      const ped = new THREE.Group();
      ped.name = 'GovernorBevelPedestal';
      const gx = 0.69, gz = -0.02;

      const bevelDrum = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.040, 0.046, 0.070, 20)), ironMat);
      bevelDrum.position.set(gx, 1.055, gz);
      const bevelCollar = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.030, 0.038, 0.028, 20)), brassMat);
      bevelCollar.position.set(gx, 1.10, gz);
      const hShaft = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.15, 14)), chromeMat);
      hShaft.rotation.z = Math.PI * 0.5;
      hShaft.position.set(0.61, 0.93, 0.02);
      ped.add(bevelDrum, bevelCollar, hShaft);

      const linkPivot = new THREE.Group();
      linkPivot.position.set(gx, 1.17, gz);
      const linkBar = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.42, 10)), brassMat);
      linkBar.rotation.z = Math.PI * 0.5;
      linkBar.position.x = -0.21;
      linkPivot.add(linkBar);
      this._govLinkage = linkPivot;
      ped.add(linkPivot);
      this.rootGroup.add(ped);

      const gov = new THREE.Group();
      gov.name = 'FlyballGovernor';
      gov.position.set(gx, 1.11, gz);

      const spindle = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.011, 0.013, 0.25, 14)), chromeMat);
      spindle.position.y = 0.125;
      const topCap = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.022, 14, 12)), brassMat);
      topCap.position.y = 0.25;
      const sleeve = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.020, 0.030, 16)), brassMat);
      sleeve.position.y = 0.07;
      this._govSleeve = sleeve;
      gov.add(spindle, topCap, sleeve);

      // Compact arm length (0.14m) so even at 100% Overdrive flare the left flyball stays > 0.03m clear of Bean Hopper!
      this._govArms = [];
      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(0, 0.24, 0);
        const rod = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 8)), chromeMat);
        rod.position.set(0, -0.07, 0);
        const ball = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.024, 16, 14)), brassMat);
        ball.position.set(0, -0.14, 0);
        armPivot.add(rod, ball);
        armPivot.userData.side = sx;
        gov.add(armPivot);
        this._govArms.push(armPivot);
      }
      this._govGroup = gov;
      this.rootGroup.add(gov);
    }

  _buildBeanHopper(THREE) {
      const { brassMat, darkBrassMat, copperMat, ironMat, glassMat } = this.mats;
      const hopper = new THREE.Group();
      hopper.name = 'BeanHopper';
      // Positioned cleanly at x = 0.44 (clear of Upper Gauge at x = 0.22 and Governor at x = 0.69!)
      hopper.position.set(0.44, 1.15, -0.05);

      const grinderHousing = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.078, 0.088, 0.13, 24)), ironMat);
      grinderHousing.position.y = -0.065;
      const grinderRing = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.082, 0.008, 10, 24)), brassMat);
      grinderRing.rotation.x = Math.PI * 0.5;
      grinderRing.position.y = -0.01;
      hopper.add(grinderHousing, grinderRing);

      const hopBase = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.115, 0.070, 0.09, 28)), brassMat);
      hopBase.position.y = 0.02;
      const hopGlass = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.110, y: 0.05, fillet: 0.01, segs: 4 },
        { r: 0.145, y: 0.20, fillet: 0.03, segs: 6 },
        { r: 0.120, y: 0.32, fillet: 0.015, segs: 4 }
      ], 32), glassMat);
      const hopLid = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.130, y: 0.32, fillet: 0.008, segs: 4 },
        { r: 0.076, y: 0.38, fillet: 0.015, segs: 5 },
        { r: 0.016, y: 0.42, fillet: 0.008, segs: 4 },
        { r: 0.001, y: 0.45, fillet: 0 }
      ], 28), copperMat);
      hopper.add(hopBase, hopGlass, hopLid);

      const augerPts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = t * 3.0 * Math.PI * 2;
        augerPts.push([Math.cos(a) * 0.036, 0.04 + t * 0.15, Math.sin(a) * 0.036]);
      }
      const auger = this._createTube(augerPts, 0.009, darkBrassMat, 40, 8).mesh;
      this._augerMesh = auger;
      hopper.add(auger);

      this._hopperPlasmaMat = this._regMat(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x00f2fe) } },
        vertexShader: `varying vec2 vUv; varying vec3 vLocal; void main() { vUv = uv; vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vLocal;
          void main() {
            float ang = atan(vLocal.z, vLocal.x);
            float swirl = 0.5 + 0.5 * sin(ang * 3.0 + vUv.y * 14.0 - uTime * 3.8);
            float fade = smoothstep(0.9, 0.1, vUv.y) * smoothstep(0.0, 0.2, vUv.y);
            gl_FragColor = vec4(uColor * (0.9 + swirl * 0.9), fade * (0.28 + swirl * 0.36));
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }));
      const plasmaGlobe = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.125, 0.095, 0.11, 24, 1, true)), this._hopperPlasmaMat);
      plasmaGlobe.position.y = 0.12;
      hopper.add(plasmaGlobe);

      const beanGeo = this._regGeo(new THREE.SphereGeometry(0.0135, 10, 8));
      beanGeo.scale(1.32, 0.82, 0.96);
      const beanMat = this._regMat(new THREE.MeshStandardMaterial({ color: 0x3b1f0e, roughness: 0.58, metalness: 0.06 }));
      const beanCount = 72;
      const beans = new THREE.InstancedMesh(beanGeo, beanMat, beanCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < beanCount; i++) {
        const layer = Math.floor(i / 18);
        const r = 0.022 + ((i * 7) % 13) * 0.008;
        const a = i * 2.39996;
        const y = 0.11 + layer * 0.032 + (Math.sin(i * 3.1) * 0.010);
        dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        dummy.rotation.set(i * 0.7, i * 1.3, i * 0.9);
        dummy.updateMatrix();
        beans.setMatrixAt(i, dummy.matrix);
      }
      beans.instanceMatrix.needsUpdate = true;
      hopper.add(beans);

      this._hopperBeans = [];
      this.rootGroup.add(hopper);
    }

  _buildSteamWandAndValves(THREE) {
      const { brassMat, darkBrassMat, chromeMat, ironMat, redEnamelMat } = this.mats;
      const grp = new THREE.Group();
      grp.name = 'SteamWandAndValves';

      // Brass 3-Way Valve Block on Right Side of Brew Canopy (cleanly feeds Steam Wand below & Right Red Valve outward!)
      const rightValveBoss = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.036, 0.036, 0.036)), brassMat);
      rightValveBoss.position.set(0.21, 0.77, 0.17);
      grp.add(rightValveBoss);

      grp.add(this._createTube([
        [0.21, 0.75, 0.17],
        [0.24, 0.62, 0.24],
        [0.21, 0.40, 0.29]
      ], 0.009, chromeMat, 18, 10).mesh);
      const grip = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.065, 12)), ironMat);
      grip.position.set(0.23, 0.54, 0.25);
      grip.rotation.x = 0.25;
      const nozzle = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.007, 0.013, 0.028, 12)), brassMat);
      nozzle.position.set(0.21, 0.395, 0.292);
      nozzle.rotation.x = 0.30;
      grp.add(grip, nozzle);

      const pitcher = new THREE.Group();
      pitcher.position.set(0.19, 0.262, 0.30);
      const pBody = new THREE.Mesh(this._createFilletedLathe([
        { r: 0.001, y: 0.00, fillet: 0 },
        { r: 0.042, y: 0.00, fillet: 0.006, segs: 4 },
        { r: 0.036, y: 0.092, fillet: 0.004, segs: 4 },
        { r: 0.040, y: 0.102, fillet: 0 },
        { r: 0.034, y: 0.010, fillet: 0 },
        { r: 0.001, y: 0.010, fillet: 0 }
      ], 28), chromeMat);
      const pHandle = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.024, 0.0042, 8, 18, Math.PI * 1.15)), chromeMat);
      pHandle.position.set(0.036, 0.054, 0);
      pHandle.rotation.z = -Math.PI * 0.58;
      pitcher.add(pBody, pHandle);
      grp.add(pitcher);

      // Left Brass T-Valve Boss centered on the horizontal milkshake pipe (x = -0.35, y = 0.645, z = 0.08)
      const leftValveBoss = new THREE.Mesh(this._regGeo(new THREE.SphereGeometry(0.022, 16, 12)), darkBrassMat);
      leftValveBoss.position.set(-0.35, 0.645, 0.08);
      grp.add(leftValveBoss);

      // Left Red Handwheel faces cleanly forward (+Z) from that boss; Right Red Handwheel extends cleanly right (+X) from rightValveBoss!
      this._valveWheels = [];
      grp.add(this._createHandWheelValve([-0.35, 0.645, 0.132], [Math.PI * 0.5, 0, 0], 0.038, redEnamelMat, brassMat));
      grp.add(this._createHandWheelValve([ 0.265, 0.77, 0.170], [0, 0, -Math.PI * 0.5], 0.038, redEnamelMat, brassMat));

      this.rootGroup.add(grp);
    }
  _buildNixieBank(THREE) {
      const { brassMat, darkBrassMat, walnutMat, glassMat } = this.mats;
      const nixieRack = new THREE.Group();
      nixieRack.name = 'NixieTubeBank';
      // Brought forward to z = 0.215 and y = 1.00 so Nixie tubes sit cleanly in front of the copper boiler dome!
      nixieRack.position.set(0.05, 1.00, 0.215);

      const rackTrim = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.42, 0.014, 0.092)), brassMat);
      rackTrim.position.y = -0.012;
      const rackBar = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.40, 0.032, 0.084)), walnutMat);
      nixieRack.add(rackTrim, rackBar);

      const meshCageMat = this._regMat(new THREE.MeshBasicMaterial({
        color: 0x3b2618, wireframe: true, transparent: true, opacity: 0.42
      }));

      this._nixiePanels = [];
      for (let i = 0; i < 4; i++) {
        const nx = -0.135 + i * 0.09;
        const sock = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.030, 0.033, 0.024, 20)), darkBrassMat);
        sock.position.set(nx, 0.024, 0);
        const dome = new THREE.Mesh(this._createFilletedLathe([
          { r: 0.026, y: 0.00, fillet: 0 },
          { r: 0.026, y: 0.085, fillet: 0.022, segs: 6 },
          { r: 0.001, y: 0.108, fillet: 0 }
        ], 24), glassMat);
        dome.position.set(nx, 0.034, 0);

        const cage = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.020, 0.072, 10, 4, true)), meshCageMat);
        cage.position.set(nx, 0.078, 0);

        const pins = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.016, 10)), darkBrassMat);
        pins.position.set(nx, 0.042, 0);

        const nMat = this._regMat(new THREE.MeshBasicMaterial({
          map: this._nixieTextures['8'],
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        }));
        const digitPlane = new THREE.Mesh(this._regGeo(new THREE.PlaneGeometry(0.040, 0.064)), nMat);
        digitPlane.position.set(nx, 0.080, 0.002);
        nixieRack.add(sock, pins, cage, dome, digitPlane);
        this._nixiePanels.push(nMat);
      }
      this.rootGroup.add(nixieRack);
    }

  _buildTriodeTubes(THREE) {
      const { copperMat, chromeMat, glassMat } = this.mats;
      this._triodeMats = [];
      for (const sx of [-1, 1]) {
        const tx = 0.05 + sx * 0.24;
        const tSock = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.028, 18)), copperMat);
        tSock.position.set(tx, 1.02, 0.205);
        const tGlass = new THREE.Mesh(this._createFilletedLathe([
          { r: 0.020, y: 0.00, fillet: 0 },
          { r: 0.020, y: 0.082, fillet: 0.015, segs: 5 },
          { r: 0.005, y: 0.102, fillet: 0.002, segs: 3 },
          { r: 0.001, y: 0.114, fillet: 0 }
        ], 20), glassMat);
        tGlass.position.set(tx, 1.032, 0.205);

        const mica = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.003, 12)), chromeMat);
        mica.position.set(tx, 1.105, 0.205);
        const tMat = this._regMat(new THREE.MeshStandardMaterial({
          color: 0xffffff, emissive: sx < 0 ? 0x06b6d4 : 0xd97706, emissiveIntensity: 1.4, toneMapped: false
        }));
        const tCore = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.064, 12)), tMat);
        tCore.position.set(tx, 1.078, 0.205);
        this._triodeMats.push(tMat);
        this.rootGroup.add(tSock, mica, tGlass, tCore);
      }
    }
  _buildOscilloscopeCRT(THREE) {
      const { brassMat, darkBrassMat, ironMat, glassMat } = this.mats;
      const grp = new THREE.Group();
      grp.name = 'TwinPhosphorOscilloscopes';

      this._oscilloscopeMat = this._regMat(new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFreq: { value: 2.0 },
          uAmp: { value: 0.35 },
          uColor: { value: new THREE.Color(0x22ff66) }
        },
        vertexShader: `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uFreq;
          uniform float uAmp;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;

            float gx = smoothstep(0.025, 0.0, abs(fract(p.x * 4.0) - 0.5));
            float gy = smoothstep(0.025, 0.0, abs(fract(p.y * 4.0) - 0.5));
            float grid = max(gx, gy) * 0.14;

            float y1 = uAmp * sin(p.x * (4.0 + uFreq * 2.5) - uTime * (4.0 + uFreq * 3.0))
                     + 0.12 * cos(p.x * 11.0 + uTime * 9.0);
            float d1 = abs(p.y - y1);
            float trace = exp(-d1 * 28.0) * 1.55;

            float scan = 0.82 + 0.18 * sin(p.y * 65.0);
            float vig = smoothstep(1.15, 0.55, length(p));
            vec3 bg = vec3(0.012, 0.038, 0.020);
            vec3 col = (bg + uColor * (grid + trace)) * scan * vig;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        toneMapped: false
      }));

      const crt = new THREE.Group();
      crt.position.set(-0.26, 0.94, 0.11);
      crt.rotation.set(-0.08, 0.26, 0.04);

      const housing = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.068, 0.078, 0.13, 28)), ironMat);
      housing.rotation.x = Math.PI * 0.5;
      const bezel = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(0.068, 0.010, 14, 32)), brassMat);
      bezel.position.z = 0.065;
      const hood = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.072, 0.070, 0.026, 28, 1, true)), darkBrassMat);
      hood.rotation.x = Math.PI * 0.5;
      hood.position.z = 0.076;
      const screen = new THREE.Mesh(this._regGeo(new THREE.CircleGeometry(0.064, 32)), this._oscilloscopeMat);
      screen.position.z = 0.066;
      const lens = new THREE.Mesh(this._regGeo(new THREE.CircleGeometry(0.065, 32)), glassMat);
      lens.position.z = 0.071;
      crt.add(housing, hood, bezel, screen, lens);
      grp.add(crt);

      const miniCrt = new THREE.Group();
      miniCrt.position.set(-0.21, 0.79, 0.12);
      miniCrt.rotation.set(-0.04, 0.18, 0.0);
      const mBox = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.115, 0.062, 0.095)), ironMat);
      const mBezel = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.122, 0.068, 0.014)), brassMat);
      mBezel.position.z = 0.044;
      const mScreen = new THREE.Mesh(this._regGeo(new THREE.PlaneGeometry(0.098, 0.046)), this._oscilloscopeMat);
      mScreen.position.z = 0.052;
      miniCrt.add(mBox, mBezel, mScreen);
      grp.add(miniCrt);

      this.rootGroup.add(grp);
    }

  _buildPressureGauges(THREE) {
      const { brassMat, darkBrassMat, copperMat, glassMat, dialMap } = this.mats;
      this._gaugeNeedles = [];
      const dialMat = this._regMat(new THREE.MeshStandardMaterial({ map: dialMap, roughness: 0.35 }));
      const needleMat = this._regMat(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 }));

      // Lower gauge cleanly forward on left walnut bulkhead; Upper gauge clearly forward/left of bean hopper & boiler dome!
      const gaugeSpecs = [
        { pos: [-0.14, 0.63, 0.12], rot: [-0.08, -0.10, 0.02], r: 0.068, syphonEnd: [-0.14, 0.50, 0.06] },
        { pos: [ 0.22, 1.38, 0.16], rot: [ 0.06, -0.15, -0.08], r: 0.060, syphonEnd: [0.18, 1.24, 0.06] }
      ];
      for (const gs of gaugeSpecs) {
        const gg = new THREE.Group();
        gg.position.set(...gs.pos);
        gg.rotation.set(...gs.rot);

        const caseMesh = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(gs.r, gs.r * 1.06, 0.040, 28)), brassMat);
        caseMesh.rotation.x = Math.PI * 0.5;
        const bezel = new THREE.Mesh(this._regGeo(new THREE.TorusGeometry(gs.r * 0.96, 0.0085, 12, 32)), darkBrassMat);
        bezel.position.z = 0.022;
        const face = new THREE.Mesh(this._regGeo(new THREE.CircleGeometry(gs.r * 0.88, 28)), dialMat);
        face.position.z = 0.021;
        const glassCover = new THREE.Mesh(this._regGeo(new THREE.CircleGeometry(gs.r * 0.90, 28)), glassMat);
        glassCover.position.z = 0.027;

        const needlePivot = new THREE.Group();
        needlePivot.position.z = 0.023;
        const needleMesh = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.0045, gs.r * 0.68, 0.003)), needleMat);
        needleMesh.position.y = gs.r * 0.24;
        const cap = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 12)), brassMat);
        cap.rotation.x = Math.PI * 0.5;
        needlePivot.add(needleMesh, cap);

        gg.add(caseMesh, bezel, face, glassCover, needlePivot);
        this.rootGroup.add(gg);
        this._gaugeNeedles.push(needlePivot);

        const p0 = gs.pos, p1 = gs.syphonEnd;
        const mid = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5];
        this.rootGroup.add(this._createTube([
          [p0[0], p0[1] - gs.r * 0.8, p0[2] - 0.01],
          [mid[0] - 0.02, mid[1], mid[2] + 0.02],
          [mid[0] + 0.02, mid[1] - 0.02, mid[2] - 0.01],
          p1
        ], 0.0055, copperMat, 18, 8).mesh);
      }
    }

  _buildPipingAndManifolds(THREE) {
      const { brassMat, darkBrassMat, copperMat, glassMat } = this.mats;
      const pipes = new THREE.Group();
      pipes.name = 'PipingAndManifolds';

      const manifold = new THREE.Mesh(this._regGeo(new THREE.BoxGeometry(0.12, 0.052, 0.060)), brassMat);
      manifold.position.set(0.02, 0.87, 0.12);
      pipes.add(manifold);

      pipes.add(this._createTube([
        [0.02, 0.89, 0.12],
        [0.02, 0.83, 0.19],
        [0.02, 0.76, 0.22]
      ], 0.016, copperMat, 16, 10).mesh);
      pipes.add(this._createFlangedJoint([0.02, 0.76, 0.22], [0, 1, 0], 0.018, brassMat, darkBrassMat));

      // Curved Brass Coffee Chute routed cleanly from x = 0.44 Grinder Housing inboard to x = 0.14 Canopy!
      pipes.add(this._createTube([
        [0.44, 1.07, -0.04],
        [0.32, 0.96,  0.02],
        [0.14, 0.84,  0.10]
      ], 0.015, darkBrassMat, 20, 10).mesh);
      pipes.add(this._createFlangedJoint([0.15, 0.84, 0.10], [-1, -1, 1], 0.016, brassMat, darkBrassMat));

      const plasmaTubeGrp = new THREE.Group();
      plasmaTubeGrp.position.set(-0.14, 1.06, 0.04);
      plasmaTubeGrp.rotation.z = -0.35;
      const ptGlass = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 16)), glassMat);
      const ptCoreMat = this._regMat(new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0x06b6d4, emissiveIntensity: 1.4, toneMapped: false
      }));
      this._plasmaGlowMats.push(ptCoreMat);
      const ptCore = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 12)), ptCoreMat);
      const ptCapT = new THREE.Mesh(this._regGeo(new THREE.CylinderGeometry(0.020, 0.020, 0.018, 16)), brassMat);
      ptCapT.position.y = 0.085;
      const ptCapB = ptCapT.clone();
      ptCapB.position.y = -0.085;
      plasmaTubeGrp.add(ptGlass, ptCore, ptCapT, ptCapB);
      pipes.add(plasmaTubeGrp);

      pipes.add(this._createTube([
        [0.20, 1.00, -0.02],
        [0.22, 0.88,  0.08],
        [0.21, 0.76,  0.17]
      ], 0.012, copperMat, 16, 10).mesh);

      this.rootGroup.add(pipes);
    }
  _buildSteamSystem(THREE) {
    const count = 200;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const alpha = new Float32Array(count);
    this._steamData = [];

    for (let i = 0; i < count; i++) {
      const src = i < 110 ? 'chimney' : (i < 150 ? 'wand' : (i < 180 ? 'valve' : 'cup'));
      const p = { src, t: Math.random(), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1 };
      this._respawnSteam(p, true);
      this._steamData.push(p);
    }

    const geo = this._regGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));

    this._steamMat = this._regMat(new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: 1.0 },
        uScale: { value: 1.0 },
        uTint: { value: new THREE.Color(0xeef6ff) }
      },
      vertexShader: `
        uniform float uPixelRatio;
        uniform float uScale;
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.35, -mv.z);
          gl_PointSize = clamp(aSize * uScale * uPixelRatio * (260.0 / dist), 1.0, 96.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uTint;
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - vec2(0.5);
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float puff = exp(-r * r * 3.2) * smoothstep(1.0, 0.35, r);
          gl_FragColor = vec4(uTint, puff * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false
    }));

    this._steamPts = new THREE.Points(geo, this._steamMat);
    this._steamPts.frustumCulled = false;
    this._steamPts.renderOrder = 12;
    this.rootGroup.add(this._steamPts);
  }

  _respawnSteam(p, initial = false) {
    p.t = initial ? Math.random() : 0.0;
    if (p.src === 'chimney') {
      p.x = -0.02 + (Math.random() - 0.5) * 0.05;
      p.y = 2.08;
      p.z = -0.14 + (Math.random() - 0.5) * 0.05;
      p.vx = (Math.random() - 0.45) * 0.14;
      p.vy = 0.46 + Math.random() * 0.32;
      p.vz = (Math.random() - 0.5) * 0.12;
      p.size = 0.16 + Math.random() * 0.22;
    } else if (p.src === 'wand') {
      p.x = 0.36 + (Math.random() - 0.5) * 0.03;
      p.y = 0.40;
      p.z = 0.31 + (Math.random() - 0.5) * 0.03;
      p.vx = (Math.random() - 0.35) * 0.18;
      p.vy = -0.35 - Math.random() * 0.25;
      p.vz = 0.28 + Math.random() * 0.22;
      p.size = 0.11 + Math.random() * 0.15;
    } else if (p.src === 'valve') {
      p.x = -0.10 + (Math.random() - 0.5) * 0.03;
      p.y = 1.24;
      p.z = -0.09 + (Math.random() - 0.5) * 0.03;
      p.vx = (Math.random() - 0.5) * 0.12;
      p.vy = 0.36 + Math.random() * 0.22;
      p.vz = (Math.random() - 0.5) * 0.10;
      p.size = 0.10 + Math.random() * 0.12;
    } else {
      p.x = 0.05 + (Math.random() - 0.5) * 0.06;
      p.y = 0.38;
      p.z = 0.27 + (Math.random() - 0.5) * 0.06;
      p.vx = (Math.random() - 0.5) * 0.05;
      p.vy = 0.22 + Math.random() * 0.14;
      p.vz = (Math.random() - 0.5) * 0.05;
      p.size = 0.07 + Math.random() * 0.08;
    }
    if (initial) {
      p.x += p.vx * p.t * 0.6;
      p.y += p.vy * p.t * 0.6;
      p.z += p.vz * p.t * 0.6;
    }
  }

  _buildPlasmaArcs(THREE) {
    const arcGeo = this._regGeo(new THREE.BufferGeometry());
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 4 * 3), 3));
    this._arcMat = this._regMat(new THREE.LineBasicMaterial({
      color: new THREE.Color(0.5, 2.2, 2.9),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    }));
    this._arcLine = new THREE.LineSegments(arcGeo, this._arcMat);
    this._arcLine.frustumCulled = false;
    this.rootGroup.add(this._arcLine);
  }

  _buildLights(THREE) {
    this._boilerLight = new THREE.PointLight(0xff9b38, 1.65, 3.8, 1.5);
    this._boilerLight.position.set(0.05, 0.52, 0.24);
    this._neonLight = new THREE.PointLight(0x06b6d4, 1.05, 3.4, 1.6);
    this._neonLight.position.set(-0.25, 0.85, 0.36);
    this.rootGroup.add(this._boilerLight, this._neonLight);
  }

  // ---------------------------------------------------------------------------
  // Pointer Interaction & Controls API
  // ---------------------------------------------------------------------------
  _installPointerTrigger() {
    const dom = this.options.domElement || this.app?.renderer?.domElement;
    const cam = this.options.camera || this.app?.camera;
    if (!dom || !cam) return;
    const THREE = this.THREE;
    const rc = new THREE.Raycaster();
    let down = null;

    const getNDC = (e) => {
      const r = dom.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };

    const onMove = (e) => {
      if (!this.rootGroup || !this.rootGroup.visible || this._buttons.length === 0) return;
      rc.setFromCamera(getNDC(e), cam);
      const hits = rc.intersectObjects(this._buttons, false);
      const hit = hits.length > 0 ? hits[0].object : null;
      if (hit !== this._hoveredBtn) {
        this._hoveredBtn = hit;
        dom.style.cursor = hit ? 'pointer' : '';
      }
    };

    const onDown = (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e) => {
      if (e.button !== 0 || !down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (dx * dx + dy * dy > 49 || !this.rootGroup || !this.rootGroup.visible) return;
      rc.setFromCamera(getNDC(e), cam);
      const hits = rc.intersectObjects(this._buttons, false);
      if (hits.length > 0) {
        const btn = hits[0].object;
        const act = btn.userData?.machineAction;
        if (btn.userData?.restY !== undefined) {
          btn.position.y = btn.userData.restY - 0.005;
          setTimeout(() => { if (btn.userData?.restY !== undefined) btn.position.y = btn.userData.restY; }, 160);
        }
        this._playClick();
        if (act === 'steam') this.triggerSteamBlast();
        else if (act) this.setMode(act);
      }
    };

    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointerup', onUp);
    this._cleanupClick = () => {
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointerup', onUp);
      if (this._hoveredBtn) dom.style.cursor = '';
    };
  }

  setMode(modeId) {
    this.mode = modeId || 'espresso';
    if (modeId === 'espresso') this._brewFill = 0.15;
    if (modeId === 'overdrive') this.triggerSteamBlast(1.5);
    this._notifyState();
    return this.mode;
  }

  triggerSteamBlast(duration = 2.0) {
    this._steamBlastTimer = Math.max(this._steamBlastTimer, duration);
    if (this.params.soundEnabled) this._playSteamWhistle();
  }

  setSoundEnabled(on) {
    this.params.soundEnabled = Boolean(on);
    if (this.params.soundEnabled) this._ensureAudio();
    this._notifyState();
    return this.params.soundEnabled;
  }

  setParams(partial = {}) {
      Object.assign(this.params, partial);
      if (partial.soundEnabled) this._ensureAudio();
      if (partial.showPlinth !== undefined && this._plinthGroup) {
        this._plinthGroup.visible = Boolean(this.params.showPlinth);
      }
      if (partial.showEspressoCup !== undefined && this._cupGroup) {
        this._cupGroup.visible = Boolean(this.params.showEspressoCup);
      }
      this._notifyState();
      return { ...this.params, mode: this.mode };
    }

  update(dtSec = 0.016) {
      if (!this.rootGroup) return;
      const dt = Math.min(0.08, Math.max(0.001, dtSec));
      this._time += dt;
      const T = this._time;

      if (this.params.autoShowcase) {
        this._autoTimer -= dt;
        if (this._autoTimer <= 0) {
          this._autoTimer = 10.0;
          const idx = EspressoMachine.MODES.findIndex((m) => m.id === this.mode);
          const next = EspressoMachine.MODES[(idx + 1) % EspressoMachine.MODES.length];
          this.setMode(next.id);
        }
      }

      const cfg = EspressoMachine.MODES.find((m) => m.id === this.mode) || EspressoMachine.MODES[0];
      this._steamBlastTimer = Math.max(0, this._steamBlastTimer - dt);
      const blast = this._steamBlastTimer > 0 ? 1.0 : 0.0;

      const k = 1 - Math.exp(-dt * 4.0);
      this._curGearSpd += (cfg.gearSpd * this.params.gearSpeedMult - this._curGearSpd) * k;
      this._curGovFlare += (cfg.govFlare - this._curGovFlare) * k;
      this._curShakeSpd += (cfg.shakeSpd - this._curShakeSpd) * k;
      this._curBrewFlow += (cfg.brewFlow - this._curBrewFlow) * k;

      this._gearAngle += dt * this._curGearSpd;
      for (const g of this._gears) {
        g.mesh.rotation.z = this._gearAngle * g.ratio + g.phase;
      }

      // Exact articulated front-crank & vertical crosshead piston kinematics
      if (this._crankArm && this._pistonPlunger && this._pistonRod) {
        const ang = this._gearAngle;
        this._crankArm.rotation.z = ang;
        const x0 = 0.01, y0 = 0.21, crankR = 0.042;
        const px = x0 + Math.cos(ang) * crankR;
        const py = y0 + Math.sin(ang) * crankR;
        const cx = -0.18, rodLen = 0.255;
        const dx = cx - px;
        const cyPin = py + Math.sqrt(Math.max(0.001, rodLen * rodLen - dx * dx));
        this._pistonPlunger.position.set(cx, cyPin, 0.078);
        this._pistonRod.position.set((px + cx) * 0.5, (py + cyPin) * 0.5, 0.086);
        this._pistonRod.rotation.z = Math.atan2(cyPin - py, cx - px);
      }

      if (this._augerMesh) {
        this._augerMesh.rotation.y += dt * this._curGearSpd * 1.8;
      }
      if (this._govGroup) {
        this._govGroup.rotation.y += dt * (2.5 + this._curGearSpd * 3.8);
        const flareAng = 0.22 + this._curGovFlare * 0.62 + blast * 0.2;
        for (const arm of this._govArms) arm.rotation.z = arm.userData.side * flareAng;
        const sleeveLift = (this._curGovFlare + blast * 0.3) * 0.07;
        if (this._govSleeve) this._govSleeve.position.y = 0.06 + sleeveLift;
        if (this._govLinkage) this._govLinkage.position.y = 1.15 + sleeveLift * 0.6;
      }
      for (const vw of this._valveWheels) {
        vw.rotation.y = Math.sin(T * 1.4) * 0.15 + blast * Math.sin(T * 12.0) * 0.25;
      }

      if (this._brewLever) {
        const targetPull = this._curBrewFlow > 0.2 ? 0.45 : 0.0;
        this._brewLever.rotation.x += (targetPull - this._brewLever.rotation.x) * Math.min(1, dt * 4.5);
      }
      if (this._safetyLever) {
        const lift = (this.mode === 'overdrive' ? 0.18 : 0.0) + blast * 0.28 * (0.6 + 0.4 * Math.sin(T * 26.0));
        this._safetyLever.rotation.z = lift;
      }
      this._toggleArms.forEach((arm, idx) => {
        const flip = idx === 0 ? (this._curBrewFlow > 0.3 ? 0.35 : -0.35) : (this._curShakeSpd > 0.4 ? 0.35 : -0.35);
        arm.rotation.x += (Math.PI * 0.42 + flip * 0.5 - arm.rotation.x) * Math.min(1, dt * 8.0);
      });

      if (this._espressoStream) {
        this._espressoStream.visible = this._curBrewFlow > 0.12;
        if (this._espressoStream.visible) {
          const s = 0.85 + 0.18 * Math.sin(T * 24.0);
          this._espressoStream.scale.set(s, 1, s);
          this._brewFill = Math.min(1.0, this._brewFill + dt * 0.08);
        }
      }
      if (this._espressoCupFluid && this.params.showEspressoCup) {
        const fill = 0.28 + this._brewFill * 0.72;
        this._espressoCupFluid.scale.set(1, fill, 1);
        this._espressoCupFluid.position.y = 0.025 + 0.038 * fill;
        if (this._cremaRing && this._curBrewFlow > 0.2) this._cremaRing.rotation.y += dt * 1.2;
      }

      if (this._shakeImpeller) {
        this._shakeImpeller.rotation.y += dt * (2.0 + this._curShakeSpd * 18.0);
      }
      if (this._shakeLiquidMat) {
        this._shakeLiquidMat.uniforms.uTime.value = T;
        this._shakeLiquidMat.uniforms.uSpeed.value = this._curShakeSpd + blast * 0.4;
        const flv = Math.round(this.params.shakeFlavor) % 3;
        if (flv === 0) {
          this._shakeLiquidMat.uniforms.uColA.value.setHex(0xc06c84);
          this._shakeLiquidMat.uniforms.uColB.value.setHex(0x6b3e26);
        } else if (flv === 1) {
          this._shakeLiquidMat.uniforms.uColA.value.setHex(0x2dd4bf);
          this._shakeLiquidMat.uniforms.uColB.value.setHex(0x3f2314);
        } else {
          this._shakeLiquidMat.uniforms.uColA.value.setHex(0xd97706);
          this._shakeLiquidMat.uniforms.uColB.value.setHex(0x5b341c);
        }
      }

      for (const b of this._sightBubbles) {
        const ud = b.userData;
        ud.t += dt * ud.spd * (0.5 + this._curGearSpd * 0.5);
        if (ud.t > 1.0) ud.t -= 1.0;
        b.position.set(Math.cos(ud.ang + T * 2.0) * ud.r, -0.09 + ud.t * 0.16, Math.sin(ud.ang + T * 2.0) * ud.r);
      }

      this._gaugeNeedles.forEach((np, idx) => {
        const baseP = cfg.govFlare * 1.9 + blast * 0.75;
        const jitter = Math.sin(T * (14.0 + idx * 5.0)) * 0.12 + Math.cos(T * 27.0) * 0.05;
        np.rotation.z = 1.15 - (baseP + jitter);
      });
      if (this._oscilloscopeMat) {
        this._oscilloscopeMat.uniforms.uTime.value = T;
        this._oscilloscopeMat.uniforms.uFreq.value = 1.2 + this._curGearSpd * 1.1;
        this._oscilloscopeMat.uniforms.uAmp.value = 0.25 + cfg.govFlare * 0.35 + blast * 0.20;
      }
      if (this._hopperPlasmaMat) {
        this._hopperPlasmaMat.uniforms.uTime.value = T;
        this._hopperPlasmaMat.uniforms.uColor.value.setHSL(this.params.neonHue, 0.9, 0.56);
      }
      if (this._furnaceMat) {
        this._furnaceMat.uniforms.uTime.value = T;
        this._furnaceMat.uniforms.uIntensity.value = 0.85 + cfg.govFlare * 0.55 + blast * 0.35;
      }

      this._nixieTimer -= dt;
      if (this._nixieTimer <= 0) {
        this._nixieTimer = cfg.nixieMode === 'chaos' ? 0.12 : 0.85;
        if (cfg.nixieMode === 'temp') {
          const deg = 92 + Math.floor(Math.sin(T * 0.7) * 2 + 2);
          this._nixieDisplay = `0${deg}C`;
        } else if (cfg.nixieMode === 'rpm') {
          this._nixieDisplay = String(1400 + Math.floor(Math.random() * 190)).slice(0, 4);
        } else if (cfg.nixieMode === 'chaos') {
          const pool = ['⚡', '9', '8', '7', 'X', 'M', '4', '2'];
          this._nixieDisplay = Array.from({ length: 4 }, () => pool[Math.floor(Math.random() * pool.length)]).join('');
        } else {
          const sec = Math.floor(T) % 60;
          this._nixieDisplay = `12${sec < 10 ? '0' : ''}${sec}`;
        }
        for (let i = 0; i < 4; i++) {
          const ch = this._nixieDisplay[i] || '0';
          const mat = this._nixiePanels[i];
          if (mat && this._nixieTextures[ch]) {
            mat.map = this._nixieTextures[ch];
            mat.needsUpdate = true;
          }
        }
      }

      for (const [mId, mat] of Object.entries(this._modeLedMats)) {
        const active = (mId === this.mode) || (mId === 'steam' && blast > 0.1);
        mat.emissiveIntensity = active ? (1.45 + 0.30 * Math.sin(T * 8.0)) : 0.20;
      }

      this._tmpCol.setHSL(this.params.neonHue, 0.85, 0.50);
      this._tmpCol2.setHSL((this.params.neonHue + 0.42) % 1.0, 0.85, 0.52);
      this._plasmaGlowMats.forEach((m, idx) => {
        m.emissive.copy(idx % 2 === 0 ? this._tmpCol : this._tmpCol2);
        m.emissiveIntensity = (1.0 + 0.35 * Math.sin(T * 4.5 + idx * 1.4)) * (0.8 + cfg.govFlare * 0.45);
      });
      this._triodeMats.forEach((m, idx) => {
        m.emissive.copy(idx === 0 ? this._tmpCol : this._tmpCol2);
        m.emissiveIntensity = 1.1 + 0.4 * Math.sin(T * 6.5 + idx * 2.1);
      });
      if (this._stainedGlassMat) {
        this._stainedGlassMat.emissiveIntensity = 0.45 + 0.25 * cfg.govFlare + 0.1 * Math.sin(T * 3.0);
      }

      if (this._boilerLight) this._boilerLight.intensity = 1.50 + 0.24 * Math.sin(T * 11.0);
      if (this._neonLight) {
        this._neonLight.color.copy(this._tmpCol);
        this._neonLight.intensity = 0.85 + cfg.govFlare * 0.55;
      }

      if (this._steamPts && this._steamMat) {
        const posAttr = this._steamPts.geometry.getAttribute('position');
        const sizAttr = this._steamPts.geometry.getAttribute('aSize');
        const alpAttr = this._steamPts.geometry.getAttribute('aAlpha');
        const sRate = (cfg.steamRate + blast * 1.45) * this.params.steamIntensity;

        for (let i = 0; i < this._steamData.length; i++) {
          const p = this._steamData[i];
          const spd = p.src === 'wand' ? (1.35 + blast * 1.2) : (p.src === 'valve' ? (1.1 + blast * 1.0) : (0.55 + sRate * 0.4));
          p.t += dt * spd;
          if (p.t >= 1.0) this._respawnSteam(p, false);

          p.x += (p.vx + Math.sin(T * 2.5 + i) * 0.04) * dt;
          p.y += p.vy * dt;
          p.z += (p.vz + Math.cos(T * 2.1 + i) * 0.04) * dt;

          let opacityMult = 0.26 * Math.min(1.8, sRate);
          if (p.src === 'wand') opacityMult = blast > 0.1 || this.mode === 'overdrive' ? 0.34 : 0.04;
          if (p.src === 'valve') opacityMult = blast > 0.1 || this.mode === 'overdrive' ? 0.28 : 0.02;
          if (p.src === 'cup') opacityMult = this._curBrewFlow > 0.2 ? 0.16 : 0.03;

          posAttr.setXYZ(i, p.x, p.y, p.z);
          sizAttr.setX(i, p.size * (0.7 + p.t * 1.8));
          alpAttr.setX(i, Math.sin(p.t * Math.PI) * opacityMult);
        }
        posAttr.needsUpdate = true;
        sizAttr.needsUpdate = true;
        alpAttr.needsUpdate = true;

        const renderer = this.options.renderer || this.app?.renderer;
        this._steamMat.uniforms.uPixelRatio.value = renderer?.getPixelRatio?.() || 1.0;
        this.rootGroup.getWorldScale(this._tmpScale);
        this._steamMat.uniforms.uScale.value = this._tmpScale.x;
      }

      if (this._arcLine && this._arcMat) {
        const arcPower = (this.mode === 'overdrive' ? 0.85 : 0.0) + blast * 0.65;
        if (arcPower > 0.05) {
          const attr = this._arcLine.geometry.getAttribute('position');
          for (let i = 0; i < 8; i++) {
            const idx = i * 4;
            const ax = -0.35 + Math.random() * 0.85;
            const ay = 1.05 + Math.random() * 0.45;
            const az = -0.10 + Math.random() * 0.30;
            const bx = ax + (Math.random() - 0.5) * 0.26;
            const by = ay + (Math.random() - 0.5) * 0.24;
            const bz = az + (Math.random() - 0.5) * 0.20;
            const mx = (ax + bx) * 0.5 + (Math.random() - 0.5) * 0.09;
            const my = (ay + by) * 0.5 + (Math.random() - 0.5) * 0.07;
            const mz = (az + bz) * 0.5 + (Math.random() - 0.5) * 0.07;
            attr.setXYZ(idx, ax, ay, az);
            attr.setXYZ(idx + 1, mx, my, mz);
            attr.setXYZ(idx + 2, mx, my, mz);
            attr.setXYZ(idx + 3, bx, by, bz);
          }
          attr.needsUpdate = true;
          this._arcMat.color.copy(this._tmpCol).multiplyScalar(2.2);
          this._arcMat.opacity = Math.min(1.0, arcPower);
          this._arcLine.visible = true;
        } else {
          this._arcLine.visible = false;
        }
      }

      this._updateAudio(dt, cfg, blast);
    }
  // ---------------------------------------------------------------------------
  // Web Audio Synthesizer
  // ---------------------------------------------------------------------------
  _ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this._audio) {
      try {
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);

        const len = Math.floor(ctx.sampleRate * 2);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

        const steamSrc = ctx.createBufferSource();
        steamSrc.buffer = buf; steamSrc.loop = true;
        const steamBP = ctx.createBiquadFilter();
        steamBP.type = 'bandpass'; steamBP.frequency.value = 2600; steamBP.Q.value = 0.8;
        const steamGain = ctx.createGain();
        steamGain.gain.value = 0;
        steamSrc.connect(steamBP); steamBP.connect(steamGain); steamGain.connect(master);
        steamSrc.start();

        const pumpOsc = ctx.createOscillator();
        pumpOsc.type = 'triangle'; pumpOsc.frequency.value = 54;
        const pumpGain = ctx.createGain();
        pumpGain.gain.value = 0;
        pumpOsc.connect(pumpGain); pumpGain.connect(master);
        pumpOsc.start();

        const whirrOsc = ctx.createOscillator();
        whirrOsc.type = 'sawtooth'; whirrOsc.frequency.value = 145;
        const whirrLP = ctx.createBiquadFilter();
        whirrLP.type = 'lowpass'; whirrLP.frequency.value = 480;
        const whirrGain = ctx.createGain();
        whirrGain.gain.value = 0;
        whirrOsc.connect(whirrLP); whirrLP.connect(whirrGain); whirrGain.connect(master);
        whirrOsc.start();

        this._audio = { ctx, master, steamGain, steamBP, pumpGain, pumpOsc, whirrGain, whirrOsc };
      } catch (e) {
        this._audio = null;
        return null;
      }
    }
    if (this._audio.ctx.state === 'suspended') this._audio.ctx.resume().catch(() => {});
    return this._audio;
  }

  _updateAudio(dt, cfg, blast) {
    if (!this.params.soundEnabled) {
      if (this._audio) this._audio.master.gain.setTargetAtTime(0, this._audio.ctx.currentTime, 0.08);
      return;
    }
    const a = this._ensureAudio();
    if (!a) return;
    const t = a.ctx.currentTime;
    const vol = Math.max(0, Math.min(1, this.params.soundVolume));
    a.master.gain.setTargetAtTime(vol, t, 0.08);

    const steamLvl = (0.04 + cfg.steamRate * 0.06 + blast * 0.22) * this.params.steamIntensity;
    a.steamGain.gain.setTargetAtTime(steamLvl, t, 0.08);
    a.steamBP.frequency.setTargetAtTime(2200 + blast * 1400, t, 0.1);

    const pumpPulse = this._curBrewFlow > 0.2 ? (0.06 + 0.04 * Math.sin(this._time * 28.0)) : 0.015;
    a.pumpGain.gain.setTargetAtTime(pumpPulse, t, 0.06);
    a.whirrGain.gain.setTargetAtTime(this._curShakeSpd * 0.045, t, 0.1);
    a.whirrOsc.frequency.setTargetAtTime(110 + this._curShakeSpd * 165, t, 0.1);
  }

  _playClick() {
    if (!this.params.soundEnabled) return;
    const a = this._ensureAudio();
    if (!a) return;
    try {
      const t = a.ctx.currentTime;
      const osc = a.ctx.createOscillator();
      const g = a.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(65, t + 0.035);
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(g); g.connect(a.master);
      osc.start(t); osc.stop(t + 0.045);
    } catch (e) {}
  }

  _playSteamWhistle() {
    const a = this._ensureAudio();
    if (!a) return;
    try {
      const t = a.ctx.currentTime;
      for (const freq of [587.3, 880.0]) {
        const osc = a.ctx.createOscillator();
        const g = a.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.94, t);
        osc.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.045, t + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(g); g.connect(a.master);
        osc.start(t); osc.stop(t + 0.58);
      }
    } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // Studio Controls UI & Prop Adapter
  // ---------------------------------------------------------------------------
  _el(tag, attrs = {}, children = []) {
    if (typeof makeElement === 'function') return makeElement(tag, attrs, children);
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (typeof v === 'boolean') { if (v) el.setAttribute(k, ''); }
      else el.setAttribute(k, String(v));
    });
    const list = Array.isArray(children) ? children : [children];
    list.forEach((c) => {
      if (typeof c === 'string') el.appendChild(document.createTextNode(c));
      else if (c instanceof Node) el.appendChild(c);
    });
    return el;
  }

  createControlsElement() {
      const mkBtn = (txt, bg, border, fn) => this._el('button', {
        style: {
          flex: '1', padding: '6px', background: bg, color: '#f8fafc',
          border: `1px solid ${border}`, borderRadius: '5px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer'
        },
        onclick: fn
      }, txt);

      const modeSelect = this._el('select', {
        style: { width: '100%', padding: '5px', background: '#0e141f', color: '#fde68a', border: '1px solid #334155', borderRadius: '4px', fontSize: '11px', marginBottom: '6px' },
        onchange: (e) => this.setMode(e.target.value)
      }, EspressoMachine.MODES.map((m) => this._el('option', { value: m.id }, m.label)));
      modeSelect.value = this.mode;

      const flavorSel = this._el('select', {
        style: { width: '100%', padding: '5px', background: '#0e141f', color: '#f9a8d4', border: '1px solid #334155', borderRadius: '4px', fontSize: '11px', marginBottom: '6px' },
        onchange: (e) => this.setParams({ shakeFlavor: parseInt(e.target.value, 10) })
      }, [
        this._el('option', { value: '0' }, 'Milkshake: Berry-Mocha Swirl'),
        this._el('option', { value: '1' }, 'Milkshake: Mint-Chocolate Chip'),
        this._el('option', { value: '2' }, 'Milkshake: Salted-Caramel Cream')
      ]);
      flavorSel.value = String(this.params.shakeFlavor);

      const sliders = {};
      const mkSlider = (label, key, min, max, step, fmt) => {
        const valEl = this._el('span', { style: { float: 'right', color: '#7dd3fc', fontWeight: 'bold' } }, fmt(this.params[key]));
        const inp = this._el('input', {
          type: 'range', min: String(min), max: String(max), step: String(step), value: String(this.params[key]),
          style: { width: '100%', accentColor: '#22d3ee', marginBottom: '4px' },
          oninput: (e) => {
            const v = parseFloat(e.target.value);
            this.setParams({ [key]: v });
            valEl.textContent = fmt(v);
          }
        });
        sliders[key] = { inp, valEl, fmt };
        return this._el('div', { style: { fontSize: '10.5px', color: '#cbd5e1' } }, [label, valEl, inp]);
      };

      const mkChk = (label, key, color) => {
        const id = 'esp_' + key + '_' + Math.random().toString(36).slice(2, 7);
        const chk = this._el('input', {
          type: 'checkbox', id, checked: Boolean(this.params[key]),
          onchange: () => this.setParams({ [key]: chk.checked })
        });
        return {
          chk,
          row: this._el('div', { style: { display: 'flex', alignItems: 'center', marginBottom: '4px', fontSize: '11px', color } }, [
            chk, this._el('label', { htmlFor: id, style: { marginLeft: '5px', cursor: 'pointer' } }, label)
          ])
        };
      };

      const plinthChkObj = mkChk('Show Walnut Base Plinth', 'showPlinth', '#fde68a');
      const cupChkObj = mkChk('Show Espresso Cup & Saucer', 'showEspressoCup', '#fde68a');
      const autoChkObj = mkChk('Auto-Cycle Contraption Modes', 'autoShowcase', '#fde68a');
      const sndChkObj = mkChk('Synthesized Machine Audio', 'soundEnabled', '#7dd3fc');

      const panel = this._el('div', { style: { fontFamily: 'system-ui, sans-serif', fontSize: '11px', color: '#e2e8f0' } }, [
        modeSelect,
        flavorSel,
        mkSlider('Plasma Accent Hue', 'neonHue', 0, 1, 0.01, (v) => `${Math.round(v * 360)}°`),
        mkSlider('Steam Plume Intensity', 'steamIntensity', 0.2, 2.0, 0.05, (v) => `${v.toFixed(2)}×`),
        mkSlider('Gear & Governor RPM', 'gearSpeedMult', 0.2, 2.2, 0.05, (v) => `${v.toFixed(2)}×`),
        this._el('div', { style: { display: 'flex', gap: '5px', margin: '6px 0' } }, [
          mkBtn('💨 Steam Blast', '#0c4a6e', '#38bdf8', () => this.triggerSteamBlast(2.2)),
          mkBtn('⚡ Overdrive', '#581c87', '#c084fc', () => this.setMode('overdrive'))
        ]),
        plinthChkObj.row,
        cupChkObj.row,
        autoChkObj.row,
        sndChkObj.row,
        mkSlider('Audio Volume', 'soundVolume', 0, 1, 0.02, (v) => `${Math.round(v * 100)}%`)
      ]);

      this._uiBindings.push({
        panel, modeSelect, flavorSel,
        plinthChk: plinthChkObj.chk, cupChk: cupChkObj.chk,
        autoChk: autoChkObj.chk, sndChk: sndChkObj.chk,
        sliders
      });
      return panel;
    }

  _syncUI() {
      this._uiBindings = this._uiBindings.filter((b) => document.contains(b.panel) || b.panel.isConnected);
      for (const b of this._uiBindings) {
        if (b.modeSelect) b.modeSelect.value = this.mode;
        if (b.flavorSel) b.flavorSel.value = String(this.params.shakeFlavor);
        if (b.plinthChk) b.plinthChk.checked = Boolean(this.params.showPlinth);
        if (b.cupChk) b.cupChk.checked = Boolean(this.params.showEspressoCup);
        if (b.sndChk) b.sndChk.checked = Boolean(this.params.soundEnabled);
        if (b.autoChk) b.autoChk.checked = Boolean(this.params.autoShowcase);
        Object.entries(b.sliders || {}).forEach(([k, s]) => {
          if (this.params[k] !== undefined) {
            s.inp.value = String(this.params[k]);
            s.valEl.textContent = s.fmt(this.params[k]);
          }
        });
      }
    }
  openControlsDialog(env = null, opts = {}) {
    if (this.dialog && this.dialog.element && document.body.contains(this.dialog.element)) {
      this.dialog.bringToFront();
      this._syncUI();
      return this.dialog;
    }
    if (typeof UITools === 'undefined' || typeof UITools.makeDialog !== 'function') return null;
    this.dialog = UITools.makeDialog({
      env: env || this.options.env || null,
      title: opts.title || '☕⚡ Atelier No. 9 Espresso Contraption',
      contentElement: this.createControlsElement(),
      size: opts.size || [305, 'auto'],
      position: opts.position || [Math.max(20, window.innerWidth - 332), 36],
      onClose: () => { this.dialog = null; }
    });
    return this.dialog;
  }

  getPropAdapter(env = null) {
    return {
      id: 'cyber_steampunk_espresso',
      name: '☕⚡ Atelier No. 9 Espresso Machine',
      kind: 'subapp',
      role: 'exhibit',
      getObject3D: () => this.rootGroup,
      onTransformChanged: () => this.rootGroup?.updateMatrixWorld(true),
      onActivate: () => this.openControlsDialog(env || this.options.env),
      onSignal: (a, v) => {
        if (a === 'steam') { this.triggerSteamBlast(); return true; }
        if (a === 'mode') { this.setMode(v); return true; }
        return false;
      },
      getCameraFocusPose: () => {
        if (!this.rootGroup) return null;
        const p = new this.THREE.Vector3();
        this.rootGroup.getWorldPosition(p);
        return { camPos: [p.x + 1.2, p.y + 1.15, p.z + 2.1], lookPos: [p.x, p.y + 0.78, p.z] };
      }
    };
  }

  dispose() {
    if (this._cleanupClick) {
      this._cleanupClick();
      this._cleanupClick = null;
    }
    if (this._audio?.ctx && this._audio.ctx.state !== 'closed') {
      try { this._audio.ctx.close(); } catch (e) {}
    }
    this._audio = null;
    if (this.dialog && typeof this.dialog.close === 'function') {
      try { this.dialog.close(); } catch (e) {}
    }
    this.dialog = null;
    this._uiBindings = [];
    this._buttons = [];
    if (this.rootGroup && this.rootGroup.parent) {
      this.rootGroup.parent.remove(this.rootGroup);
    }
    for (const d of this._disposables) { try { d.dispose(); } catch (e) {} }
    for (const t of this._textures) { try { t.dispose(); } catch (e) {} }
    this._disposables = [];
    this._textures = [];
    this.rootGroup = null;
  }
}

globalThis.EspressoMachine = EspressoMachine;
if (typeof window !== 'undefined') window.EspressoMachine = EspressoMachine;
if (typeof module !== 'undefined' && module.exports) module.exports = EspressoMachine;