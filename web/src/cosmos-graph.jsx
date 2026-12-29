import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildFocusNeighborhood, projectTo2D, starRadius } from './graph-model.mjs';

const COLORS = {
  outbound: 0xefc975,
  inbound: 0x6fd1b4,
  cluster: 0x9c8862,
  concept: 0x6fd1b4,
  sutta: 0xc4a4f4,
  selected: 0xfff5d4,
};

function createGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,244,214,0.68)');
  g.addColorStop(0.52, 'rgba(235,198,118,0.22)');
  g.addColorStop(1, 'rgba(235,198,118,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function Cosmos2D({
  core,
  filteredIds,
  selectedEssayId,
  onSelectEssay,
  onSelectConcept,
  onSelectSutta,
  onSelectSection,
  showSectionLabels,
  leftInset = 0,
  rightInset = 0,
}) {
  const [zoom, setZoom] = useState(1.08);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [yaw, setYaw] = useState(0.45);
  const [hover, setHover] = useState(null);
  const dragRef = useRef(null);

  const width = 1280;
  const height = 780;

  const maxPr = useMemo(
    () => Math.max(...(core?.essays?.map((e) => e.pagerank) || [0.005])),
    [core]
  );

  const neighborhood = useMemo(
    () => buildFocusNeighborhood(core, selectedEssayId, filteredIds),
    [core, selectedEssayId, filteredIds]
  );

  const projectedEssays = useMemo(() => {
    if (!core) return { list: [], map: new Map() };
    const map = new Map();
    const list = core.essays.map((e) => {
      const p = projectTo2D(e.pos, width, height, yaw, 0.28);
      const item = { essay: e, ...p };
      map.set(e.id, item);
      return item;
    });
    list.sort((a, b) => a.depth - b.depth);
    return { list, map };
  }, [core, yaw]);

  const projectedSections = useMemo(() => {
    if (!core) return [];
    return core.sections.map((s) => ({
      section: s,
      ...projectTo2D(s.center, width, height, yaw, 0.28),
    }));
  }, [core, yaw]);

  const projectedSatellites = useMemo(
    () =>
      neighborhood.satellites.map((sat) => ({
        sat,
        ...projectTo2D(sat.pos, width, height, yaw, 0.28),
      })),
    [neighborhood.satellites, yaw]
  );

  const selectedProj = selectedEssayId ? projectedEssays.map.get(selectedEssayId) : null;
  const isFiltering = filteredIds && core && filteredIds.size < core.essays.length;

  // Gentle horizontal shift when side drawers are open
  const drawerShiftX = (leftInset - rightInset) * 0.32;

  function onPointerDown(e) {
    if (e.target.closest('[data-interactive="true"]')) return;
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  }
  function onPointerMove(e) {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.px + (e.clientX - dragRef.current.x) / zoom,
      y: dragRef.current.py + (e.clientY - dragRef.current.y) / zoom,
    });
  }
  function onPointerUp() {
    dragRef.current = null;
  }

  return (
    <div className="cosmos-stage-2d">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className="cosmos-svg"
        role="img"
        aria-label="Interactive 2D PureDhamma Cosmos constellation map"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          <radialGradient id="cosmosBg2d" cx="50%" cy="46%" r="64%">
            <stop offset="0%" stopColor="#2a2016" />
            <stop offset="52%" stopColor="#120f0c" />
            <stop offset="100%" stopColor="#080706" />
          </radialGradient>
          <filter id="starGlow2d" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect width={width} height={height} fill="url(#cosmosBg2d)" />

        <g
          transform={`translate(${width / 2 + drawerShiftX + pan.x * zoom}, ${height / 2 + pan.y * zoom}) scale(${zoom}) translate(${-width / 2}, ${-height / 2})`}
        >
          {/* Golden armillary rings */}
          <ellipse cx={width / 2} cy={height / 2} rx={440} ry={220} fill="none" stroke="#d4af3722" strokeWidth="1.1" />
          <ellipse cx={width / 2} cy={height / 2} rx={320} ry={300} fill="none" stroke="#d4af3716" strokeWidth="1" transform={`rotate(-22 ${width / 2} ${height / 2})`} />
          <ellipse cx={width / 2} cy={height / 2} rx={520} ry={280} fill="none" stroke="#73c4b014" strokeWidth="0.9" strokeDasharray="4 6" transform={`rotate(14 ${width / 2} ${height / 2})`} />

          {/* Edges */}
          {neighborhood.activeEdges.map((edge, idx) => {
            const a = projectedEssays.map.get(edge.source);
            const b = projectedEssays.map.get(edge.target);
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2 - 28;
            const stroke =
              edge.kind === 'outbound'
                ? '#efc975'
                : edge.kind === 'inbound'
                ? '#6fd1b4'
                : '#b89f6d';
            const opacity = edge.kind === 'cluster' ? 0.24 : 0.72;
            return (
              <path
                key={`${edge.source}-${edge.target}-${idx}`}
                d={`M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`}
                fill="none"
                stroke={stroke}
                strokeWidth={edge.kind === 'cluster' ? 0.9 : 1.5}
                strokeOpacity={opacity}
              />
            );
          })}

          {/* Satellite spokes */}
          {selectedProj &&
            projectedSatellites.map(({ sat, x, y }) => (
              <line
                key={`spoke-${sat.id}`}
                x1={selectedProj.x}
                y1={selectedProj.y}
                x2={x}
                y2={y}
                stroke={sat.kind === 'concept' ? '#6fd1b4' : '#c4a4f4'}
                strokeOpacity={0.58}
                strokeWidth={1.15}
                strokeDasharray="3 3"
              />
            ))}

          {/* Essay stars */}
          {projectedEssays.list.map(({ essay, x, y, persp }) => {
            const sec = core.sectionById.get(essay.section_id);
            const isSelected = essay.id === selectedEssayId;
            const isNeighbor =
              neighborhood.outboundIds.has(essay.id) || neighborhood.inboundIds.has(essay.id);
            const isMatched = !isFiltering || filteredIds.has(essay.id);
            const dimmed =
              (selectedEssayId && !isSelected && !isNeighbor && (!isFiltering || !isMatched)) ||
              (isFiltering && !isMatched && !isSelected);
            const r = starRadius(essay, maxPr) * 19 * persp * (isSelected ? 1.95 : isNeighbor ? 1.3 : 1);
            return (
              <circle
                key={essay.id}
                data-interactive="true"
                cx={x}
                cy={y}
                r={Math.max(2.4, Math.min(12, r))}
                fill={isSelected ? '#fff5d4' : sec?.color || '#d4af37'}
                fillOpacity={isSelected ? 1 : dimmed ? 0.15 : isNeighbor ? 0.96 : 0.84}
                stroke={isSelected ? '#efc975' : isNeighbor ? '#ffffffaa' : 'none'}
                strokeWidth={isSelected ? 2.5 : 0.9}
                filter={isSelected ? 'url(#starGlow2d)' : undefined}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover({ kind: 'essay', label: essay.title, sub: sec?.name })}
                onMouseLeave={() => setHover(null)}
                onClick={() => onSelectEssay?.(essay.id)}
              />
            );
          })}

          {/* Selected essay orbital ring + caption */}
          {selectedProj && (
            <g style={{ pointerEvents: 'none' }}>
              <circle
                cx={selectedProj.x}
                cy={selectedProj.y}
                r={58}
                fill="none"
                stroke="#f5df9f"
                strokeOpacity={0.32}
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              <text
                x={selectedProj.x}
                y={selectedProj.y + 24}
                textAnchor="middle"
                fontFamily="Cormorant Garamond, Georgia, serif"
                fontSize={15}
                fontWeight={700}
                fill="#f5df9f"
                style={{ textShadow: '0 2px 6px #000, 0 0 12px #000' }}
              >
                {selectedProj.essay.title.length > 46
                  ? selectedProj.essay.title.slice(0, 44) + '…'
                  : selectedProj.essay.title}
              </text>
            </g>
          )}

          {/* Orbital concept & sutta satellites */}
          {projectedSatellites.map(({ sat, x, y }) => (
            <g
              key={sat.id}
              data-interactive="true"
              transform={`translate(${x}, ${y})`}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover({ kind: sat.kind, label: sat.label, sub: sat.sublabel })}
              onMouseLeave={() => setHover(null)}
              onClick={() =>
                sat.kind === 'concept'
                  ? onSelectConcept?.(sat.refId)
                  : onSelectSutta?.(sat.refId)
              }
            >
              <circle
                r={sat.kind === 'concept' ? 6 : 5.5}
                fill={sat.kind === 'concept' ? '#6fd1b4' : '#c4a4f4'}
                stroke="#0b0a08"
                strokeWidth={1.5}
              />
              <text
                y={-10}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill={sat.kind === 'concept' ? '#c2f7e6' : '#ebd9ff'}
                style={{ pointerEvents: 'none', textShadow: '0 1px 4px #000' }}
              >
                {sat.label}
              </text>
            </g>
          ))}

          {/* Topic cluster labels (collision-filtered inside visible sky) */}
          {showSectionLabels &&
            (() => {
              const placed = [];
              if (selectedProj) {
                placed.push({
                  l: selectedProj.x - 130,
                  r: selectedProj.x + 130,
                  t: selectedProj.y - 16,
                  b: selectedProj.y + 34,
                });
              }
              for (const { x, y, sat } of projectedSatellites) {
                const hw = Math.max(38, sat.label.length * 4.2);
                placed.push({ l: x - hw, r: x + hw, t: y - 22, b: y + 10 });
              }
              const minX = 64 + leftInset * 0.7;
              const maxX = width - 64 - rightInset * 0.7;
              return projectedSections
                .filter(({ section }) => section.count >= 14)
                .map(({ section, x, y }) => {
                  const sx = x + drawerShiftX;
                  if (sx < minX || sx > maxX || y < 86 || y > height - 70) return null;
                  const hw = Math.max(58, section.name.length * 3.8);
                  const box = { l: x - hw, r: x + hw, t: y - 12, b: y + 12 };
                  if (placed.some((b) => !(box.r + 8 < b.l || box.l - 8 > b.r || box.b + 6 < b.t || box.t - 6 > b.b))) {
                    return null;
                  }
                  placed.push(box);
                  return (
                    <g
                      key={section.id}
                      data-interactive="true"
                      transform={`translate(${x}, ${y})`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onSelectSection?.(section.id)}
                    >
                      <text
                        textAnchor="middle"
                        fontSize={11.5}
                        fontWeight={600}
                        fill={section.color}
                        fillOpacity={0.92}
                        style={{ textShadow: '0 1px 5px #000, 0 0 10px #000' }}
                      >
                        {section.name}
                      </text>
                    </g>
                  );
                });
            })()}
        </g>
      </svg>

      <div className="cosmos-hud-bottom" style={{ left: leftInset ? `${leftInset + 16}px` : '16px', right: rightInset ? `${rightInset + 16}px` : '16px' }}>
        <div className="cosmos-hover-pill" aria-live="polite">
          {hover ? (
            <>
              <span className={`pill-dot ${hover.kind}`} />
              <strong>{hover.label}</strong>
              {hover.sub && <small>· {hover.sub}</small>}
            </>
          ) : (
            <span className="muted">2D Constellation Map · Drag to pan · Click any star, concept, or Sutta</span>
          )}
        </div>
        <div className="cosmos-camera-bar">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} aria-label="Zoom out">−</button>
          <span className="zoom-readout">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.2).toFixed(2)))} aria-label="Zoom in">+</button>
          <span className="hud-sep" aria-hidden="true">|</span>
          <button type="button" onClick={() => setYaw((y) => y + 0.45)} aria-label="Rotate map">↻</button>
          <button type="button" onClick={() => { setZoom(1.08); setPan({ x: 0, y: 0 }); setYaw(0.45); }}>Reset Orbit</button>
        </div>
      </div>
    </div>
  );
}

