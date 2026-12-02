const WORLD = { width: 1000, height: 620 };
const METERS_PER_PX = 0.002;
const SCALE_BAR_METERS = 0.25;
// Dense spectral sampling makes a beam read as a continuous field while each
// sample still follows the same geometric-optics path.
const WHITE_RAYS = 161;
const LASER_RAYS = 31;
const WAVELENGTHS = Array.from(
  { length: WHITE_RAYS },
  (_, i) => 380 + (320 * i) / (WHITE_RAYS - 1),
);
const materialData = {
  bk7: { name: "BK7 crown glass", a: 1.5046, b: 0.0042, c: 0.00012 },
  crown: { name: "Crown glass", a: 1.505, b: 0.0039, c: 0.00008 },
  acrylic: { name: "Acrylic", a: 1.482, b: 0.0037, c: 0.00005 },
};
const typeInfo = {
  laser: {
    name: "Laser source",
    subtitle: "COHERENT · MONOCHROMATIC",
    summary:
      "A narrow, single-colour beam travels in a straight line until a surface changes its direction.",
    icon: "laser",
  },
  white: {
    name: "White-light source",
    subtitle: "BROADBAND · VISIBLE LIGHT",
    summary:
      "A bundle of visible wavelengths starts together. Glass can bend each colour by a different amount.",
    icon: "white",
  },
  mirror: {
    name: "Plane mirror",
    subtitle: "SPECULAR REFLECTOR",
    summary:
      "An ideal flat mirror reflects rays at the same angle they arrive: angle of incidence equals angle of reflection.",
    icon: "mirror",
  },
  curved: {
    name: "Concave mirror",
    subtitle: "PARABOLIC REFLECTOR",
    summary:
      "A curved reflective surface redirects parallel rays toward its focal region. Rotate it to change what it catches.",
    icon: "curved",
  },
  prism: {
    name: "Glass prism",
    subtitle: "DISPERSIVE MEDIUM",
    summary:
      "Refraction at two angled faces separates wavelengths. Violet light bends a little more than red.",
    icon: "prism",
  },
  slab: {
    name: "Glass block",
    subtitle: "PARALLEL REFRACTIVE FACES",
    summary:
      "Parallel faces bend a ray as it enters, then release it in its original direction with a lateral shift.",
    icon: "slab",
  },
  tube: {
    name: "Mirror tube",
    subtitle: "ENCLOSED SPECULAR SURFACE",
    summary:
      "The reflective inner wall keeps rays bouncing around inside this circular optical cavity.",
    icon: "tube",
  },
};

const els = {
  canvas: document.querySelector("#optics-canvas"),
  canvasWrap: document.querySelector("#canvas-wrap"),
  scaleBar: document.querySelector(".measure-tick"),
  inspector: document.querySelector("#inspector-content"),
  info: document.querySelector("#physics-description"),
  play: document.querySelector("#play-button"),
  restart: document.querySelector("#restart-button"),
  time: document.querySelector("#time-readout"),
  timeUnit: document.querySelector("#time-unit"),
  timeRange: document.querySelector("#time-range"),
  durationInput: document.querySelector("#duration-input"),
  durationUnit: document.querySelector("#duration-unit"),
  speed: document.querySelector("#speed-select"),
  sceneTitle: document.querySelector("#scene-title"),
  sceneCount: document.querySelector("#scene-count"),
  runLabel: document.querySelector("#run-label"),
  preset: document.querySelector("#preset-select"),
  undo: document.querySelector("#undo-button"),
  redo: document.querySelector("#redo-button"),
  toast: document.querySelector("#toast"),
  emptyHint: document.querySelector("#empty-hint"),
  canvasHint: document.querySelector("#canvas-hint"),
};
const ctx = els.canvas.getContext("2d");

const state = {
  objects: [],
  rays: [],
  selectedId: null,
  elapsedNs: 0,
  maxNs: 10e9,
  lightSpeedMps: 1,
  running: true,
  scrubbing: false,
  drag: null,
  history: [],
  historyIndex: -1,
  grid: true,
  lastFrame: performance.now(),
  toastTimer: 0,
};

const presets = {
  spectrum: {
    title: "Spectrum study",
    label: "SPECTRUM STUDY",
    selected: "white-main",
    objects: [
      {
        id: "white-main",
        type: "white",
        x: 144,
        y: 310,
        angle: 0,
        aperture: 22,
      },
      {
        id: "prism-main",
        type: "prism",
        x: 526,
        y: 310,
        angle: 0,
        scale: 1,
        material: "bk7",
      },
    ],
  },
  maze: {
    title: "Mirror maze",
    label: "MIRROR MAZE",
    selected: "laser-main",
    objects: [
      {
        id: "laser-main",
        type: "laser",
        x: 128,
        y: 330,
        angle: 0,
        wavelength: 638,
        aperture: 10,
      },
      {
        id: "mirror-a",
        type: "mirror",
        x: 376,
        y: 330,
        angle: Math.PI / 4,
        length: 130,
      },
      {
        id: "mirror-b",
        type: "mirror",
        x: 376,
        y: 148,
        angle: Math.PI / 4,
        length: 130,
      },
      {
        id: "mirror-c",
        type: "mirror",
        x: 148,
        y: 148,
        angle: Math.PI / 4,
        length: 130,
      },
    ],
  },
  orbit: {
    title: "Inside the mirror tube",
    label: "MIRROR TUBE",
    selected: "laser-main",
    objects: [
      {
        id: "laser-main",
        type: "laser",
        x: 505,
        y: 310,
        angle: 0,
        wavelength: 532,
        aperture: 10,
      },
      { id: "tube-main", type: "tube", x: 555, y: 310, angle: 0, radius: 135 },
    ],
  },
  double: {
    title: "Double prism",
    label: "DOUBLE PRISM",
    selected: "white-main",
    objects: [
      {
        id: "white-main",
        type: "white",
        x: 120,
        y: 310,
        angle: 0,
        aperture: 18,
      },
      {
        id: "prism-a",
        type: "prism",
        x: 363,
        y: 310,
        angle: 0,
        scale: 0.94,
        material: "bk7",
      },
      {
        id: "prism-b",
        type: "prism",
        x: 699,
        y: 310,
        angle: Math.PI,
        scale: 0.94,
        material: "bk7",
      },
    ],
  },
};

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function magnitude(v) {
  return Math.hypot(v.x, v.y);
}
function normalize(v) {
  const len = magnitude(v) || 1;
  return { x: v.x / len, y: v.y / len };
}
function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}
function subtract(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}
function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}
function scaleVector(v, k) {
  return { x: v.x * k, y: v.y * k };
}
function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}
function degrees(rad) {
  return ((((rad * 180) / Math.PI) % 360) + 360) % 360;
}
function radians(deg) {
  return (deg * Math.PI) / 180;
}

