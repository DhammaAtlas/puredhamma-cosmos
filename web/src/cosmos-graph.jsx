import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildFocusNeighborhood, projectTo2D, starRadius } from './graph-model.mjs';

const COLORS = {
  outbound: 0xe6be6c,
  inbound: 0x73c4b0,
  cluster: 0x8e7c5a,
  concept: 0x6fd1b2,
  sutta: 0xc2a3f0,
  selected: 0xfff0c2,
};

function Cosmos2D({
  core,
  filteredIds,
  selectedEssayId,
  onSelectEssay,
  onSelectConcept,
  onSelectSutta,
  onSelectSection,
  showSectionLabels,
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [yaw, setYaw] = useState(0.45);
  const [hover, setHover] = useState(null);
  const dragRef = useRef(null);

  const width = 920;
  const height = 560;

  const maxPr = useMemo(
    () => Math.max(...(core?.essays?.map((e) => e.pagerank) || [0.005])),
    [core]
  );

  const neighborhood = useMemo(
    () => buildFocusNeighborhood(core, selectedEssayId, filteredIds),
    [core, selectedEssayId, filteredIds]
  );

  const projectedEssays = useMemo(() => {
    if (!core) return [];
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

  const projectedSatellites = useMemo(() => {
    return neighborhood.satellites.map((sat) => ({
      sat,
      ...projectTo2D(sat.pos, width, height, yaw, 0.28),
    }));
  }, [neighborhood.satellites, yaw]);

  const selectedProj = selectedEssayId ? projectedEssays.map?.get(selectedEssayId) : null;
  const isFiltering = filteredIds && core && filteredIds.size < core.essays.length;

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
        className="cosmos-svg"
        role="img"
        aria-label="Interactive 2D PureDhamma Cosmos constellation map"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          <radialGradient id="cosmosBg2d" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#261f16" />
            <stop offset="60%" stopColor="#12100d" />
            <stop offset="100%" stopColor="#0a0907" />
          </radialGradient>
        </defs>
        <rect width={width} height={height} fill="url(#cosmosBg2d)" />

        <g transform={`translate(${width / 2 + pan.x * zoom}, ${height / 2 + pan.y * zoom}) scale(${zoom}) translate(${-width / 2}, ${-height / 2})`}>
          {/* Subtle armillary reference rings */}
          <ellipse cx={width / 2} cy={height / 2} rx={340} ry={175} fill="none" stroke="#d4af371f" strokeWidth="1" />
          <ellipse cx={width / 2} cy={height / 2} rx={240} ry={225} fill="none" stroke="#d4af3714" strokeWidth="1" transform={`rotate(-18 ${width / 2} ${height / 2})`} />

          {/* Edges */}
          {neighborhood.activeEdges.map((edge, idx) => {
            const a = projectedEssays.map?.get(edge.source);
            const b = projectedEssays.map?.get(edge.target);
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2 - 22;
            const stroke =
              edge.kind === 'outbound'
                ? '#e6be6c'
                : edge.kind === 'inbound'
                ? '#73c4b0'
                : '#b89f6d';
            const opacity = edge.kind === 'cluster' ? 0.22 : 0.65;
            return (
              <path
                key={`${edge.source}-${edge.target}-${idx}`}
                d={`M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`}
                fill="none"
                stroke={stroke}
                strokeWidth={edge.kind === 'cluster' ? 0.8 : 1.35}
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
                stroke={sat.kind === 'concept' ? '#6fd1b2' : '#c2a3f0'}
                strokeOpacity={0.55}
                strokeWidth={1.1}
                strokeDasharray="3 3"
              />
            ))}

          {/* Essay stars */}
          {projectedEssays.list?.map(({ essay, x, y, persp }) => {
            const sec = core.sectionById.get(essay.section_id);
            const isSelected = essay.id === selectedEssayId;
            const isNeighbor =
              neighborhood.outboundIds.has(essay.id) || neighborhood.inboundIds.has(essay.id);
            const isMatched = !isFiltering || filteredIds.has(essay.id);
            const dimmed =
              (selectedEssayId && !isSelected && !isNeighbor && (!isFiltering || !isMatched)) ||
              (isFiltering && !isMatched && !isSelected);
            const r = (starRadius(essay, maxPr) * 16 * persp) * (isSelected ? 1.85 : isNeighbor ? 1.25 : 1);
            return (
              <circle
                key={essay.id}
                data-interactive="true"
                cx={x}
                cy={y}
                r={Math.max(2.2, Math.min(11, r))}
                fill={isSelected ? '#fff0c2' : sec?.color || '#d4af37'}
                fillOpacity={isSelected ? 1 : dimmed ? 0.16 : isNeighbor ? 0.95 : 0.82}
                stroke={isSelected ? '#d4af37' : isNeighbor ? '#ffffffaa' : 'none'}
                strokeWidth={isSelected ? 2.2 : 0.9}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover({ kind: 'essay', label: essay.title, sub: sec?.name })}
                onMouseLeave={() => setHover(null)}
                onClick={() => onSelectEssay?.(essay.id)}
              />
            );
          })}

          {/* Orbital concept & sutta satellites for selected essay */}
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
                r={sat.kind === 'concept' ? 5.5 : 5}
                fill={sat.kind === 'concept' ? '#6fd1b2' : '#c2a3f0'}
                stroke="#0b0a08"
                strokeWidth={1.3}
              />
              <text
                y={-9}
                textAnchor="middle"
                fontSize={10}
                fill={sat.kind === 'concept' ? '#b7f0dc' : '#e5d4ff'}
                style={{ pointerEvents: 'none', textShadow: '0 1px 3px #000' }}
              >
                {sat.label}
              </text>
            </g>
          ))}

          {/* Topic cluster labels */}
          {showSectionLabels &&
            projectedSections
              .filter(({ section }) => section.count >= 12)
              .map(({ section, x, y }) => (
                <g
                  key={section.id}
                  data-interactive="true"
                  transform={`translate(${x}, ${y})`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectSection?.(section.id)}
                >
                  <text
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={600}
                    fill={section.color}
                    fillOpacity={0.92}
                    style={{ textShadow: '0 1px 4px #000, 0 0 8px #000' }}
                  >
                    {section.name}
                  </text>
                </g>
              ))}
        </g>
      </svg>

      <div className="cosmos-toolbar">
        <button type="button" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.2).toFixed(2)))} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => setYaw((y) => y + 0.45)} aria-label="Rotate map">↻ Rotate</button>
        <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setYaw(0.45); }}>Reset</button>
      </div>

      <div className="cosmos-hover-pill" aria-live="polite">
        {hover ? (
          <>
            <span className={`pill-dot ${hover.kind}`} />
            <strong>{hover.label}</strong>
            {hover.sub && <small>· {hover.sub}</small>}
          </>
        ) : (
          <span className="muted">2D Constellation Map — click any star to read, or click a Pāli concept / Sutta satellite to filter.</span>
        )}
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
  onModeChange,
}) {
  const containerRef = useRef(null);
  const overlayRef = useRef(null);
  const sceneApiRef = useRef(null);
  const callbacksRef = useRef({ onSelectEssay, onSelectConcept, onSelectSutta });
  callbacksRef.current = { onSelectEssay, onSelectConcept, onSelectSutta };

  const [webglFailed, setWebglFailed] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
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

  // Initialize Three.js WebGL scene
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

    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

    // Subtle golden celestial armillary rings
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xd4af37, transparent: true, opacity: 0.11 });
    const ringGeos = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.TorusGeometry(10.5 + i * 2.2, 0.025, 8, 128);
      const ring = new THREE.Mesh(geo, ringMat);
      ring.rotation.set(Math.PI / 2 + i * 0.42, i * 0.35, i * 0.65);
      scene.add(ring);
      ringGeos.push(geo);
    }

    // Background starfield dust
    const dustGeo = new THREE.BufferGeometry();
    const dustPts = [];
    for (let i = 0; i < 360; i++) {
      const a = i * 2.399963229728653;
      const r = 18 + (i % 41) * 0.45;
      dustPts.push(Math.cos(a) * r, (((i * 29) % 57) - 28) * 0.65, Math.sin(a) * r);
    }
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPts, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xdec896, size: 0.06, transparent: true, opacity: 0.35 });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // InstancedMesh for all 855 essay stars (1 draw call!)
    const maxPr = Math.max(...core.essays.map((e) => e.pagerank), 0.005);
    const starGeo = new THREE.SphereGeometry(1, 14, 14);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const count = core.essays.length;
    const starMesh = new THREE.InstancedMesh(starGeo, starMat, count);
    starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const dummy = new THREE.Object3D();
    const baseColors = [];
    const essayIndexById = new Map();

    core.essays.forEach((e, idx) => {
      essayIndexById.set(e.id, idx);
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

    // Dynamic layers: edges + satellite meshes
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    const satelliteMeshes = [];

    // Camera orbit state
    const orbit = {
      yaw: 0.45,
      pitch: 0.34,
      distance: 28,
      target: new THREE.Vector3(0, 0, 0),
      goalTarget: new THREE.Vector3(0, 0, 0),
      goalDistance: 28,
      autoRotate: true,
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

    function updateCamera() {
      orbit.target.lerp(orbit.goalTarget, 0.09);
      orbit.distance += (orbit.goalDistance - orbit.distance) * 0.09;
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
        const marginX = 68;
        const marginY = 18;
        if (sx < marginX || sx > w - marginX || sy < marginY || sy > h - marginY) {
          el.style.display = 'none';
          continue;
        }
        const isSel = el.classList.contains('selected');
        const box = { l: sx - 58, r: sx + 58, t: sy - 14, b: sy + 14 };
        const priority = el.dataset.priority === 'true';
        if (!priority && placed.some((b) => !(box.r < b.l || box.l > b.r || box.b < b.t || box.t > b.b))) {
          el.style.display = 'none';
          continue;
        }
        placed.push(box);
        el.style.display = 'block';
        el.style.transform = isSel
          ? `translate(-50%, 55%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`
          : `translate(-50%, -115%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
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
        orbit.yaw -= dx * 0.0065;
        orbit.pitch = Math.max(-1.25, Math.min(1.25, orbit.pitch + dy * 0.0065));
        orbit.lastX = e.clientX;
        orbit.lastY = e.clientY;
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      const hit = pickAt(e.clientX, e.clientY);
      if (hit?.type === 'sat') {
        hoveredIdx = -1;
        hoveredSat = hit.sat;
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({ kind: hit.sat.kind, label: hit.sat.label, sub: hit.sat.sublabel });
      } else if (hit?.type === 'essay') {
        hoveredSat = null;
        if (hit.idx !== hoveredIdx) {
          hoveredIdx = hit.idx;
          const essay = core.essays[hit.idx];
          const sec = core.sectionById.get(essay.section_id);
          setHoverInfo({ kind: 'essay', label: essay.title, sub: sec?.name });
        }
        renderer.domElement.style.cursor = 'pointer';
      } else {
        if (hoveredIdx !== -1 || hoveredSat) {
          hoveredIdx = -1;
          hoveredSat = null;
          setHoverInfo(null);
        }
        renderer.domElement.style.cursor = 'grab';
      }
    };
    const onUp = (e) => {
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
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const api = {
      orbit,
      syncVisuals(selId, filtSet, neigh) {
        const isFiltering = filtSet && filtSet.size < core.essays.length;
        const dimColor = new THREE.Color('#2a241d');
        const selColor = new THREE.Color(COLORS.selected);
        const tempColor = new THREE.Color();

        core.essays.forEach((e, idx) => {
          const isSel = e.id === selId;
          const isNeighbor = neigh.outboundIds.has(e.id) || neigh.inboundIds.has(e.id);
          const isMatched = !isFiltering || filtSet.has(e.id);
          const dimmed = (isFiltering && !isMatched && !isSel) || (selId && !isSel && !isNeighbor && !isFiltering);

          const baseR = starRadius(e, maxPr);
          const scale = isSel ? baseR * 2.15 : isNeighbor ? baseR * 1.4 : dimmed ? baseR * 0.65 : baseR;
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

        // Clear old dynamic edges and satellites
        while (dynamicGroup.children.length) {
          const child = dynamicGroup.children.pop();
          child.geometry?.dispose();
          child.material?.dispose();
        }
        satelliteMeshes.length = 0;

        // Draw curved citation arcs grouped by kind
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
          for (const [ap, bp] of pairs) {
            const va = new THREE.Vector3(...ap);
            const vb = new THREE.Vector3(...bp);
            const mid = va.clone().lerp(vb, 0.5);
            mid.y += Math.min(2.4, va.distanceTo(vb) * 0.16);
            const curve = new THREE.QuadraticBezierCurve3(va, mid, vb).getPoints(14);
            for (let i = 1; i < curve.length; i++) {
              pts.push(curve[i - 1], curve[i]);
            }
          }
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({
            color: COLORS[kind],
            transparent: true,
            opacity: kind === 'cluster' ? 0.25 : 0.72,
          });
          dynamicGroup.add(new THREE.LineSegments(geo, mat));
        }

        // Draw orbital concept/sutta satellites for selected essay
        if (selId && core.essayById.has(selId) && neigh.satellites.length) {
          const selPos = new THREE.Vector3(...core.essayById.get(selId).pos);
          const spokePts = [];
          for (const sat of neigh.satellites) {
            const geo =
              sat.kind === 'concept'
                ? new THREE.OctahedronGeometry(0.24, 0)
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

          // Gently focus camera toward selected star
          orbit.goalTarget.copy(selPos);
          orbit.goalDistance = Math.min(orbit.goalDistance, 17);
        } else if (isFiltering && filtSet.size > 0 && filtSet.size < core.essays.length) {
          // Focus centroid of filtered constellation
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
        orbit.goalDistance = 28;
        orbit.yaw = 0.45;
        orbit.pitch = 0.34;
      },
      zoomBy(delta) {
        orbit.goalDistance = Math.max(8, Math.min(48, orbit.goalDistance + delta));
      },
    };
    sceneApiRef.current = api;

    const tick = () => {
      if (orbit.autoRotate && !orbit.dragging) {
        orbit.yaw += 0.0014;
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
      ringGeos.forEach((g) => g.dispose());
      ringMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      dom.remove();
    };
  }, [effectiveMode, core]);

  useEffect(() => {
    sceneApiRef.current?.syncVisuals(selectedEssayId, filteredIds, neighborhood);
  }, [selectedEssayId, filteredIds, neighborhood, effectiveMode]);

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
        pos: e.pos,
        priority: true,
      });
    }
    for (const sat of neighborhood.satellites) {
      items.push({
        key: sat.id,
        text: sat.label,
        kind: sat.kind,
        pos: sat.pos,
        priority: true,
      });
    }
    if (showLabels) {
      for (const sec of core.sections) {
        if (sec.count >= 12) {
          items.push({
            key: `sec-${sec.id}`,
            text: `${sec.name} (${sec.count})`,
            kind: 'section',
            pos: sec.center,
            priority: false,
            color: sec.color,
          });
        }
      }
    }
    return items;
  }, [core, effectiveMode, selectedEssayId, neighborhood.satellites, showLabels]);

  return (
    <section className="cosmos-panel" aria-label="Interactive PureDhamma Cosmos">
      <div className="cosmos-topbar">
        <div className="cosmos-legend">
          <span className="legend-dot outbound">Outbound citation</span>
          <span className="legend-dot inbound">Cited by</span>
          <span className="legend-dot concept">Pāli concept</span>
          <span className="legend-dot sutta">Tipiṭaka Sutta</span>
        </div>
        <div className="cosmos-mode-switch" role="group" aria-label="View mode">
          <button
            type="button"
            aria-pressed={effectiveMode === '3d'}
            disabled={webglFailed}
            onClick={() => onModeChange('3d')}
          >
            3D Cosmos
          </button>
          <button
            type="button"
            aria-pressed={effectiveMode === '2d'}
            onClick={() => onModeChange('2d')}
          >
            2D Map
          </button>
          <button
            type="button"
            aria-pressed={showLabels}
            onClick={() => setShowLabels((v) => !v)}
          >
            Labels
          </button>
        </div>
      </div>

      {effectiveMode === '3d' ? (
        <div className="cosmos-stage-3d">
          <div className="cosmos-canvas-host" ref={containerRef} />
          <div className="cosmos-label-overlay" ref={overlayRef} aria-hidden="true">
            {overlayLabels.map((lbl) => (
              <span
                key={lbl.key}
                className={`cosmos-label ${lbl.kind}`}
                data-x={lbl.pos[0]}
                data-y={lbl.pos[1]}
                data-z={lbl.pos[2]}
                data-priority={lbl.priority ? 'true' : 'false'}
                style={lbl.color ? { borderColor: `${lbl.color}66`, color: lbl.color } : undefined}
              >
                {lbl.text}
              </span>
            ))}
          </div>

          <div className="cosmos-toolbar">
            <button type="button" onClick={() => sceneApiRef.current?.zoomBy(4)} aria-label="Zoom out">−</button>
            <button type="button" onClick={() => sceneApiRef.current?.zoomBy(-4)} aria-label="Zoom in">+</button>
            <button type="button" aria-pressed={autoRotate} onClick={() => setAutoRotate((v) => !v)}>
              {autoRotate ? 'Pause orbit' : 'Orbit'}
            </button>
            <button type="button" onClick={() => sceneApiRef.current?.resetView()}>Reset</button>
          </div>

          <div className="cosmos-hover-pill" aria-live="polite">
            {hoverInfo ? (
              <>
                <span className={`pill-dot ${hoverInfo.kind}`} />
                <strong>{hoverInfo.label}</strong>
                {hoverInfo.sub && <small>· {hoverInfo.sub}</small>}
              </>
            ) : (
              <span className="muted">
                Drag to orbit · Scroll to zoom · Click any star to open its full essay &amp; constellation.
              </span>
            )}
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
        />
      )}
    </section>
  );
}