export default function CosmosGraph({
  core,
  filteredEssays,
  selectedEssayId,
  onSelectEssay,
  onSelectConcept,
  onSelectSutta,
  onSelectSection,
  mode,
  showLabels,
  leftInset = 0,
  rightInset = 0,
}) {
  const containerRef = useRef(null);
  const overlayRef = useRef(null);
  const sceneApiRef = useRef(null);
  const callbacksRef = useRef({ onSelectEssay, onSelectConcept, onSelectSutta, onSelectSection });
  callbacksRef.current = { onSelectEssay, onSelectConcept, onSelectSutta, onSelectSection };
  const insetsRef = useRef({ left: leftInset, right: rightInset });
  insetsRef.current = { left: leftInset, right: rightInset };

  const [webglFailed, setWebglFailed] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoomPct, setZoomPct] = useState(100);
  const [hoverInfo, setHoverInfo] = useState(null);

  const filteredIds = useMemo(
    () => new Set((filteredEssays || []).map((e) => e.id)),
    [filteredEssays]
  );

  const neighborhood = useMemo(
    () => buildFocusNeighborhood(core, selectedEssayId, filteredIds),
    [core, selectedEssayId, filteredIds]
  );

  const effectiveMode = webglFailed ? '2d' : mode;

  // Initialize full-viewport Three.js Golden Armillary Observatory
  useEffect(() => {
    if (effectiveMode !== '3d' || !core || !containerRef.current) return;
    const host = containerRef.current;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 240);
    const glowTex = createGlowTexture();

    // Multi-tier Golden Dhamma Armillary rings + degree ticks
    const armillaryGroup = new THREE.Group();
    scene.add(armillaryGroup);
    const disposables = [];

    const ringSpecs = [
      { r: 12.2, tube: 0.022, color: 0xd4af37, opacity: 0.14, rot: [Math.PI / 2, 0, 0] },
      { r: 14.8, tube: 0.02, color: 0xd4af37, opacity: 0.1, rot: [Math.PI / 2 + 0.42, 0.35, 0.65] },
      { r: 17.6, tube: 0.018, color: 0x73c4b0, opacity: 0.08, rot: [Math.PI / 2 - 0.52, -0.4, 0.25] },
      { r: 9.2, tube: 0.015, color: 0xe6be6c, opacity: 0.08, rot: [0.22, 0.7, 0.1] },
    ];
    for (const spec of ringSpecs) {
      const geo = new THREE.TorusGeometry(spec.r, spec.tube, 8, 160);
      const mat = new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: spec.opacity });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(...spec.rot);
      armillaryGroup.add(mesh);
      disposables.push(geo, mat);
    }

    // Fine equatorial degree tick dots
    const tickPts = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      tickPts.push(Math.cos(a) * 12.2, 0, Math.sin(a) * 12.2);
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
    const tickMat = new THREE.PointsMaterial({ color: 0xf4dc9e, size: 0.09, transparent: true, opacity: 0.35 });
    armillaryGroup.add(new THREE.Points(tickGeo, tickMat));
    disposables.push(tickGeo, tickMat);

    // Two-layer deep starfield dust
    const dustGeo = new THREE.BufferGeometry();
    const dustPts = [];
    for (let i = 0; i < 600; i++) {
      const a = i * 2.399963229728653;
      const r = 19 + (i % 67) * 0.55;
      dustPts.push(Math.cos(a) * r, (((i * 31) % 79) - 39) * 0.62, Math.sin(a) * r);
    }
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPts, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xdec896, size: 0.085, transparent: true, opacity: 0.36 });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);
    disposables.push(dustGeo, dustMat);

    // Luminous topic-cluster core halos
    if (glowTex) {
      for (const sec of core.sections) {
        if (sec.count < 10) continue;
        const sMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: new THREE.Color(sec.color),
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(sMat);
        sprite.position.set(...sec.center);
        const sz = 2.6 + Math.sqrt(sec.count) * 0.38;
        sprite.scale.set(sz, sz, 1);
        scene.add(sprite);
        disposables.push(sMat);
      }
    }

    // InstancedMesh for all 855 essay stars (single draw call)
    const maxPr = Math.max(...core.essays.map((e) => e.pagerank), 0.005);
    const starGeo = new THREE.SphereGeometry(1, 16, 16);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starMesh = new THREE.InstancedMesh(starGeo, starMat, core.essays.length);
    starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    disposables.push(starGeo, starMat);

    const dummy = new THREE.Object3D();
    const baseColors = [];

    core.essays.forEach((e, idx) => {
      const sec = core.sectionById.get(e.section_id);
      const c = new THREE.Color(sec?.color || '#d4af37');
      baseColors.push(c);
      const r = starRadius(e, maxPr);
      dummy.position.set(e.pos[0], e.pos[1], e.pos[2]);
      dummy.scale.setScalar(r);
      dummy.updateMatrix();
      starMesh.setMatrixAt(idx, dummy.matrix);
      starMesh.setColorAt(idx, c);
    });
    starMesh.instanceMatrix.needsUpdate = true;
    if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;
    scene.add(starMesh);

    // Radiant selection halo + hover halo sprites
    let selectionHalo = null;
    let hoverHalo = null;
    if (glowTex) {
      const selHaloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffe8a3,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      selectionHalo = new THREE.Sprite(selHaloMat);
      selectionHalo.visible = false;
      scene.add(selectionHalo);
      disposables.push(selHaloMat);

      const hovHaloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      hoverHalo = new THREE.Sprite(hovHaloMat);
      hoverHalo.visible = false;
      scene.add(hoverHalo);
      disposables.push(hovHaloMat);
    }

    // Dynamic layers: curved citation arcs + flowing light sparks + orbital satellites
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    const satelliteMeshes = [];
    let flowCurves = []; // { curve: QuadraticBezierCurve3, color: Color, phase: number }
    let flowPoints = null;

    // Camera orbit state
    const orbit = {
      yaw: 0.45,
      pitch: 0.32,
      distance: 27,
      target: new THREE.Vector3(0, 0, 0),
      goalTarget: new THREE.Vector3(0, 0, 0),
      goalDistance: 27,
      autoRotate: !reducedMotion,
      dragging: false,
      moved: false,
      lastX: 0,
      lastY: 0,
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredIdx = -1;
    let hoveredSat = null;
    let animId = 0;
    let clock = 0;

    function applyCameraViewOffset(w, h) {
      // Shift frustum center into the unobstructed sky between open side drawers
      const { left, right } = insetsRef.current;
      const shiftX = (right - left) * 0.44;
      if (Math.abs(shiftX) > 2 && w > 640) {
        camera.setViewOffset(w, h, shiftX, 0, w, h);
      } else {
        camera.clearViewOffset();
      }
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function updateCamera() {
      orbit.target.lerp(orbit.goalTarget, 0.085);
      orbit.distance += (orbit.goalDistance - orbit.distance) * 0.085;
      const cp = Math.cos(orbit.pitch);
      const sp = Math.sin(orbit.pitch);
      camera.position.set(
        orbit.target.x + orbit.distance * cp * Math.sin(orbit.yaw),
        orbit.target.y + orbit.distance * sp,
        orbit.target.z + orbit.distance * cp * Math.cos(orbit.yaw)
      );
      camera.lookAt(orbit.target);
    }

    function updateProjectedLabels() {
      const ov = overlayRef.current;
      if (!ov) return;
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;

      const { left, right } = insetsRef.current;
      const minX = left + 82;
      const maxX = w - right - 82;
      const minY = 92;
      const maxY = h - 82;

      const v = new THREE.Vector3();
      const placed = [];

      for (const el of ov.children) {
        const px = Number(el.dataset.x);
        const py = Number(el.dataset.y);
        const pz = Number(el.dataset.z);
        v.set(px, py, pz).project(camera);
        if (v.z < -1 || v.z > 1) {
          el.style.display = 'none';
          continue;
        }
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        if (sx < minX || sx > maxX || sy < minY || sy > maxY) {
          el.style.display = 'none';
          continue;
        }
        const isSel = el.classList.contains('selected');
        const halfW = Math.min(138, Math.max(46, (el.textContent?.length || 8) * 3.9 + 12));
        const yOff = isSel ? 24 : -20;
        const box = { l: sx - halfW, r: sx + halfW, t: sy + yOff - 14, b: sy + yOff + 14 };

        if (!isSel && placed.some((b) => !(box.r + 8 < b.l || box.l - 8 > b.r || box.b + 6 < b.t || box.t - 6 > b.b))) {
          el.style.display = 'none';
          continue;
        }
        placed.push(box);
        el.style.display = 'inline-flex';
        el.style.transform = isSel
          ? `translate(-50%, 62%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`
          : `translate(-50%, -120%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      }
    }

    function pickAt(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(pointer, camera);

      if (satelliteMeshes.length) {
        const satHits = raycaster.intersectObjects(satelliteMeshes, false);
        if (satHits.length) return { type: 'sat', sat: satHits[0].object.userData.sat };
      }

      const hits = raycaster.intersectObject(starMesh, false);
      if (hits.length && typeof hits[0].instanceId === 'number') {
        return { type: 'essay', idx: hits[0].instanceId };
      }
      return null;
    }

    const onDown = (e) => {
      if (e.target !== renderer.domElement) return;
      orbit.dragging = true;
      orbit.moved = false;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
    };
    const onMove = (e) => {
      if (orbit.dragging) {
        const dx = e.clientX - orbit.lastX;
        const dy = e.clientY - orbit.lastY;
        if (Math.abs(dx) + Math.abs(dy) > 2) orbit.moved = true;
        orbit.yaw -= dx * 0.006;
        orbit.pitch = Math.max(-1.25, Math.min(1.25, orbit.pitch + dy * 0.006));
        orbit.lastX = e.clientX;
        orbit.lastY = e.clientY;
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      if (e.target !== renderer.domElement) return;
      const hit = pickAt(e.clientX, e.clientY);
      if (hit?.type === 'sat') {
        hoveredIdx = -1;
        hoveredSat = hit.sat;
        if (hoverHalo) {
          hoverHalo.position.set(...hit.sat.pos);
          hoverHalo.scale.set(1.5, 1.5, 1);
          hoverHalo.visible = true;
        }
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({ kind: hit.sat.kind, label: hit.sat.label, sub: hit.sat.sublabel });
      } else if (hit?.type === 'essay') {
        hoveredSat = null;
        if (hit.idx !== hoveredIdx) {
          hoveredIdx = hit.idx;
          const essay = core.essays[hit.idx];
          const sec = core.sectionById.get(essay.section_id);
          if (hoverHalo) {
            hoverHalo.position.set(...essay.pos);
            hoverHalo.scale.set(1.9, 1.9, 1);
            hoverHalo.visible = true;
          }
          setHoverInfo({ kind: 'essay', label: essay.title, sub: sec?.name });
        }
        renderer.domElement.style.cursor = 'pointer';
      } else {
        if (hoveredIdx !== -1 || hoveredSat) {
          hoveredIdx = -1;
          hoveredSat = null;
          if (hoverHalo) hoverHalo.visible = false;
          setHoverInfo(null);
        }
        renderer.domElement.style.cursor = 'grab';
      }
    };
    const onUp = (e) => {
      if (!orbit.dragging) return;
      const wasMoved = orbit.moved;
      orbit.dragging = false;
      renderer.domElement.style.cursor = 'grab';
      if (!wasMoved) {
        const hit = pickAt(e.clientX, e.clientY);
        if (hit?.type === 'essay') {
          callbacksRef.current.onSelectEssay?.(core.essays[hit.idx].id);
        } else if (hit?.type === 'sat') {
          if (hit.sat.kind === 'concept') callbacksRef.current.onSelectConcept?.(hit.sat.refId);
          else callbacksRef.current.onSelectSutta?.(hit.sat.refId);
        }
      }
    };
    const onWheel = (e) => {
      e.preventDefault();
      orbit.goalDistance = Math.max(8, Math.min(48, orbit.goalDistance + (e.deltaY > 0 ? 2.4 : -2.4)));
      setZoomPct(Math.round((27 / orbit.goalDistance) * 100));
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      applyCameraViewOffset(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const api = {
      orbit,
      updateInsets() {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (w && h) applyCameraViewOffset(w, h);
      },
      syncVisuals(selId, filtSet, neigh) {
        const isFiltering = filtSet && filtSet.size < core.essays.length;
        const dimColor = new THREE.Color('#201b15');
        const selColor = new THREE.Color(COLORS.selected);
        const tempColor = new THREE.Color();

        core.essays.forEach((e, idx) => {
          const isSel = e.id === selId;
          const isNeighbor = neigh.outboundIds.has(e.id) || neigh.inboundIds.has(e.id);
          const isMatched = !isFiltering || filtSet.has(e.id);
          const dimmed =
            (isFiltering && !isMatched && !isSel) || (selId && !isSel && !isNeighbor && !isFiltering);

          const baseR = starRadius(e, maxPr);
          const scale = isSel ? baseR * 2.3 : isNeighbor ? baseR * 1.48 : dimmed ? baseR * 0.62 : baseR;
          dummy.position.set(e.pos[0], e.pos[1], e.pos[2]);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          starMesh.setMatrixAt(idx, dummy.matrix);

          if (isSel) {
            starMesh.setColorAt(idx, selColor);
          } else if (dimmed) {
            tempColor.copy(baseColors[idx]).lerp(dimColor, 0.82);
            starMesh.setColorAt(idx, tempColor);
          } else {
            starMesh.setColorAt(idx, baseColors[idx]);
          }
        });
        starMesh.instanceMatrix.needsUpdate = true;
        if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;

        if (selectionHalo) {
          if (selId && core.essayById.has(selId)) {
            const p = core.essayById.get(selId).pos;
            selectionHalo.position.set(p[0], p[1], p[2]);
            selectionHalo.scale.set(2.9, 2.9, 1);
            selectionHalo.visible = true;
          } else {
            selectionHalo.visible = false;
          }
        }

        // Clear previous dynamic edges, flow particles, and satellites
        while (dynamicGroup.children.length) {
          const child = dynamicGroup.children.pop();
          child.geometry?.dispose();
          child.material?.dispose();
        }
        satelliteMeshes.length = 0;
        flowCurves = [];
        flowPoints = null;

        // Curved citation arcs grouped by kind + animated flowing sparks
        const byKind = { outbound: [], inbound: [], cluster: [] };
        for (const edge of neigh.activeEdges) {
          const a = core.essayById.get(edge.source);
          const b = core.essayById.get(edge.target);
          if (!a || !b) continue;
          byKind[edge.kind]?.push([a.pos, b.pos]);
        }

        for (const [kind, pairs] of Object.entries(byKind)) {
          if (!pairs.length) continue;
          const pts = [];
          pairs.forEach(([ap, bp], idx) => {
            const va = new THREE.Vector3(...ap);
            const vb = new THREE.Vector3(...bp);
            const mid = va.clone().lerp(vb, 0.5);
            mid.y += Math.min(2.6, va.distanceTo(vb) * 0.17);
            const curveObj = new THREE.QuadraticBezierCurve3(va, mid, vb);
            const curve = curveObj.getPoints(16);
            for (let i = 1; i < curve.length; i++) {
              pts.push(curve[i - 1], curve[i]);
            }
            if ((kind === 'outbound' || kind === 'inbound') && flowCurves.length < 48) {
              flowCurves.push({
                curve: curveObj,
                color: new THREE.Color(COLORS[kind]),
                phase: (idx * 0.173) % 1,
              });
            }
          });
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({
            color: COLORS[kind],
            transparent: true,
            opacity: kind === 'cluster' ? 0.24 : 0.72,
          });
          dynamicGroup.add(new THREE.LineSegments(geo, mat));
        }

        // Create flowing spark particles along active outbound/inbound arcs
        if (flowCurves.length && !reducedMotion) {
          const positions = new Float32Array(flowCurves.length * 3);
          const colors = new Float32Array(flowCurves.length * 3);
          flowCurves.forEach((fc, i) => {
            const pt = fc.curve.getPoint(fc.phase);
            positions[i * 3] = pt.x;
            positions[i * 3 + 1] = pt.y;
            positions[i * 3 + 2] = pt.z;
            colors[i * 3] = fc.color.r;
            colors[i * 3 + 1] = fc.color.g;
            colors[i * 3 + 2] = fc.color.b;
          });
          const fGeo = new THREE.BufferGeometry();
          fGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          fGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          const fMat = new THREE.PointsMaterial({
            size: 0.38,
            map: glowTex || undefined,
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          flowPoints = new THREE.Points(fGeo, fMat);
          dynamicGroup.add(flowPoints);
        }

        // Orbital concept & sutta satellites + golden selection orbital ring
        if (selId && core.essayById.has(selId) && neigh.satellites.length) {
          const selPos = new THREE.Vector3(...core.essayById.get(selId).pos);
          const orbitRingGeo = new THREE.TorusGeometry(3.05, 0.014, 8, 96);
          const orbitRingMat = new THREE.MeshBasicMaterial({
            color: 0xf5df9f,
            transparent: true,
            opacity: 0.34,
          });
          const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
          orbitRing.position.copy(selPos);
          orbitRing.rotation.x = Math.PI / 2;
          dynamicGroup.add(orbitRing);

          const spokePts = [];
          for (const sat of neigh.satellites) {
            const geo =
              sat.kind === 'concept'
                ? new THREE.OctahedronGeometry(0.25, 0)
                : new THREE.BoxGeometry(0.32, 0.32, 0.32);
            const mat = new THREE.MeshBasicMaterial({
              color: sat.kind === 'concept' ? COLORS.concept : COLORS.sutta,
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(...sat.pos);
            mesh.userData.sat = sat;
            dynamicGroup.add(mesh);
            satelliteMeshes.push(mesh);
            spokePts.push(selPos, new THREE.Vector3(...sat.pos));
          }
          const spokeGeo = new THREE.BufferGeometry().setFromPoints(spokePts);
          const spokeMat = new THREE.LineBasicMaterial({ color: 0xb7a68a, transparent: true, opacity: 0.45 });
          dynamicGroup.add(new THREE.LineSegments(spokeGeo, spokeMat));

          orbit.goalTarget.copy(selPos);
          orbit.goalDistance = Math.min(orbit.goalDistance, 16.5);
          setZoomPct(Math.round((27 / orbit.goalDistance) * 100));
        } else if (isFiltering && filtSet.size > 0 && filtSet.size < core.essays.length) {
          const centroid = new THREE.Vector3();
          let n = 0;
          for (const id of filtSet) {
            const e = core.essayById.get(id);
            if (!e) continue;
            centroid.add(new THREE.Vector3(...e.pos));
            n++;
          }
          if (n > 0) {
            centroid.divideScalar(n);
            orbit.goalTarget.copy(centroid);
            orbit.goalDistance = n < 40 ? 18 : 25;
          }
        } else {
          orbit.goalTarget.set(0, 0, 0);
        }
      },
      resetView() {
        orbit.goalTarget.set(0, 0, 0);
        orbit.goalDistance = 27;
        orbit.yaw = 0.45;
        orbit.pitch = 0.32;
        setZoomPct(100);
      },
      zoomBy(delta) {
        orbit.goalDistance = Math.max(8, Math.min(48, orbit.goalDistance + delta));
        setZoomPct(Math.round((27 / orbit.goalDistance) * 100));
      },
    };
    sceneApiRef.current = api;

    const tick = () => {
      clock += 0.012;
      if (orbit.autoRotate && !orbit.dragging) {
        orbit.yaw += 0.0012;
      }
      if (!reducedMotion) {
        armillaryGroup.rotation.y += 0.00045;
        dustPoints.rotation.y -= 0.0002;
        if (selectionHalo?.visible) {
          const pulse = 2.75 + Math.sin(clock * 2.2) * 0.35;
          selectionHalo.scale.set(pulse, pulse, 1);
        }
        if (flowPoints && flowCurves.length) {
          const posAttr = flowPoints.geometry.getAttribute('position');
          for (let i = 0; i < flowCurves.length; i++) {
            const fc = flowCurves[i];
            const t = (fc.phase + clock * 0.34) % 1;
            const pt = fc.curve.getPoint(t);
            posAttr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          posAttr.needsUpdate = true;
        }
      }
      updateCamera();
      renderer.render(scene, camera);
      updateProjectedLabels();
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      sceneApiRef.current = null;
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      while (dynamicGroup.children.length) {
        const c = dynamicGroup.children.pop();
        c.geometry?.dispose();
        c.material?.dispose();
      }
      disposables.forEach((d) => d.dispose?.());
      glowTex?.dispose();
      renderer.dispose();
      dom.remove();
    };
  }, [effectiveMode, core]);

  useEffect(() => {
    sceneApiRef.current?.syncVisuals(selectedEssayId, filteredIds, neighborhood);
  }, [selectedEssayId, filteredIds, neighborhood, effectiveMode]);

  useEffect(() => {
    sceneApiRef.current?.updateInsets();
  }, [leftInset, rightInset]);

  useEffect(() => {
    if (sceneApiRef.current) {
      sceneApiRef.current.orbit.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const overlayLabels = useMemo(() => {
    if (!core || effectiveMode !== '3d') return [];
    const items = [];
    if (selectedEssayId && core.essayById.has(selectedEssayId)) {
      const e = core.essayById.get(selectedEssayId);
      items.push({
        key: `sel-${e.id}`,
        text: e.title,
        kind: 'selected',
        refId: e.id,
        pos: e.pos,
        priority: true,
      });
    }
    for (const sat of neighborhood.satellites) {
      items.push({
        key: sat.id,
        text: sat.label,
        kind: sat.kind,
        refId: sat.refId,
        pos: sat.pos,
        priority: true,
      });
    }
    if (showLabels) {
      for (const sec of core.sections) {
        if (sec.count >= 14) {
          items.push({
            key: `sec-${sec.id}`,
            text: `${sec.name} (${sec.count})`,
            kind: 'section',
            refId: sec.id,
            pos: sec.center,
            priority: false,
            color: sec.color,
          });
        }
      }
    }
    return items;
  }, [core, effectiveMode, selectedEssayId, neighborhood.satellites, showLabels]);

  function handleLabelClick(lbl) {
    if (lbl.kind === 'section') callbacksRef.current.onSelectSection?.(lbl.refId);
    else if (lbl.kind === 'concept') callbacksRef.current.onSelectConcept?.(lbl.refId);
    else if (lbl.kind === 'sutta') callbacksRef.current.onSelectSutta?.(lbl.refId);
    else if (lbl.kind === 'selected') callbacksRef.current.onSelectEssay?.(lbl.refId);
  }

  return (
    <section className="cosmos-viewport" aria-label="Interactive PureDhamma Cosmos">
      {effectiveMode === '3d' ? (
        <div className="cosmos-stage-3d">
          <div className="cosmos-canvas-host" ref={containerRef} />
          <div className="cosmos-label-overlay" ref={overlayRef}>
            {overlayLabels.map((lbl) => (
              <button
                key={lbl.key}
                type="button"
                className={`cosmos-label ${lbl.kind}`}
                data-x={lbl.pos[0]}
                data-y={lbl.pos[1]}
                data-z={lbl.pos[2]}
                data-priority={lbl.priority ? 'true' : 'false'}
                style={lbl.color ? { borderColor: `${lbl.color}55`, color: lbl.color } : undefined}
                onClick={() => handleLabelClick(lbl)}
              >
                {lbl.text}
              </button>
            ))}
          </div>

          <div
            className="cosmos-hud-bottom"
            style={{
              left: leftInset ? `${leftInset + 16}px` : '16px',
              right: rightInset ? `${rightInset + 16}px` : '16px',
            }}
          >
            <div className="cosmos-hover-pill" aria-live="polite">
              {hoverInfo ? (
                <>
                  <span className={`pill-dot ${hoverInfo.kind}`} />
                  <strong>{hoverInfo.label}</strong>
                  {hoverInfo.sub && <small>· {hoverInfo.sub}</small>}
                </>
              ) : (
                <div className="cosmos-legend-inline">
                  <span className="legend-dot outbound">Essay Stars / Outbound</span>
                  <span className="legend-dot concept">Pāli Concepts / Inbound</span>
                  <span className="legend-dot sutta">Tipiṭaka Suttas</span>
                </div>
              )}
            </div>

            <div className="cosmos-camera-bar">
              <button type="button" onClick={() => sceneApiRef.current?.zoomBy(4)} aria-label="Zoom out">−</button>
              <span className="zoom-readout">{zoomPct}%</span>
              <button type="button" onClick={() => sceneApiRef.current?.zoomBy(-4)} aria-label="Zoom in">+</button>
              <span className="hud-sep" aria-hidden="true">|</span>
              <button type="button" aria-pressed={autoRotate} onClick={() => setAutoRotate((v) => !v)}>
                {autoRotate ? 'Pause' : 'Orbit'}
              </button>
              <button type="button" onClick={() => sceneApiRef.current?.resetView()}>Reset Orbit</button>
            </div>
          </div>
        </div>
      ) : (
        <Cosmos2D
          core={core}
          filteredIds={filteredIds}
          selectedEssayId={selectedEssayId}
          onSelectEssay={onSelectEssay}
          onSelectConcept={onSelectConcept}
          onSelectSutta={onSelectSutta}
          onSelectSection={onSelectSection}
          showSectionLabels={showLabels}
          leftInset={leftInset}
          rightInset={rightInset}
        />
      )}
    </section>
  );
}