function makeScene(key) {
  const chosen = presets[key] || presets.spectrum;
  return {
    objects: copy(chosen.objects),
    selectedId: chosen.selected,
    label: chosen.label,
    title: chosen.title,
  };
}

function pushHistory() {
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(copy(state.objects));
  if (state.history.length > 40) state.history.shift();
  state.historyIndex = state.history.length - 1;
  updateHistoryButtons();
}

function updateHistoryButtons() {
  els.undo.disabled = state.historyIndex <= 0;
  els.redo.disabled =
    state.historyIndex < 0 || state.historyIndex >= state.history.length - 1;
}

function restoreHistory(direction) {
  const next = state.historyIndex + direction;
  if (next < 0 || next >= state.history.length) return;
  state.historyIndex = next;
  state.objects = copy(state.history[state.historyIndex]);
  if (!state.objects.some((o) => o.id === state.selectedId))
    state.selectedId = state.objects.at(-1)?.id || null;
  retrace(false);
  renderInspector();
  updateCounts();
  updateHistoryButtons();
}

function applyPreset(key, addHistory = true) {
  if (addHistory) pushHistory();
  const scene = makeScene(key);
  state.objects = scene.objects;
  state.selectedId = scene.selectedId;
  state.elapsedNs = 0;
  state.running = true;
  state.history[state.historyIndex] = copy(state.objects);
  els.preset.value = key;
  els.sceneTitle.textContent = scene.label;
  updatePlayState();
  renderInspector();
  updateCounts();
  retrace(false);
  showToast(`${scene.title} loaded`);
}

function materialIndex(key, wavelengthNm) {
  const m = materialData[key] || materialData.bk7;
  const wavelengthUm = wavelengthNm / 1000;
  return m.a + m.b / (wavelengthUm * wavelengthUm) + m.c / wavelengthUm ** 4;
}

function wavelengthColor(wavelength) {
  let r = 0,
    g = 0,
    b = 0;
  if (wavelength >= 380 && wavelength < 440) {
    r = -(wavelength - 440) / 60;
    b = 1;
  } else if (wavelength < 490) {
    g = (wavelength - 440) / 50;
    b = 1;
  } else if (wavelength < 510) {
    g = 1;
    b = -(wavelength - 510) / 20;
  } else if (wavelength < 580) {
    r = (wavelength - 510) / 70;
    g = 1;
  } else if (wavelength < 645) {
    r = 1;
    g = -(wavelength - 645) / 65;
  } else {
    r = 1;
  }
  let factor = 1;
  if (wavelength < 420) factor = 0.3 + (0.7 * (wavelength - 380)) / 40;
  else if (wavelength > 700) factor = 0.3 + (0.7 * (780 - wavelength)) / 80;
  const channel = (v) =>
    Math.round(255 * Math.pow(clamp(v * factor, 0, 1), 0.82));
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
}

function withAlpha(color, alpha) {
  const values = color.match(/\d+/g);
  return values
    ? `rgba(${values[0]},${values[1]},${values[2]},${alpha})`
    : color;
}

function localToWorld(object, point) {
  const c = Math.cos(object.angle || 0),
    s = Math.sin(object.angle || 0);
  return {
    x: object.x + point.x * c - point.y * s,
    y: object.y + point.x * s + point.y * c,
  };
}

