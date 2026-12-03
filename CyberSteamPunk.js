class CyberSteamPunk {
  getThemeColors() {
    const THREE = this.app.THREE;
    return [
      new THREE.Color(0xff0000), // Red
      new THREE.Color(0x00ff00), // Green
      new THREE.Color(0x0044ff), // Blue
      new THREE.Color(0xffff00), // Yellow
      // new THREE.Color(0x00ffff), // Cyan
      // new THREE.Color(0xff00ff), // Magenta
      // new THREE.Color(0xff8800), // Orange
      new THREE.Color(0x8800ff), // Purple
      // new THREE.Color(0xff1493), // Pink
      //  new THREE.Color(0xccff00), // Lime
      //new THREE.Color(0x008080), // Teal
      //new THREE.Color(0x8b4513), // Brown
      //new THREE.Color(0x808080), // Gray
      //new THREE.Color(0x000080), // Navy
    ];
  }

  constructor() {
      this.app = null;
      this.env = null;
      this.rootElement = null;
      this.machine = null;
      this.stageGroup = null;
      this.hudElement = null;
      this.hudModeBtns = {};
      this.hudSoundBtn = null;
      this.hudBloomBtn = null;
      this.hudSpinBtn = null;
      this.bloomEnabled = false;
      this.turntableEnabled = false;
      this.destroyed = false;
      this.cleanupFns = [];
      this.lastAnimTime = 0;
      this._studioEnvRT = null;
      this._studioEnvMap = null;
    }

  _buildPrimitives() {
      const THREE = this.app.THREE;
      const scene = this.app.scene;

      // Procedural studio softbox reflections so polished brass, copper, chrome & glass gleam
      if (this.app.renderer && !this._studioEnvMap) {
        const pmrem = new THREE.PMREMGenerator(this.app.renderer);
        pmrem.compileEquirectangularShader();
        const cv = document.createElement('canvas');
        cv.width = 512; cv.height = 256;
        const ctx = cv.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0.0, '#1e293b');
        g.addColorStop(0.5, '#0f172a');
        g.addColorStop(1.0, '#1c1410');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 256);

        const box = (x, y, w, h, c0) => {
          const rg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, 4, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.65);
          rg.addColorStop(0, c0);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(x, y, w, h);
        };
        box(40, 18, 175, 76, 'rgba(255, 246, 224, 0.96)');
        box(280, 24, 180, 68, 'rgba(130, 220, 255, 0.85)');
        box(160, 155, 220, 65, 'rgba(255, 196, 130, 0.55)');

        const tex = new THREE.CanvasTexture(cv);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
        this._studioEnvRT = pmrem.fromEquirectangular(tex);
        this._studioEnvMap = this._studioEnvRT.texture;
        tex.dispose();
        pmrem.dispose();
        scene.environment = this._studioEnvMap;
      }

      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x261810, 0.55);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfff3d6, 1.38);
      key.position.set(3.2, 5.2, 4.0);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0x38bdf8, 0.65);
      fill.position.set(-4.0, 2.5, 2.5);
      scene.add(fill);
      const rim = new THREE.DirectionalLight(0xf472b6, 0.40);
      rim.position.set(0.5, 3.0, -4.2);
      scene.add(rim);

      // Honed Dark Marble / Slate Counter Pedestal with Stepped Brass Trim
      const stage = new THREE.Group();
      const slab = new THREE.Mesh(
        new THREE.CylinderGeometry(1.12, 1.18, 0.06, 64),
        new THREE.MeshPhysicalMaterial({ color: 0x0f141c, metalness: 0.28, roughness: 0.34, clearcoat: 0.45 })
      );
      slab.position.y = -0.03;
      const lowerBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.20, 1.28, 0.04, 64),
        new THREE.MeshStandardMaterial({ color: 0x191410, metalness: 0.45, roughness: 0.65 })
      );
      lowerBase.position.y = -0.08;
      const brassRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.125, 0.011, 14, 64),
        new THREE.MeshStandardMaterial({ color: 0xd49b3b, metalness: 0.90, roughness: 0.20 })
      );
      brassRing.rotation.x = Math.PI * 0.5;
      brassRing.position.y = 0.0;
      stage.add(slab, lowerBase, brassRing);
      scene.add(stage);
      this.stageGroup = stage;

      this.machine = EspressoMachine.mountInto(this.app, scene, {
        position: [0, 0, 0],
        scale: 1.0,
        mode: 'espresso',
        interactive: true,
        soundEnabled: false,
        env: this.env,
        onStateChange: () => this._syncHUD()
      });
    }
  _assignColorsRandomly() {
    const colors = this.getThemeColors();
    const shuffled = [...colors].sort(() => Math.random() - 0.5);

    this.meshes.forEach((m, i) => {
      if (m.userData.locked !== true) {
        m.material.color.copy(shuffled[i % shuffled.length]);
      }
    });

    if (this.thickLine && this.thickLine.userData.locked !== true) {
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      this.thickLine.material.color.copy(randomColor);
    }
  }

  _setupUI() {
      if (this.env && this.env.hideUi) return;
      const host = this.env?.uiContainer || this.rootElement;
      if (!host) return;

      const mkBtn = (label, bg, color, fn) => {
        const b = makeElement('button', {
          style: {
            padding: '6px 10px', background: bg, color, border: '1px solid rgba(255,255,255,0.16)',
            borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '11.5px', whiteSpace: 'nowrap'
          }
        }, label);
        b.onclick = fn;
        return b;
      };

      const btnBrew = mkBtn('☕ Espresso', '#78350f', '#fde68a', () => this.machine?.setMode('espresso'));
      const btnShake = mkBtn('🥤 Milkshake', '#831843', '#fbcfe8', () => this.machine?.setMode('milkshake'));
      const btnOverdrive = mkBtn('⚡ Overdrive', '#4c1d95', '#e9d5ff', () => this.machine?.setMode('overdrive'));
      const btnIdle = mkBtn('🕰️ Idle', '#1e293b', '#cbd5e1', () => this.machine?.setMode('idle'));
      const btnSteam = mkBtn('💨 Steam Blast', '#0c4a6e', '#bae6fd', () => this.machine?.triggerSteamBlast(2.4));
      const btnSpin = mkBtn('💿 Spin', '#1f2937', '#fde68a', () => {
        this.turntableEnabled = !this.turntableEnabled;
        this._syncHUD();
      });
      const btnSound = mkBtn('🔇 Audio', '#1f2937', '#a7f3d0', () => {
        if (this.machine) this.machine.setSoundEnabled(!this.machine.params.soundEnabled);
      });
      const btnBloom = mkBtn('🌟 Bloom', '#1f2937', '#d8b4fe', async () => {
        this.bloomEnabled = !this.bloomEnabled;
        if (this.bloomEnabled && !this.app?.composer && this.app?.setupBloom) {
          await this.app.setupBloom({ strength: 0.58, radius: 0.45, threshold: 0.82 });
        }
        this.app?.setBloom?.(this.bloomEnabled);
        this._syncHUD();
      });
      const btnControls = mkBtn('🎛 Studio', '#3b2810', '#fde68a', () => this.machine?.openControlsDialog(this.env));

      const hud = makeElement('div', {
        style: {
          position: 'absolute', bottom: '16px', left: '50%', transform: 'translateX(-50%)',
          zIndex: '100', display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center',
          background: 'rgba(11, 15, 24, 0.88)', backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255,255,255,0.16)', borderRadius: '12px', padding: '8px 12px',
          boxShadow: '0 8px 28px rgba(0,0,0,0.6)', maxWidth: '96%'
        }
      }, [btnBrew, btnShake, btnOverdrive, btnIdle, btnSteam, btnSpin, btnSound, btnBloom, btnControls]);

      host.appendChild(hud);
      this.hudElement = hud;
      this.hudModeBtns = { espresso: btnBrew, milkshake: btnShake, overdrive: btnOverdrive, idle: btnIdle };
      this.hudSoundBtn = btnSound;
      this.hudBloomBtn = btnBloom;
      this.hudSpinBtn = btnSpin;

      this._syncHUD = () => {
        if (!this.machine) return;
        const activeColors = { espresso: '#92400e', milkshake: '#9d174d', overdrive: '#5b21b6', idle: '#334155' };
        Object.entries(this.hudModeBtns).forEach(([id, btn]) => {
          const on = this.machine.mode === id;
          btn.style.background = on ? activeColors[id] : '#1e293b';
          btn.style.borderColor = on ? '#fde68a' : 'rgba(255,255,255,0.14)';
        });
        if (this.hudSoundBtn) {
          const snd = this.machine.params.soundEnabled;
          this.hudSoundBtn.textContent = snd ? '🔊 Audio ON' : '🔇 Audio';
          this.hudSoundBtn.style.background = snd ? '#065f46' : '#1f2937';
        }
        if (this.hudSpinBtn) {
          this.hudSpinBtn.textContent = this.turntableEnabled ? '💿 Spin ON' : '💿 Spin';
          this.hudSpinBtn.style.background = this.turntableEnabled ? '#78350f' : '#1f2937';
        }
        if (this.hudBloomBtn) {
          this.hudBloomBtn.textContent = this.bloomEnabled ? '🌟 Bloom ON' : '🌟 Bloom';
          this.hudBloomBtn.style.background = this.bloomEnabled ? '#5b21b6' : '#1f2937';
        }
      };
      this._syncHUD();
    }

  _buildThickLine() {
      this.thickLine = null;
    }

  _setupRaycasting() {
      this.lastAnimTime = performance.now();
      this.app.onUpdateCallback = () => {
        const now = performance.now();
        const dtSec = Math.min(0.1, (now - this.lastAnimTime) / 1000);
        this.lastAnimTime = now;
        if (this.turntableEnabled && this.machine?.rootGroup) {
          this.machine.rootGroup.rotation.y += dtSec * 0.35;
        }
        if (this.machine) this.machine.update(dtSec);
      };
    }

  _updateRaycasting() {}
  _loadGLB(file, feedbackElement) {
    ModelLoader.loadGLB(file, this.app, feedbackElement, (loadedModel) => {
      this._clearSceneGeometry();
      this.loadedModel = loadedModel;
      this.app.add(this.loadedModel);
      this.loadedModel.traverse((child) => {
        if (child.isMesh) {
          this.meshes.push(child);
        }
      });
    });
  }

  _clearSceneGeometry() {
    ModelLoader.clearSceneGeometry(this.app, this.meshes, this.loadedModel);
    this.loadedModel = null;
  }

  _generateSaturatedColor() {
    const THREE = this.app.THREE;
    const c = new THREE.Color(),
      v = [0, 1, Math.random()];
    v.sort(() => Math.random() - 0.5);
    return c.setRGB(v[0], v[1], v[2]), c;
  }

  _applyPaintToObject(intersect) {
    const THREE = this.app.THREE;
    const object = intersect.object;
    if (!object) return;

    object.userData.locked = true;

    if (object.isLine2) {
      const colors = this.getThemeColors();
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      object.material.color.copy(randomColor);
      return;
    }

    if (object.isMesh) {
      const newMaterial = new THREE.MeshPhysicalMaterial({});
      newMaterial.color.set(this._generateSaturatedColor());

      if (Math.random() > 0.4) {
        newMaterial.metalness = Math.random();
        newMaterial.roughness = Math.random() * 0.4;
        newMaterial.clearcoat = Math.random() > 0.5 ? Math.random() : 0.0;
        newMaterial.clearcoatRoughness = Math.random() * 0.3;
      } else {
        newMaterial.metalness = 0.0;
        newMaterial.roughness = 0.9;
        newMaterial.clearcoat = 0.0;
      }

      if (Array.isArray(object.material)) {
        const materialIndex = intersect.face.materialIndex;
        if (materialIndex !== undefined) {
          const oldMaterial = object.material[materialIndex];
          if (oldMaterial.map) newMaterial.map = oldMaterial.map;

          const newMaterials = object.material.slice();
          newMaterials[materialIndex] = newMaterial;
          object.material = newMaterials;
          if (oldMaterial.dispose) oldMaterial.dispose();
        }
      } else {
        const oldMaterial = object.material;
        if (oldMaterial.map) newMaterial.map = oldMaterial.map;

        object.material = newMaterial;
        if (oldMaterial.dispose) oldMaterial.dispose();
      }
    }
  }

  _highlight(object) {
    const THREE = this.app.THREE;
    if (!object) return;

    if (object.isMesh && object.material && object.material.emissive) {
      object.originalEmissive = object.material.emissive.getHex();
      object.material.emissive.setHex(0xff0000);
    } else if (object.isLine2) {
      object.originalColor = object.material.color.clone();
      object.material.color.lerp(new THREE.Color(0xffffff), 0.3);
    }
  }

  _unhighlight(object) {
    if (!object) return;

    if (
      object.isMesh &&
      object.material &&
      object.material.emissive &&
      object.originalEmissive !== undefined
    ) {
      object.material.emissive.setHex(object.originalEmissive);
    } else if (object.isLine2 && object.originalColor) {
      object.material.color.copy(object.originalColor);
    }
  }

  destroy() {
      this.destroyed = true;
      if (this.machine) {
        this.machine.dispose();
        this.machine = null;
      }
      if (this.stageGroup) {
        if (this.stageGroup.parent) this.stageGroup.parent.remove(this.stageGroup);
        this.stageGroup.traverse((c) => {
          c.geometry?.dispose?.();
          c.material?.dispose?.();
        });
        this.stageGroup = null;
      }
      if (this._studioEnvRT) {
        try { this._studioEnvRT.dispose(); } catch (e) {}
        this._studioEnvRT = null;
      }
      this._studioEnvMap = null;
      if (this.hudElement && this.hudElement.parentElement) {
        this.hudElement.parentElement.removeChild(this.hudElement);
      }
      this.hudElement = null;
      for (const fn of this.cleanupFns.splice(0)) {
        try { fn(); } catch (e) {}
      }
      if (this.rootElement?.parentElement?._vibesAppResizeObserver) {
        try {
          this.rootElement.parentElement._vibesAppResizeObserver.disconnect();
          delete this.rootElement.parentElement._vibesAppResizeObserver;
        } catch (e) {}
      }
      if (this.app && typeof this.app.destroy === 'function') {
        try { this.app.destroy(); } catch (e) {}
      }
      if (this.rootElement && this.rootElement.parentElement) {
        this.rootElement.parentElement.removeChild(this.rootElement);
      }
      this.rootElement = null;
      this.app = null;
      if (window.basic3d === this) window.basic3d = null;
    }

  async run(env) {
      if (this.rootElement) {
        this.destroy();
      }
      this.destroyed = false;
      this.cleanupFns = [];
      this.env = Object.assign({}, env || {});

      if (!this.env || !this.env.container) {
        throw new Error("[CyberSteamPunk] run() requires an environment object with a valid container.");
      }

      const parentElement = this.env.container;
      parentElement.style.position = 'relative';
      parentElement.style.width = '100%';
      parentElement.style.height = '100%';
      parentElement.style.margin = '0';
      parentElement.style.padding = '0';
      parentElement.style.overflow = 'hidden';
      parentElement.style.background = '#080b12';

      const canvasId = 'cybersteampunk-canvas-' + Math.random().toString(36).slice(2);
      const canvasContainer = makeElement('div', {
        id: canvasId,
        style: {
          position: 'absolute',
          top: '0',
          left: '0',
          right: '0',
          bottom: '0',
          overflow: 'hidden',
          background: 'radial-gradient(circle at 50% 42%, #131c2e 0%, #060910 80%)'
        }
      });
      parentElement.appendChild(canvasContainer);
      this.rootElement = canvasContainer;

      if (!parentElement._vibesAppResizeObserver && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (!this.destroyed && typeof this.onResize === 'function') {
              this.onResize(entry.contentRect.width, entry.contentRect.height);
            }
          }
        });
        ro.observe(parentElement);
        parentElement._vibesAppResizeObserver = ro;
      }

      this.app = new ThreeJSLoader(canvasId, {
        cameraPos: { x: 1.38, y: 1.25, z: 2.38 },
        enableControls: true,
        useThickLines: false,
        useRaycaster: true,
        lighting: false,
        environment: false,
        fov: 46
      });

      await this.app.init(canvasContainer);
      if (this.destroyed) return this;

      const THREE = this.app.THREE;
      if (this.app.scene) {
        this.app.scene.background = new THREE.Color(0x070a11);
      }
      if (this.app.controls) {
        this.app.controls.target.set(0.02, 0.80, 0.04);
        this.app.controls.update();
      }

      this._buildPrimitives();
      this._setupUI();
      this._setupRaycasting();

      window.threeApp = this.app;
      window.basic3d = this;
      return this;
    }
  onResize(width, height) {
    if (this.app && typeof this.app.resize === 'function') {
      this.app.resize(width, height);
    }
  }

  buildInto(THREE, parentObj, opts = {}) {
      return EspressoMachine.mountInto(opts.app || THREE, parentObj, opts);
    }
  static buildWirePreview(THREE, opts = {}) {
      const scale = opts.scale !== undefined ? opts.scale : 1.0;
      const grp = new THREE.Group();
      grp.name = 'Basic3dWirePreview';
      grp.scale.setScalar(scale);

      const mat = new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.7 });
      const S = 0.8;
      const r = 0.9;
      const items = [
        new THREE.Mesh(new THREE.BoxGeometry(S, S, S), mat),
        new THREE.Mesh(new THREE.SphereGeometry(S * 0.55, 12, 8), mat),
        new THREE.Mesh(new THREE.CylinderGeometry(S * 0.35, S * 0.35, S, 12), mat),
      ];
      items.forEach((m, i) => {
        const ang = i * ((2 * Math.PI) / 3);
        m.position.set(r * Math.cos(ang), S * 0.5, r * Math.sin(ang));
        grp.add(m);
      });
      return grp;
    }
}

globalThis.CyberSteamPunk = CyberSteamPunk;
window.CyberSteamPunk = CyberSteamPunk;
if (typeof module !== "undefined" && module.exports) module.exports = CyberSteamPunk;