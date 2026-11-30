(() => {
  const $ = (id) => document.getElementById(id);
  const fmt = (n, d = 2) =>
    Number(n).toLocaleString("es-CO", {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });

  const REGION_IMAGES = {
    brain: { src: "assets/brain.jpg", label: "Cerebro" },
    spine_lumbar: { src: "assets/spine_lumbar.jpg", label: "Columna lumbar" },
    knee: { src: "assets/knee.jpg", label: "Rodilla" },
    abdomen: { src: "assets/abdomen.jpg", label: "Abdomen" },
    shoulder: { src: "assets/shoulder.jpg", label: "Hombro" },
    cervical: { src: "assets/cervical.jpg", label: "Columna cervical" }
  };

  let powered = false;
  let studyActive = false;
  let tableZ = -0.8;
  let sliceCurrent = 14;
  const sliceTotal = 24;

  // Variables físicas (modelo educativo / simulado)
  let voltageV = 480;
  let currentI = 120;
  let bFieldT = 1.5;
  let lengthM = 0.5;
  let angleDeg = 90;
  let heliumTempK = 4.2;
  let forceN = 90;

  // Three.js
  let scene, camera, renderer, orbit, gradientGroup, rfGroup, tableGroup, fieldGroup;

  function init3D() {
    const canvas = $("scene");
    if (!window.THREE) {
      canvas.insertAdjacentHTML(
        "afterend",
        '<p style="padding:14px">Three.js no cargó. Verifica la conexión a Internet y recarga.</p>'
      );
      return;
    }

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x071522);

    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(5.8, 4.3, 6.8);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    scene.add(new THREE.HemisphereLight(0xd9efff, 0x172534, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 7, 5);
    scene.add(key);

    const rim = new THREE.PointLight(0x3fcacb, 1.1, 15);
    rim.position.set(-4, 2, 1);
    scene.add(rim);

    orbit = new THREE.OrbitControls(camera, canvas);
    orbit.enableDamping = true;
    orbit.target.set(0, 0, 0);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0x0b1a27, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.5;
    scene.add(floor);
    scene.add(new THREE.GridHelper(20, 40, 0x28465c, 0x142b3b));

    // Modelo completo del resonador magnético 3D conservado
    const shell = new THREE.Group();
    scene.add(shell);

    const metal = new THREE.MeshStandardMaterial({ color: 0x9caebb, metalness: 0.8, roughness: 0.28 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x354e60, metalness: 0.8, roughness: 0.32 });
    const copper = new THREE.MeshStandardMaterial({ color: 0xc9793e, metalness: 0.75, roughness: 0.25 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x174c83, metalness: 0.8, roughness: 0.22, emissive: 0x071a36 });
    const rfmat = new THREE.MeshStandardMaterial({ color: 0x3bb9b2, metalness: 0.5, roughness: 0.25, emissive: 0x073b38 });

    function torus(r, t, z, mat, parent = shell) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 12, 100), mat);
      m.position.z = z;
      parent.add(m);
      return m;
    }

    for (let z = -1.2; z <= 1.21; z += 0.15) {
      torus(1.63, 0.045, z, blue);
      torus(1.77, 0.022, z, metal);
    }
    for (let z = -1.25; z <= 1.26; z += 0.3) {
      torus(1.92, 0.06, z, steel);
    }

    gradientGroup = new THREE.Group();
    shell.add(gradientGroup);
    for (let z = -0.8; z <= 0.81; z += 0.13) {
      torus(1.34, 0.027, z, copper, gradientGroup);
    }

    rfGroup = new THREE.Group();
    shell.add(rfGroup);
    for (let z = -1.05; z <= 1.06; z += 0.35) {
      torus(1.08, 0.025, z, rfmat, rfGroup);
    }

    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.8), metal);
      rib.position.set(Math.cos(a) * 2.02, Math.sin(a) * 2.02, 0);
      rib.rotation.z = a;
      shell.add(rib);
    }

    for (const x of [-1.2, 1.2]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.5), steel);
      foot.position.set(x, -1.25, 0);
      shell.add(foot);
    }

    fieldGroup = new THREE.Group();
    shell.add(fieldGroup);
    for (let x = -0.72; x <= 0.73; x += 0.24) {
      for (let y = -0.52; y <= 0.53; y += 0.26) {
        if (x * x + y * y < 0.75) {
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(x, y, -1.35),
              new THREE.Vector3(x, y, 1.35)
            ]),
            new THREE.LineBasicMaterial({ color: 0x54d9d0, transparent: true, opacity: 0.5 })
          );
          fieldGroup.add(line);
        }
      }
    }

    // Camilla y modelo anatómico del paciente
    tableGroup = new THREE.Group();
    scene.add(tableGroup);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 4.3), metal);
    bed.position.set(0, -1.02, -0.2);
    tableGroup.add(bed);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.08, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x29445a })
    );
    pad.position.set(0, -0.91, -0.2);
    tableGroup.add(pad);

    const skin = new THREE.MeshStandardMaterial({ color: 0xc9957e });
    const gown = new THREE.MeshStandardMaterial({ color: 0x4b83ad });
    function ell(s, p, m) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m);
      o.scale.set(...s);
      o.position.set(...p);
      tableGroup.add(o);
    }
    ell([0.34, 0.22, 0.65], [0, -0.65, -0.1], gown);
    ell([0.18, 0.16, 0.65], [0, -0.65, -1.15], gown);
    ell([0.12, 0.12, 0.35], [0, -0.65, -1.65], skin);
    ell([0.19, 0.19, 0.2], [0, -0.6, 0.68], skin);
    for (const s of [-1, 1]) {
      ell([0.09, 0.1, 0.48], [s * 0.38, -0.65, -0.15], skin);
    }

    resize3D();
    window.addEventListener("resize", resize3D);
    renderLoop();
  }

  function resize3D() {
    if (!renderer) return;
    const canvas = $("scene");
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 200;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // Modelo físico coherente (valores educativos / simulados)
  function computePhysics(sourceChanged = "") {
    // Efecto de T_He sobre superconductividad, resistencia de bobinas y estabilidad de B
    const tempExcess = Math.max(0, heliumTempK - 4.2);
    const resistanceR = Number((4.0 + tempExcess * 0.45).toFixed(2));

    // Ley de Ohm: V = I * R (cuando R permanece constante para una T_He dada)
    if (sourceChanged === "voltage") {
      currentI = Math.min(300, Math.max(5, Number((voltageV / resistanceR).toFixed(2))));
      $("currentSlider").value = currentI;
    } else if (sourceChanged === "current") {
      voltageV = Math.min(1000, Math.max(10, Number((currentI * resistanceR).toFixed(1))));
      $("voltageSlider").value = voltageV;
    } else if (sourceChanged === "helium") {
      currentI = Math.min(300, Math.max(5, Number((voltageV / resistanceR).toFixed(2))));
      $("currentSlider").value = currentI;
    }

    const stabilityPct = Math.max(
      45,
      Math.min(100, 100 - Math.max(0, heliumTempK - 4.5) * 7.5)
    );
    const effectiveB = bFieldT * (stabilityPct / 100);
    const thetaRad = (angleDeg * Math.PI) / 180;

    // Fuerza magnética: F = I * L * B * sen(theta)
    if (sourceChanged === "force") {
      const sinT = Math.abs(Math.sin(thetaRad));
      if (sinT > 0.02) {
        const denom = Math.max(0.05, lengthM * Math.max(0.05, effectiveB) * sinT);
        currentI = Math.min(300, Math.max(5, Number((forceN / denom).toFixed(2))));
        $("currentSlider").value = currentI;
        voltageV = Math.min(1000, Math.max(10, Number((currentI * resistanceR).toFixed(1))));
        $("voltageSlider").value = voltageV;
      }
      forceN = Number((currentI * lengthM * effectiveB * Math.sin(thetaRad)).toFixed(2));
    } else {
      forceN = Number((currentI * lengthM * effectiveB * Math.sin(thetaRad)).toFixed(2));
      $("forceSlider").value = Math.min(600, Math.max(0, forceN));
    }

    // Potencia eléctrica: P = V * I
    const powerW = voltageV * currentI;

    // Concentración de helio simulada: n = N / V
    const concFactor = Math.max(0.35, 1.0 - (heliumTempK - 4.2) * 0.07);
    const concBase = 1.0 * concFactor;

    $("forceSliderOut").textContent = fmt(forceN, 2) + " N";
    $("voltageOut").textContent = fmt(voltageV, 0) + " V";
    $("currentOut").textContent = fmt(currentI, 1) + " A";
    $("bFieldOut").textContent = fmt(bFieldT, 2) + " T";
    $("lengthOut").textContent = fmt(lengthM, 2) + " m";
    $("angleOut").textContent = fmt(angleDeg, 0) + "°";

    $("bRead").textContent = fmt(effectiveB, 2) + " T";
    $("calcForce").textContent = fmt(forceN, 2) + " N";
    $("calcResistance").textContent = fmt(resistanceR, 2) + " Ω";
    $("calcPower").textContent = fmt(powerW, 0) + " W";

    $("measCurrent").textContent = fmt(currentI, 1) + " A";
    $("measVoltage").textContent = fmt(voltageV, 0) + " V";
    $("measLength").textContent = fmt(lengthM, 2) + " m";
    $("measAngle").textContent = fmt(angleDeg, 0) + "°";
    $("measB").textContent = fmt(effectiveB, 3) + " T";
    $("measStability").textContent = fmt(stabilityPct, 1) + " %";

    $("heliumConc").textContent = fmt(concBase, 2) + " × 10²² m⁻³";
    $("heliumTempOut").textContent = fmt(heliumTempK, 1) + " K";

    const superCond = heliumTempK <= 5.5;
    $("supercondStatus").textContent = superCond
      ? "Régimen criogénico · superconductividad activa (simulada)"
      : "Temperatura elevada · resistencia aumentada (simulada)";
    $("heliumPhase").textContent =
      heliumTempK <= 4.2
        ? "Líquido criogénico"
        : heliumTempK <= 6.5
          ? "Transición / vapor"
          : "Pérdida de margen criogénico";
    $("heliumBadge").textContent = `He: ${fmt(heliumTempK, 1)} K · ${superCond ? "SUPERCONDUCTOR" : "DEGRADADO"} (SIMULADO)`;
    $("fieldState").textContent = powered
      ? `Consola activa · estabilidad ${fmt(stabilityPct, 0)}%`
      : "Campo presente · consola en espera";
  }

  // Osciloscopio interactivo dibujado con Canvas 2D y calculado desde variables reales del simulador
  function drawOscilloscope(timeSec) {
    const canvas = $("oscCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#061018";
    ctx.fillRect(0, 0, w, h);

    // Retícula de osciloscopio científico
    ctx.strokeStyle = "#163042";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const x = (i * w) / 10;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 0; j <= 6; j++) {
      const y = (j * h) / 6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const powerGain = powered ? 1.0 : 0.28;
    const stability = Math.max(0.45, Math.min(1.0, 1 - Math.max(0, heliumTempK - 4.5) * 0.075));
    const thermalNoise = Math.max(0, (heliumTempK - 4.2) * 0.035);

    const fNorm = Math.min(1.25, forceN / 450) * powerGain;
    const bNorm = Math.min(1.25, (bFieldT * stability) / 3.0) * powerGain;
    const vNorm = Math.min(1.25, voltageV / 1000) * powerGain;
    const iNorm = Math.min(1.25, currentI / 300) * powerGain;

    const phase = studyActive && powered ? timeSec * 4.5 : timeSec * 1.4;

    // 1. Onda Fuerza Magnética FB y Campo B (pulso amortiguado / paquete de ondas)
    const yFB = h * 0.22;
    const ampFB = Math.max(4, (0.65 * fNorm + 0.35 * bNorm) * h * 0.15);
    const freqFB = 4 + bFieldT * 3.0;
    ctx.beginPath();
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const env = Math.exp(-Math.pow((u - 0.5) / 0.18, 2));
      const jitter = thermalNoise * Math.sin(u * 55 + timeSec * 18) * h * 0.04;
      const y = yFB - Math.sin(u * Math.PI * 2 * freqFB + phase) * env * ampFB + jitter;
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.strokeStyle = "#49d6ce";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = "#49d6ce";
    ctx.font = "bold 12px Segoe UI";
    ctx.fillText(`FB (${fmt(forceN, 1)} N) · B (${fmt(bFieldT * stability, 2)} T)`, 10, yFB - h * 0.14);

    // 2. Onda Voltaje V
    const yV = h * 0.52;
    const ampV = Math.max(4, vNorm * h * 0.14);
    const freqV = 2.0 + voltageV / 220;
    ctx.beginPath();
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const y = yV - Math.sin(u * Math.PI * 2 * freqV + phase * 0.8) * ampV;
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.strokeStyle = "#f4be5e";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = "#f4be5e";
    ctx.fillText(`V (${fmt(voltageV, 0)} V)`, 10, yV - h * 0.14);

    // 3. Onda Corriente Eléctrica I (A) modulada por temperatura del helio
    const yI = h * 0.82;
    const ampI = Math.max(4, iNorm * h * 0.14 * stability);
    const freqI = 3.0 + currentI / 65;
    ctx.beginPath();
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const thermalRipple = thermalNoise * Math.cos(u * 48 - timeSec * 14) * h * 0.05;
      const y = yI - Math.sin(u * Math.PI * 2 * freqI + phase * 1.1) * ampI + thermalRipple;
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.strokeStyle = "#6ba8ff";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = "#6ba8ff";
    ctx.fillText(`I / A (${fmt(currentI, 1)} A · THe ${fmt(heliumTempK, 1)} K)`, 10, yI - h * 0.14);
  }

  function renderLoop(now = performance.now()) {
    const tSec = now / 1000;
    if (tableGroup) {
      tableGroup.position.z = tableZ;
    }
    if (fieldGroup) {
      fieldGroup.visible = powered;
    }
    if (gradientGroup) {
      const active = powered && studyActive;
      gradientGroup.position.x = active ? Math.sin(tSec * 18) * 0.012 : 0;
    }
    if (rfGroup) {
      rfGroup.children.forEach((m) => {
        m.material.emissiveIntensity = powered && studyActive ? 1.2 : 0.2;
      });
    }
    if (studyActive && powered) {
      sliceCurrent = Math.max(1, Math.min(sliceTotal, Math.ceil((tSec * 2) % sliceTotal)));
      $("sliceReadout").textContent = `${sliceCurrent} / ${sliceTotal}`;
    }

    orbit?.update();
    renderer?.render(scene, camera);
    drawOscilloscope(tSec);
    requestAnimationFrame(renderLoop);
  }

  function bindEvents() {
    $("powerBtn").addEventListener("click", () => {
      powered = !powered;
      $("powerBtn").classList.toggle("active", powered);
      $("powerBtn").textContent = powered ? "⏻ Encendido" : "⏻ Encender";
      $("powerStatus").classList.toggle("on", powered);
      $("powerStatus").textContent = powered ? "● CONSOLA ENCENDIDA" : "● CONSOLA EN ESPERA";
      if (!powered) {
        studyActive = false;
        $("startStudyBtn").classList.remove("active");
        $("startStudyBtn").textContent = "▶ Iniciar estudio";
      }
      computePhysics();
    });

    $("startStudyBtn").addEventListener("click", () => {
      if (!powered) {
        powered = true;
        $("powerBtn").classList.add("active");
        $("powerBtn").textContent = "⏻ Encendido";
        $("powerStatus").classList.add("on");
        $("powerStatus").textContent = "● CONSOLA ENCENDIDA";
      }
      studyActive = !studyActive;
      $("startStudyBtn").classList.toggle("active", studyActive);
      $("startStudyBtn").textContent = studyActive ? "Ⅱ Estudio activo" : "▶ Iniciar estudio";
      computePhysics();
    });

    $("tableInBtn").addEventListener("click", () => {
      tableZ = Math.min(0.45, Number((tableZ + 0.25).toFixed(2)));
    });

    $("tableOutBtn").addEventListener("click", () => {
      tableZ = Math.max(-1.4, Number((tableZ - 0.25).toFixed(2)));
    });

    $("regionSelect").addEventListener("change", (e) => {
      const key = e.target.value;
      const item = REGION_IMAGES[key] || REGION_IMAGES.brain;
      $("anatomyImage").src = item.src;
      $("anatomyImage").alt = `Resonancia magnética de ${item.label}`;
      $("resultRegion").textContent = item.label;
    });

    $("forceSlider").addEventListener("input", (e) => {
      forceN = +e.target.value;
      computePhysics("force");
    });

    $("voltageSlider").addEventListener("input", (e) => {
      voltageV = +e.target.value;
      computePhysics("voltage");
    });

    $("currentSlider").addEventListener("input", (e) => {
      currentI = +e.target.value;
      computePhysics("current");
    });

    $("bFieldSlider").addEventListener("input", (e) => {
      bFieldT = +e.target.value;
      computePhysics("bField");
    });

    $("lengthSlider").addEventListener("input", (e) => {
      lengthM = +e.target.value;
      computePhysics("length");
    });

    $("angleSlider").addEventListener("input", (e) => {
      angleDeg = +e.target.value;
      computePhysics("angle");
    });

    $("heliumTempSlider").addEventListener("input", (e) => {
      heliumTempK = +e.target.value;
      computePhysics("helium");
    });
  }

  bindEvents();
  computePhysics();
  init3D();
})();