function worldToLocal(object, point) {
  const dx = point.x - object.x,
    dy = point.y - object.y;
  const c = Math.cos(object.angle || 0),
    s = Math.sin(object.angle || 0);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

function polygonFor(object) {
  const size = object.scale || 1;
  const points =
    object.type === "prism"
      ? [
          { x: -86, y: 70 },
          { x: 0, y: -88 },
          { x: 86, y: 70 },
        ]
      : [
          { x: -83, y: -54 },
          { x: 83, y: -54 },
          { x: 83, y: 54 },
          { x: -83, y: 54 },
        ];
  return points.map((p) =>
    localToWorld(object, { x: p.x * size, y: p.y * size }),
  );
}

function isGlass(object) {
  return object.type === "prism" || object.type === "slab";
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-9) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInsideSolid(object, point) {
  return isGlass(object) && pointInPolygon(point, polygonFor(object));
}

function mirrorSegments(object) {
  if (object.type === "mirror") {
    const half = (object.length || 150) / 2;
    return [
      [
        localToWorld(object, { x: -half, y: 0 }),
        localToWorld(object, { x: half, y: 0 }),
      ],
    ];
  }
  const aperture = 82;
  const curveRadius = object.curveRadius || 210;
  const sections = 30;
  const points = [];
  for (let i = 0; i <= sections; i++) {
    const y = -aperture + (2 * aperture * i) / sections;
    points.push(localToWorld(object, { x: -(y * y) / (2 * curveRadius), y }));
  }
  return points.slice(0, -1).map((point, i) => [point, points[i + 1]]);
}

function raySegmentIntersection(origin, direction, a, b) {
  const edge = subtract(b, a);
  const denominator = cross(direction, edge);
  if (Math.abs(denominator) < 1e-8) return null;
  const offset = subtract(a, origin);
  const t = cross(offset, edge) / denominator;
  const u = cross(offset, direction) / denominator;
  if (t <= 1.25 || u < -1e-6 || u > 1 + 1e-6) return null;
  const normal = normalize({ x: -edge.y, y: edge.x });
  return { t, point: add(origin, scaleVector(direction, t)), normal, edge };
}

function rayCircleIntersection(origin, direction, object) {
  const radius = object.radius || 118;
  const offset = subtract(origin, { x: object.x, y: object.y });
  const b = 2 * dot(offset, direction);
  const c = dot(offset, offset) - radius * radius;
  const discriminant = b * b - 4 * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const candidates = [(-b - root) / 2, (-b + root) / 2].filter((t) => t > 1.25);
  if (!candidates.length) return null;
  const t = Math.min(...candidates);
  const point = add(origin, scaleVector(direction, t));
  return {
    t,
    point,
    normal: normalize(subtract(point, { x: object.x, y: object.y })),
  };
}

function nearestHit(origin, direction) {
  let nearest = null;
  for (const object of state.objects) {
    if (object.type === "laser" || object.type === "white") continue;
    const candidates = [];
    if (object.type === "mirror" || object.type === "curved") {
      for (const [a, b] of mirrorSegments(object)) {
        const hit = raySegmentIntersection(origin, direction, a, b);
        if (hit) candidates.push(hit);
      }
    } else if (isGlass(object)) {
      const polygon = polygonFor(object);
      for (let i = 0; i < polygon.length; i++) {
        const hit = raySegmentIntersection(
          origin,
          direction,
          polygon[i],
          polygon[(i + 1) % polygon.length],
        );
        if (hit) candidates.push(hit);
      }
    } else if (object.type === "tube") {
      const hit = rayCircleIntersection(origin, direction, object);
      if (hit) candidates.push(hit);
    }
    for (const candidate of candidates) {
      if (!nearest || candidate.t < nearest.t)
        nearest = { ...candidate, object };
    }
  }
  return nearest;
}

function rayToBoundary(origin, direction) {
  const options = [];
  if (direction.x > 1e-8) options.push((WORLD.width - origin.x) / direction.x);
  if (direction.x < -1e-8) options.push((0 - origin.x) / direction.x);
  if (direction.y > 1e-8) options.push((WORLD.height - origin.y) / direction.y);
  if (direction.y < -1e-8) options.push((0 - origin.y) / direction.y);
  const t = Math.min(...options.filter((v) => v > 0));
  return Number.isFinite(t)
    ? add(origin, scaleVector(direction, t))
    : add(origin, scaleVector(direction, 2000));
}

function faceNormal(normal, direction) {
  return dot(normal, direction) > 0 ? scaleVector(normal, -1) : normal;
}

function reflected(direction, normal) {
  const n = faceNormal(normal, direction);
  return normalize(subtract(direction, scaleVector(n, 2 * dot(direction, n))));
}

function refracted(direction, normal, nFrom, nTo) {
  const n = faceNormal(normal, direction);
  const cosI = -dot(n, direction);
  const eta = nFrom / nTo;
  const k = 1 - eta * eta * (1 - cosI * cosI);
  if (k < 0)
    return {
      direction: reflected(direction, normal),
      totalInternalReflection: true,
    };
  const next = add(
    scaleVector(direction, eta),
    scaleVector(n, eta * cosI - Math.sqrt(k)),
  );
  return { direction: normalize(next), totalInternalReflection: false };
}

function endOfRay(ray) {
  let position = ray.origin;
  let direction = normalize(ray.direction);
  let medium =
    state.objects.find(
      (object) => isGlass(object) && pointInsideSolid(object, position),
    ) || null;
  let dispersed = false;
  const segments = [];
  for (let bounce = 0; bounce < 18; bounce++) {
    const hit = nearestHit(position, direction);
    if (!hit) {
      const end = rayToBoundary(position, direction);
      segments.push({
        a: position,
        b: end,
        n: medium ? materialIndex(medium.material, ray.wavelength) : 1,
        colored: dispersed,
      });
      break;
    }
    const nCurrent = medium
      ? materialIndex(medium.material, ray.wavelength)
      : 1;
    segments.push({
      a: position,
      b: hit.point,
      n: nCurrent,
      colored: dispersed,
    });
    if (
      hit.object.type === "mirror" ||
      hit.object.type === "curved" ||
      hit.object.type === "tube"
    ) {
      direction = reflected(direction, hit.normal);
      position = add(hit.point, scaleVector(direction, 1.5));
      continue;
    }
    const entering = medium !== hit.object;
    const nNext = entering
      ? materialIndex(hit.object.material, ray.wavelength)
      : 1;
    const nextResult = refracted(direction, hit.normal, nCurrent, nNext);
    if (nextResult.totalInternalReflection) {
      direction = nextResult.direction;
    } else {
      if (
        ray.white &&
        Math.hypot(
          nextResult.direction.x - direction.x,
          nextResult.direction.y - direction.y,
        ) > 0.0005
      )
        dispersed = true;
      direction = nextResult.direction;
      medium = entering ? hit.object : null;
    }
    position = add(hit.point, scaleVector(direction, 1.5));
  }
  return {
    ...ray,
    segments,
    totalLength: segments.reduce(
      (sum, segment) =>
        sum + magnitude(subtract(segment.b, segment.a)) * segment.n,
      0,
    ),
  };
}

function retrace(resetClock = false) {
  const rays = [];
  for (const object of state.objects) {
    if (object.type === "laser") {
      const direction = {
        x: Math.cos(object.angle),
        y: Math.sin(object.angle),
      };
      const perpendicular = { x: -direction.y, y: direction.x };
      for (let i = 0; i < LASER_RAYS; i++) {
        const normalized = i / (LASER_RAYS - 1) - 0.5;
        const offset = normalized * (object.aperture || 10);
        const origin = add(
          { x: object.x, y: object.y },
          scaleVector(perpendicular, offset),
        );
        rays.push(
          endOfRay({
            origin,
            direction,
            wavelength: object.wavelength || 638,
            white: false,
            sourceId: object.id,
            sample: normalized,
          }),
        );
      }
    } else if (object.type === "white") {
      const direction = {
        x: Math.cos(object.angle),
        y: Math.sin(object.angle),
      };
      const perpendicular = { x: -direction.y, y: direction.x };
      for (let i = 0; i < WAVELENGTHS.length; i++) {
        const offset =
          (i / (WAVELENGTHS.length - 1) - 0.5) * (object.aperture || 22);
        const origin = add(
          { x: object.x, y: object.y },
          scaleVector(perpendicular, offset),
        );
        rays.push(
          endOfRay({
            origin,
            direction,
            wavelength: WAVELENGTHS[i],
            white: true,
            sourceId: object.id,
          }),
        );
      }
    }
  }
  state.rays = rays;
  if (resetClock) state.elapsedNs = 0;
  draw();
  updateTimeDisplay();
}

function resizeCanvas() {
  const rect = els.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const benchWidthMeters = WORLD.width * METERS_PER_PX;
  els.scaleBar.style.width = `${(SCALE_BAR_METERS / benchWidthMeters) * rect.width}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  els.canvas.width = Math.round(rect.width * dpr);
  els.canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(
    (dpr * rect.width) / WORLD.width,
    0,
    0,
    (dpr * rect.height) / WORLD.height,
    0,
    0,
  );
  draw();
}

function drawGrid() {
  const bg = ctx.createRadialGradient(530, 315, 30, 510, 310, 760);
  bg.addColorStop(0, "#192d2e");
  bg.addColorStop(0.6, "#142326");
  bg.addColorStop(1, "#101c1e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  if (!state.grid) return;
  for (let x = 20; x < WORLD.width; x += 20) {
    for (let y = 20; y < WORLD.height; y += 20) {
      const major = x % 100 === 0 && y % 100 === 0;
      ctx.fillStyle = major
        ? "rgba(176,205,179,.115)"
        : "rgba(176,205,179,.055)";
      ctx.fillRect(
        x - (major ? 0.7 : 0.45),
        y - (major ? 0.7 : 0.45),
        major ? 1.4 : 0.9,
        major ? 1.4 : 0.9,
      );
    }
  }
  ctx.save();
  ctx.setLineDash([2, 8]);
  ctx.lineWidth = 0.65;
  ctx.strokeStyle = "rgba(176,205,179,.08)";
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height / 2);
  ctx.lineTo(WORLD.width, WORLD.height / 2);
  ctx.stroke();
  ctx.restore();
}

function rayColor(ray, segment) {
  if (ray.white && !segment.colored) return "rgb(245, 252, 230)";
  return wavelengthColor(ray.wavelength);
}

function strokeSegment(segment, color, width, alpha, glow = 0) {
  if (magnitude(subtract(segment.b, segment.a)) < 0.2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  if (glow) {
    ctx.shadowBlur = glow;
    ctx.shadowColor = color;
  }
  ctx.beginPath();
  ctx.moveTo(segment.a.x, segment.a.y);
  ctx.lineTo(segment.b.x, segment.b.y);
  ctx.stroke();
  ctx.restore();
}

function drawRays() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const opticalBudget =
    ((state.elapsedNs / 1e9) * state.lightSpeedMps) / METERS_PER_PX;
  for (const ray of state.rays) {
    let remaining = opticalBudget;
    for (const segment of ray.segments) {
      const geometricLength = magnitude(subtract(segment.b, segment.a));
      if (geometricLength < 0.1) continue;
      const opticalLength = geometricLength * segment.n;
      if (remaining <= 0) break;
      const portion = clamp(remaining / opticalLength, 0, 1);
      const visible = {
        a: segment.a,
        b: add(segment.a, scaleVector(subtract(segment.b, segment.a), portion)),
      };
      const color = rayColor(ray, segment);
      strokeSegment(
        visible,
        color,
        ray.white ? 5.8 : 3.4,
        ray.white ? 0.024 : 0.035,
        14,
      );
      strokeSegment(
        visible,
        color,
        ray.white ? 2.5 : 1.35,
        ray.white ? 0.11 : 0.12,
        5,
      );
      strokeSegment(
        visible,
        ray.white && !segment.colored ? "#fffef5" : color,
        ray.white ? 0.65 : 0.48,
        ray.white ? 0.42 : 0.3,
      );
      if (portion < 1) {
        const head = visible.b;
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(head.x, head.y, ray.white ? 2.1 : 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      remaining -= opticalLength;
    }
  }
  ctx.restore();
}

function roundedRectPath(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawSource(object) {
  const selected = state.selectedId === object.id;
  ctx.save();
  ctx.translate(object.x, object.y);
  ctx.rotate(object.angle);
  const isWhite = object.type === "white";
  const beamColor = isWhite
    ? "#e7f2df"
    : wavelengthColor(object.wavelength || 638);
  const beamSpan = isWhite ? object.aperture || 22 : 14;
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.shadowColor = beamColor;
  ctx.shadowBlur = 17;
  ctx.fillStyle = beamColor;
  ctx.beginPath();
  ctx.ellipse(9, 0, 6, beamSpan * 0.67, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  roundedRectPath(-24, -11, 35, 22, 5);
  ctx.fillStyle = "#20383a";
  ctx.fill();
  ctx.strokeStyle = "#456362";
  ctx.lineWidth = 1;
  ctx.stroke();
  roundedRectPath(-21, -8, 8, 16, 2.5);
  ctx.fillStyle = "#30494a";
  ctx.fill();
  ctx.fillStyle = "#91a69a";
  ctx.beginPath();
  ctx.arc(-17, 0, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#192a2b";
  ctx.fillRect(10, -beamSpan / 2 - 2, 6, beamSpan + 4);
  if (isWhite) {
    const grad = ctx.createLinearGradient(0, -beamSpan / 2, 0, beamSpan / 2);
    grad.addColorStop(0, "#a56bdd");
    grad.addColorStop(0.2, "#658fe5");
    grad.addColorStop(0.4, "#66c5c0");
    grad.addColorStop(0.6, "#b2d66e");
    grad.addColorStop(0.8, "#f1c46e");
    grad.addColorStop(1, "#ec7774");
    ctx.fillStyle = grad;
  } else ctx.fillStyle = beamColor;
  ctx.fillRect(11, -beamSpan / 2, 2, beamSpan);
  ctx.strokeStyle = "#b5c8bd";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(28, 0);
  ctx.stroke();
  ctx.fillStyle = "#cde985";
  ctx.beginPath();
  ctx.arc(29, 0, 2.1, 0, Math.PI * 2);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = "rgba(205,235,125,.42)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  if (selected) drawRotationHandle(object);
}

function drawMirror(object, curved = false) {
  const segments = mirrorSegments(object);
  const start = segments[0][0],
    end = segments.at(-1)[1];
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  for (const [, point] of segments) ctx.lineTo(point.x, point.y);
  ctx.strokeStyle = "#0d191b";
  ctx.lineWidth = curved ? 13 : 15;
  ctx.stroke();
  ctx.strokeStyle = "#30494a";
  ctx.lineWidth = curved ? 10 : 12;
  ctx.stroke();
  const g = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
  g.addColorStop(0, "#879e9a");
  g.addColorStop(0.24, "#edf5e8");
  g.addColorStop(0.52, "#91aaa4");
  g.addColorStop(0.74, "#eef4e8");
  g.addColorStop(1, "#7e9992");
  ctx.strokeStyle = g;
  ctx.lineWidth = curved ? 3.1 : 3.3;
  ctx.stroke();
  ctx.globalAlpha = 0.54;
  ctx.strokeStyle = "#f3f8eb";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y - 1.2);
  for (const [, point] of segments) ctx.lineTo(point.x, point.y - 1.2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const endpoint of [start, end]) {
    ctx.fillStyle = "#5a7470";
    ctx.beginPath();
    ctx.arc(endpoint.x, endpoint.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b8cac1";
    ctx.beginPath();
    ctx.arc(endpoint.x, endpoint.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.selectedId === object.id) drawRotationHandle(object);
  ctx.restore();
}

function drawPolygon(object) {
  const points = polygonFor(object);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  const fill = ctx.createLinearGradient(
    object.x - 90,
    object.y - 90,
    object.x + 90,
    object.y + 90,
  );
  fill.addColorStop(
    0,
    object.type === "prism" ? "rgba(130,215,202,.16)" : "rgba(113,197,195,.12)",
  );
  fill.addColorStop(
    0.5,
    object.type === "prism" ? "rgba(95,180,182,.08)" : "rgba(121,209,197,.045)",
  );
  fill.addColorStop(1, "rgba(127,183,187,.13)");
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(157,216,204,.2)";
  ctx.lineWidth = 9;
  ctx.stroke();
  const edge = ctx.createLinearGradient(
    object.x - 90,
    object.y,
    object.x + 90,
    object.y,
  );
  edge.addColorStop(0, "#91c5b8");
  edge.addColorStop(0.35, "#d0ecda");
  edge.addColorStop(0.7, "#82b8bb");
  edge.addColorStop(1, "#acd9cb");
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.55;
  ctx.stroke();
  ctx.strokeStyle = "rgba(229,247,223,.18)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(points[0].x + 4, points[0].y + 5);
  ctx.lineTo(points[1].x + 4, points[1].y - 5);
  ctx.stroke();
  ctx.fillStyle = "rgba(221,245,225,.1)";
  ctx.beginPath();
  ctx.arc(object.x - 10, object.y - 10, 4, 0, Math.PI * 2);
  ctx.fill();
  if (state.selectedId === object.id) drawRotationHandle(object);
  ctx.restore();
}

function drawTube(object) {
  const radius = object.radius || 118;
  ctx.save();
  const fill = ctx.createRadialGradient(
    object.x - radius * 0.2,
    object.y - radius * 0.25,
    3,
    object.x,
    object.y,
    radius,
  );
  fill.addColorStop(0, "rgba(83,136,132,.07)");
  fill.addColorStop(0.82, "rgba(46,85,83,.07)");
  fill.addColorStop(1, "rgba(18,31,33,.72)");
  ctx.beginPath();
  ctx.arc(object.x, object.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "#263e3f";
  ctx.lineWidth = 15;
  ctx.stroke();
  const chrome = ctx.createLinearGradient(
    object.x - radius,
    object.y - radius,
    object.x + radius,
    object.y + radius,
  );
  chrome.addColorStop(0, "#7c9891");
  chrome.addColorStop(0.24, "#ebf2e4");
  chrome.addColorStop(0.49, "#78948d");
  chrome.addColorStop(0.72, "#d4e0d7");
  chrome.addColorStop(1, "#78928e");
  ctx.strokeStyle = chrome;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(236,246,228,.18)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(object.x, object.y, radius - 6, -0.1, Math.PI * 1.25);
  ctx.stroke();
  ctx.fillStyle = "rgba(187,220,203,.10)";
  ctx.beginPath();
  ctx.arc(object.x, object.y, 4, 0, Math.PI * 2);
  ctx.fill();
  if (state.selectedId === object.id) drawRotationHandle(object);
  ctx.restore();
}

function rotationHandleDistance(object) {
  if (object.type === "laser" || object.type === "white") return 38;
  if (object.type === "mirror") return (object.length || 150) / 2 + 24;
  if (object.type === "curved") return 100;
  if (object.type === "tube") return (object.radius || 118) + 20;
  if (object.type === "prism") return 103 * (object.scale || 1);
  return 112 * (object.scale || 1);
}

function getRotationHandle(object) {
  const angle = object.angle || 0;
  const distance = rotationHandleDistance(object);
  return {
    x: object.x + Math.cos(angle) * distance,
    y: object.y + Math.sin(angle) * distance,
  };
}

function drawRotationHandle(object) {
  const handle = getRotationHandle(object);
  ctx.save();
  ctx.setLineDash([2, 4]);
  ctx.strokeStyle = "rgba(211,239,141,.39)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(object.x, object.y);
  ctx.lineTo(handle.x, handle.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#192b2d";
  ctx.strokeStyle = "#d0ed7b";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(handle.x, handle.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e2f69d";
  ctx.beginPath();
  ctx.arc(handle.x, handle.y, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawObjects() {
  for (const object of state.objects) {
    if (object.type === "laser" || object.type === "white") drawSource(object);
    else if (object.type === "mirror" || object.type === "curved")
      drawMirror(object, object.type === "curved");
    else if (isGlass(object)) drawPolygon(object);
    else if (object.type === "tube") drawTube(object);
  }
}

function drawTimeRibbon() {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = '9px "DM Mono", monospace';
  ctx.fillStyle = "rgba(179,198,179,.56)";
  const ticks = Math.floor(WORLD.width / 100);
  for (let i = 0; i <= ticks; i++) {
    const x = i * 100;
    ctx.fillRect(x - 0.5, WORLD.height / 2 - 3, 1, 6);
    if (i > 0 && i < ticks) {
      ctx.fillStyle = "rgba(155,178,160,.48)";
      ctx.fillText(`${(i / 5).toFixed(1)}`, x, WORLD.height / 2 + 16);
    }
    ctx.fillStyle = "rgba(179,198,179,.56)";
  }
}

function draw() {
  if (!ctx) return;
  ctx.save();
  drawGrid();
  drawTimeRibbon();
  drawRays();
  drawObjects();
  ctx.restore();
  els.emptyHint.hidden = state.objects.some(
    (object) => object.type !== "laser" && object.type !== "white",
  );
}

function positionInWorld(event) {
  const rect = els.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * WORLD.width) / rect.width,
    y: ((event.clientY - rect.top) * WORLD.height) / rect.height,
  };
}

function distanceToSegment(point, a, b) {
  const ab = subtract(b, a);
  const amount = clamp(dot(subtract(point, a), ab) / (dot(ab, ab) || 1), 0, 1);
  return magnitude(subtract(point, add(a, scaleVector(ab, amount))));
}

function hitObject(object, point) {
  if (object.type === "laser" || object.type === "white")
    return magnitude(subtract(point, { x: object.x, y: object.y })) < 29;
  if (object.type === "mirror" || object.type === "curved")
    return mirrorSegments(object).some(
      ([a, b]) => distanceToSegment(point, a, b) < 12,
    );
  if (object.type === "tube") {
    const d = magnitude(subtract(point, { x: object.x, y: object.y }));
    return d <= (object.radius || 118) + 12 || d < 18;
  }
  return (
    pointInPolygon(point, polygonFor(object)) ||
    magnitude(subtract(point, { x: object.x, y: object.y })) < 36
  );
}

function topObjectAt(point) {
  for (let i = state.objects.length - 1; i >= 0; i--)
    if (hitObject(state.objects[i], point)) return state.objects[i];
  return null;
}

function setSelected(id) {
  state.selectedId = id;
  renderInspector();
  draw();
}

els.canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const point = positionInWorld(event);
  const selected = state.objects.find(
    (object) => object.id === state.selectedId,
  );
  if (
    selected &&
    magnitude(subtract(point, getRotationHandle(selected))) < 13
  ) {
    state.drag = {
      objectId: selected.id,
      mode: "rotate",
      start: point,
      changed: false,
    };
    els.canvas.setPointerCapture(event.pointerId);
    els.canvasHint.classList.add("is-hidden");
    return;
  }
  const object = topObjectAt(point);
  if (!object) {
    setSelected(null);
    return;
  }
  setSelected(object.id);
  state.drag = {
    objectId: object.id,
    mode: "move",
    start: point,
    offset: { x: object.x - point.x, y: object.y - point.y },
    changed: false,
  };
  els.canvas.setPointerCapture(event.pointerId);
  els.canvasHint.classList.add("is-hidden");
});

els.canvas.addEventListener("pointermove", (event) => {
  const point = positionInWorld(event);
  if (state.drag) {
    const object = state.objects.find(
      (entry) => entry.id === state.drag.objectId,
    );
    if (!object) return;
    if (
      !state.drag.changed &&
      magnitude(subtract(point, state.drag.start)) > 2
    ) {
      pushHistory();
      state.drag.changed = true;
    }
    if (state.drag.mode === "move") {
      object.x = clamp(point.x + state.drag.offset.x, 26, WORLD.width - 26);
      object.y = clamp(point.y + state.drag.offset.y, 26, WORLD.height - 26);
    } else {
      object.angle = Math.atan2(point.y - object.y, point.x - object.x);
    }
    retrace(false);
    renderInspector();
    updateCounts();
    return;
  }
  const selected = state.objects.find(
    (object) => object.id === state.selectedId,
  );
  const onHandle =
    selected && magnitude(subtract(point, getRotationHandle(selected))) < 13;
  const over = onHandle || topObjectAt(point);
  els.canvas.style.cursor = onHandle ? "grab" : over ? "move" : "crosshair";
});

function endDrag(event) {
  state.drag = null;
  if (els.canvas.hasPointerCapture?.(event.pointerId))
    els.canvas.releasePointerCapture(event.pointerId);
}
els.canvas.addEventListener("pointerup", endDrag);
els.canvas.addEventListener("pointercancel", endDrag);

function addElement(type) {
  const counts = state.objects.filter((object) => object.type === type).length;
  const anchor = {
    laser: { x: 180, y: 205 },
    white: { x: 170, y: 405 },
    mirror: { x: 530, y: 310 },
    curved: { x: 660, y: 305 },
    prism: { x: 548, y: 310 },
    slab: { x: 556, y: 390 },
    tube: { x: 665, y: 318 },
  }[type];
  const object = {
    id: `${type}-${Date.now()}-${counts}`,
    type,
    x: anchor.x + (counts % 3) * 24,
    y: anchor.y + Math.floor(counts / 3) * 31,
    angle: type === "mirror" ? Math.PI / 2 : type === "curved" ? Math.PI : 0,
  };
  if (type === "laser") {
    object.wavelength = 638;
    object.aperture = 10;
  }
  if (type === "white") object.aperture = 22;
  if (type === "mirror") object.length = 150;
  if (type === "curved") {
    object.curveRadius = 210;
    object.length = 164;
  }
  if (type === "prism") {
    object.scale = 1;
    object.material = "bk7";
  }
  if (type === "slab") {
    object.scale = 1;
    object.material = "bk7";
  }
  if (type === "tube") object.radius = 118;
  pushHistory();
  state.objects.push(object);
  state.selectedId = object.id;
  state.running = true;
  state.elapsedNs = 0;
  renderInspector();
  updatePlayState();
  updateCounts();
  retrace(false);
  showToast(`${typeInfo[type].name} added · drag to place`);
}

function iconSvg(type) {
  const paths = {
    laser:
      '<path d="M3 10h7m0 0 6-5m-6 5 6 5"/><circle cx="10" cy="10" r="1.7"/>',
    white:
      '<path d="M3 10h7m0 0 6-5m-6 5 6 5"/><circle cx="10" cy="10" r="1.7"/><path d="m13 6 2-1m-2 5h3m-3 4 2 1"/>',
    mirror: '<path d="M5 15 14 5"/><path d="m4 13 3 3"/>',
    curved: '<path d="M13 3c-7 3-7 11 0 14"/><path d="m11 4 2-1"/>',
    prism: '<path d="m3 15 5-10 8 10H3Z"/>',
    slab: '<rect x="4" y="4" width="12" height="12" rx="1.5"/><path d="M8 5v10m4-10v10"/>',
    tube: '<circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="4.5"/>',
  };
  return `<svg viewBox="0 0 20 20" aria-hidden="true">${paths[type]}</svg>`;
}

function sliderMarkup(
  property,
  label,
  min,
  max,
  step,
  value,
  left,
  right,
  format,
) {
  const fraction = ((Number(value) - min) / (max - min)) * 100;
  return `<div class="control-row">
    <div class="control-labels"><label for="range-${property}">${label}</label><span class="control-value" id="value-${property}">${format(value)}</span></div>
    <input class="control-range" id="range-${property}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-property="${property}" style="--progress:${fraction}%" />
    <div class="range-ends"><span>${left}</span><span>${right}</span></div>
  </div>`;
}

function selectMarkup(property, label, value, options) {
  return `<div class="control-row"><div class="control-labels"><label for="select-${property}">${label}</label></div>
  <div class="control-select-wrap"><select class="control-select" id="select-${property}" data-property="${property}">${options.map(([v, name]) => `<option value="${v}" ${value === v ? "selected" : ""}>${name}</option>`).join("")}</select><svg viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></div></div>`;
}

function renderInspector() {
  const object = state.objects.find((entry) => entry.id === state.selectedId);
  if (!object) {
    els.inspector.innerHTML = `<div class="empty-inspector"><span class="empty-orbit">✳</span><b>Choose something to explore</b><p>Select a source or optical element on the bench.</p></div>`;
    els.info.textContent =
      "Add an optical element or select a source on the bench to see its properties.";
    return;
  }
  const info = typeInfo[object.type];
  let controls = "";
  const isSource = object.type === "laser" || object.type === "white";
  const orientationLabel = isSource
    ? "Beam angle"
    : object.type === "mirror" || object.type === "curved"
      ? "Surface angle"
      : "Rotation";
  controls += sliderMarkup(
    "angle",
    orientationLabel,
    0,
    360,
    1,
    Math.round(degrees(object.angle || 0)),
    "0°",
    "360°",
    (v) => `${Math.round(Number(v))}°`,
  );
  if (object.type === "laser") {
    controls += sliderMarkup(
      "wavelength",
      "Wavelength",
      380,
      700,
      1,
      object.wavelength || 638,
      "380 nm · violet",
      "700 nm · red",
      (v) => `${Math.round(Number(v))} nm`,
    );
    controls += sliderMarkup(
      "aperture",
      "Beam width",
      2,
      28,
      1,
      object.aperture || 10,
      "Fine",
      "Wide",
      (v) => `${Math.round(Number(v))} px`,
    );
  }
  if (object.type === "white")
    controls += sliderMarkup(
      "aperture",
      "Beam aperture",
      4,
      38,
      1,
      object.aperture || 22,
      "Narrow",
      "Wide",
      (v) => `${Math.round(Number(v))} px`,
    );
  if (object.type === "prism" || object.type === "slab") {
    controls += sliderMarkup(
      "scale",
      "Element size",
      0.65,
      1.45,
      0.01,
      object.scale || 1,
      "Small",
      "Large",
      (v) => `${Math.round(Number(v) * 100)}%`,
    );
    controls += selectMarkup(
      "material",
      "Optical material",
      object.material || "bk7",
      Object.entries(materialData).map(([key, item]) => [key, item.name]),
    );
  }
  if (object.type === "mirror")
    controls += sliderMarkup(
      "length",
      "Mirror length",
      90,
      250,
      1,
      object.length || 150,
      "Short",
      "Long",
      (v) => `${Math.round(Number(v))} px`,
    );
  if (object.type === "curved")
    controls += sliderMarkup(
      "curveRadius",
      "Curve radius",
      110,
      400,
      1,
      object.curveRadius || 210,
      "Tighter",
      "Flatter",
      (v) => `${Math.round(Number(v))} px`,
    );
  if (object.type === "tube")
    controls += sliderMarkup(
      "radius",
      "Tube radius",
      72,
      190,
      1,
      object.radius || 118,
      "Small",
      "Large",
      (v) => `${Math.round(Number(v))} px`,
    );
  const position = `${((object.x * 2) / 1000).toFixed(2)} m, ${((object.y * 2) / 1000).toFixed(2)} m`;
  els.inspector.innerHTML = `<div class="object-card">
    <div class="object-title-row"><span class="object-badge">${iconSvg(info.icon)}</span><span class="object-title"><strong>${info.name}</strong><small>${info.subtitle}</small></span></div>
    <p class="object-summary">${info.summary}</p>
  </div>
  <section class="inspector-section"><h3 class="inspector-section-title">ELEMENT PROPERTIES <span class="section-value">${position}</span></h3>${controls}</section>
  <div class="inspector-actions"><button class="secondary-button" data-action="rotate-left"><svg viewBox="0 0 16 16"><path d="M4 5 1.5 7.5 4 10M2 7.5h6a4 4 0 1 1-3 6.6"/></svg> Rotate −15°</button><button class="secondary-button" data-action="rotate-right"><svg viewBox="0 0 16 16"><path d="m12 5 2.5 2.5L12 10m2-2.5H8a4 4 0 1 0 3 6.6"/></svg> +15°</button><button class="delete-button" data-action="delete" title="Remove element" aria-label="Remove element"><svg viewBox="0 0 16 16"><path d="M3 4h10M6 4V2.5h4V4m-5 0 .6 9h3.8l.6-9"/><path d="M7 6v5m2-5v5"/></svg></button></div>`;
  els.info.textContent =
    object.type === "prism" || object.type === "slab"
      ? `Current material: ${materialData[object.material || "bk7"].name}. Refractive index varies with wavelength.`
      : info.summary;
  els.inspector
    .querySelectorAll(".control-range")
    .forEach((input) =>
      input.addEventListener("pointerdown", () => pushHistory(), {
        once: true,
      }),
    );
}

function updateInspectorValue(property, value) {
  const field = document.querySelector(`#range-${property}`);
  const label = document.querySelector(`#value-${property}`);
  if (!field || !label) return;
  field.value = value;
  const min = Number(field.min),
    max = Number(field.max);
  field.style.setProperty(
    "--progress",
    `${((Number(value) - min) / (max - min)) * 100}%`,
  );
  const formats = {
    angle: (v) => `${Math.round(Number(v))}°`,
    wavelength: (v) => `${Math.round(Number(v))} nm`,
    aperture: (v) => `${Math.round(Number(v))} px`,
    scale: (v) => `${Math.round(Number(v) * 100)}%`,
    length: (v) => `${Math.round(Number(v))} px`,
    curveRadius: (v) => `${Math.round(Number(v))} px`,
    radius: (v) => `${Math.round(Number(v))} px`,
  };
  label.textContent = formats[property]?.(value) || value;
}

els.inspector.addEventListener("input", (event) => {
  const input = event.target.closest("[data-property]");
  if (!input || input.type !== "range") return;
  const object = state.objects.find((entry) => entry.id === state.selectedId);
  if (!object) return;
  const property = input.dataset.property;
  if (property === "angle") object.angle = radians(Number(input.value));
  else object[property] = Number(input.value);
  updateInspectorValue(property, input.value);
  retrace(false);
  updateCounts();
});

els.inspector.addEventListener("change", (event) => {
  const input = event.target.closest("[data-property]");
  if (!input || input.type === "range") return;
  const object = state.objects.find((entry) => entry.id === state.selectedId);
  if (!object) return;
  object[input.dataset.property] = input.value;
  renderInspector();
  retrace(false);
});

els.inspector.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const object = state.objects.find((entry) => entry.id === state.selectedId);
  if (!object) return;
  if (button.dataset.action === "delete") {
    pushHistory();
    state.objects = state.objects.filter((entry) => entry.id !== object.id);
    state.selectedId = state.objects.at(-1)?.id || null;
    renderInspector();
    updateCounts();
    retrace(false);
    showToast("Element removed");
    return;
  }
  pushHistory();
  object.angle +=
    button.dataset.action === "rotate-left" ? -Math.PI / 12 : Math.PI / 12;
  renderInspector();
  retrace(false);
});

function updateCounts() {
  const sources = state.objects.filter(
    (object) => object.type === "laser" || object.type === "white",
  ).length;
  const optics = state.objects.length - sources;
  const format = (n, label) => `${String(n).padStart(2, "0")} ${label}`;
  els.sceneCount.innerHTML = `${format(sources, "SOURCE")}${sources === 1 ? "" : "S"} <i>·</i> ${format(optics, "OPTIC")}${optics === 1 ? "" : "S"}`;
  els.emptyHint.hidden = optics > 0;
}

function updatePlayState() {
  els.play.classList.toggle("is-paused", !state.running);
  els.play.setAttribute(
    "aria-label",
    state.running ? "Pause simulation" : "Play simulation",
  );
  els.play.title = state.running ? "Pause simulation" : "Play simulation";
  els.runLabel.textContent = state.running
    ? "LIVE SIMULATION"
    : "SIMULATION PAUSED";
  document
    .querySelector(".live-dot")
    ?.classList.toggle("is-paused", !state.running);
}

function updateTimeDisplay() {
  const selectedUnit = Number(els.durationUnit.value);
  const shown = state.elapsedNs / selectedUnit;
  const decimals = shown >= 100 ? 1 : shown >= 10 ? 2 : shown >= 0.01 ? 3 : 6;
  const value = Number(shown.toFixed(decimals)).toString();
  els.time.textContent = value;
  els.timeUnit.textContent =
    els.durationUnit.options[els.durationUnit.selectedIndex].text;
  if (!state.scrubbing) els.timeRange.value = String(state.elapsedNs);
  const percent = `${(state.elapsedNs / state.maxNs) * 100}%`;
  els.timeRange.style.setProperty("--progress", percent);
  els.timeRange.setAttribute(
    "aria-valuetext",
    `${value} ${els.timeUnit.textContent}`,
  );
}

function updateDuration(preserveValue = false) {
  const unit = Number(els.durationUnit.value);
  const limitInUnit = 60e9 / unit;
  els.durationInput.max = String(limitInUnit);
  if (preserveValue)
    els.durationInput.value = String(
      Number((state.maxNs / unit).toPrecision(8)),
    );
  const requested = Number(els.durationInput.value);
  if (!Number.isFinite(requested) || requested <= 0) return;
  state.maxNs = clamp(requested * unit, 0.01, 60e9);
  if (requested * unit > 60e9) {
    els.durationInput.value = String(limitInUnit);
    showToast("Timeline is capped at 60 seconds");
  }
  state.elapsedNs = Math.min(state.elapsedNs, state.maxNs);
  els.timeRange.max = String(state.maxNs);
  els.timeRange.step = String(Math.max(state.maxNs / 2400, 0.0001));
  updateTimeDisplay();
  draw();
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  state.toastTimer = setTimeout(
    () => els.toast.classList.remove("is-visible"),
    1700,
  );
}

function animate(now) {
  const dt = Math.min((now - state.lastFrame) / 1000, 0.05);
  state.lastFrame = now;
  if (state.running && !state.scrubbing) {
    // For macroscopic windows the multiplier follows real elapsed time. Tiny
    // windows use an optical microscope playback scale so nanoseconds remain visible.
    const clockRateNsPerSecond = state.maxNs >= 1e8 ? 1e9 : state.maxNs / 2.67;
    state.elapsedNs = Math.min(
      state.maxNs,
      state.elapsedNs + dt * clockRateNsPerSecond,
    );
    if (state.elapsedNs >= state.maxNs) {
      state.running = false;
      updatePlayState();
    }
    updateTimeDisplay();
    draw();
  }
  requestAnimationFrame(animate);
}

els.play.addEventListener("click", () => {
  if (!state.running && state.elapsedNs >= state.maxNs) state.elapsedNs = 0;
  state.running = !state.running;
  updatePlayState();
  updateTimeDisplay();
});
els.restart.addEventListener("click", () => {
  state.elapsedNs = 0;
  state.running = true;
  updatePlayState();
  updateTimeDisplay();
  draw();
});
els.timeRange.addEventListener("pointerdown", () => {
  state.scrubbing = true;
  state.running = false;
  updatePlayState();
});
els.timeRange.addEventListener("input", () => {
  state.elapsedNs = Number(els.timeRange.value);
  updateTimeDisplay();
  draw();
});
els.timeRange.addEventListener("change", () => {
  state.scrubbing = false;
  updateTimeDisplay();
});
els.timeRange.addEventListener("pointerup", () => {
  state.scrubbing = false;
});
els.speed.addEventListener("change", () => {
  state.lightSpeedMps = Number(els.speed.value);
  state.elapsedNs = 0;
  state.running = true;
  updatePlayState();
  updateTimeDisplay();
  draw();
  showToast(
    state.lightSpeedMps === 299792458
      ? "Real c · crosses 2 m in 6.67 ns"
      : `Simulated c · ${state.lightSpeedMps} m/s`,
  );
});
els.durationInput.addEventListener("change", () => updateDuration(false));
els.durationInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    updateDuration(false);
    els.durationInput.blur();
  }
});
els.durationUnit.addEventListener("change", () => updateDuration(true));
els.preset.addEventListener("change", () => applyPreset(els.preset.value));

document
  .querySelectorAll("[data-add]")
  .forEach((button) =>
    button.addEventListener("click", () => addElement(button.dataset.add)),
  );
els.undo.addEventListener("click", () => restoreHistory(-1));
els.redo.addEventListener("click", () => restoreHistory(1));
document
  .querySelector("#clear-selection")
  .addEventListener("click", () => setSelected(null));
document
  .querySelector("#reset-view-button")
  .addEventListener("click", () => applyPreset(els.preset.value));
document.querySelector("#center-button").addEventListener("click", () => {
  state.grid = !state.grid;
  draw();
  showToast(state.grid ? "Bench grid shown" : "Bench grid hidden");
});

document
  .querySelector("#help-button")
  .addEventListener("click", () =>
    document.querySelector("#help-dialog").showModal(),
  );
document.querySelector("#help-dialog").addEventListener("click", (event) => {
  const dialog = event.currentTarget;
  const box = dialog.getBoundingClientRect();
  if (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  )
    dialog.close();
});

window.addEventListener("keydown", (event) => {
  const active = document.activeElement;
  const editing =
    active &&
    ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(active.tagName);
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    restoreHistory(event.shiftKey ? 1 : -1);
    return;
  }
  if (editing) return;
  const selected = state.objects.find(
    (object) => object.id === state.selectedId,
  );
  if ((event.key === "Delete" || event.key === "Backspace") && selected) {
    event.preventDefault();
    pushHistory();
    state.objects = state.objects.filter((entry) => entry.id !== selected.id);
    state.selectedId = state.objects.at(-1)?.id || null;
    renderInspector();
    updateCounts();
    retrace(false);
    return;
  }
  if (
    selected &&
    (event.key.toLowerCase() === "q" || event.key.toLowerCase() === "e")
  ) {
    pushHistory();
    selected.angle +=
      event.key.toLowerCase() === "q" ? -Math.PI / 36 : Math.PI / 36;
    renderInspector();
    retrace(false);
  }
  if (event.code === "Space") {
    event.preventDefault();
    state.running = !state.running;
    updatePlayState();
  }
  if (event.key === "Escape" && state.selectedId) setSelected(null);
});

window.addEventListener("resize", resizeCanvas);
if ("ResizeObserver" in window)
  new ResizeObserver(resizeCanvas).observe(els.canvasWrap);

applyPreset("spectrum", false);
state.history = [copy(state.objects)];
state.historyIndex = 0;
updateHistoryButtons();
updateDuration(true);
resizeCanvas();
requestAnimationFrame(animate);
