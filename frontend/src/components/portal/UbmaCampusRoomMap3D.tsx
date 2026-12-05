'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import * as THREE from 'three';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Compass,
  List,
  Map as MapIcon,
  RotateCcw,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';
import {
  UBMA_CAMPUS_BLOCKS,
  UBMA_CAMPUS_BOUNDS,
  UBMA_CAMPUS_BUILDINGS_GEOJSON,
  UBMA_CAMPUS_LANDMARKS,
  UBMA_SIDI_AMAR_CENTER,
  UBMA_ZONE_PRESETS,
  getRoomGeoPlacement,
  type CampusBlockId,
  type CampusZoneId,
} from '@/data/ubmaSidiAmarCampus';
import {
  createArchitecturalRoom3D,
  type RoomVisualState,
} from './room3dBuilders';

export interface CampusRoomItem {
  code: string;
  nom: string;
  batiment?: string | null;
  type: string;
  capacite: number;
  equipements?: string[];
  statut?: string;
  statut_r13?: string;
}

export interface CampusAllocationItem {
  salle_code: string;
  departement_id: string;
}

export interface CampusDepartmentItem {
  id: string;
  code: string;
  nom: string;
}

interface UbmaCampusRoomMap3DProps {
  lang: Lang;
  salles: CampusRoomItem[];
  allocations: CampusAllocationItem[];
  departements: CampusDepartmentItem[];
  selectedDeptId: string;
  busyRoomCode?: string | null;
  onToggleAllocate: (roomCode: string) => void | Promise<void>;
  onToggleMaintenance?: (roomCode: string, nextStatus: 'DISPONIBLE' | 'MAINTENANCE') => void | Promise<void>;
}

const CARTO_API_KEY = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim() ?? '';

function getLineMapStyle(useVectorCarto: boolean): string | maplibregl.StyleSpecification {
  if (CARTO_API_KEY && useVectorCarto) {
    return `https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?key=${encodeURIComponent(CARTO_API_KEY)}`;
  }

  const tileUrl = CARTO_API_KEY
    ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_API_KEY)}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  return {
    version: 8,
    sources: {
      'ubma-basemap': {
        type: 'raster',
        tiles: [tileUrl],
        tileSize: 256,
        maxzoom: 19,
        attribution: CARTO_API_KEY ? '© OpenStreetMap · CARTO' : '© OpenStreetMap contributors',
      },
      'ubma-campus-buildings': {
        type: 'geojson',
        data: UBMA_CAMPUS_BUILDINGS_GEOJSON as unknown as GeoJSON.FeatureCollection,
      },
    },
    layers: [
      {
        id: 'ubma-bg',
        type: 'background',
        paint: { 'background-color': '#F5F5F7' },
      },
      {
        id: 'ubma-raster-layer',
        type: 'raster',
        source: 'ubma-basemap',
        paint: { 'raster-opacity': 0.96 },
      },
    ],
  };
}

const LABELS: Record<
  Lang,
  {
    allocateShort: string;
    maintShort: string;
    availableShort: string;
    resetTitle: string;
    mapTitle: string;
    listTitle: string;
    allZone: string;
    dropAllocate: string;
    dropMaint: string;
    dropClear: string;
  }
> = {
  ar: {
    allocateShort: 'تخصيص',
    maintShort: 'صيانة',
    availableShort: 'متاحة',
    resetTitle: 'إعادة ضبط المنظور',
    mapTitle: 'خريطة 3D',
    listTitle: 'قائمة',
    allZone: 'الكل',
    dropAllocate: 'اسحب للتخصيص',
    dropMaint: 'اسحب للصيانة',
    dropClear: 'إلغاء / متاحة',
  },
  fr: {
    allocateShort: 'Attribuer',
    maintShort: 'Maint.',
    availableShort: 'Libre',
    resetTitle: 'Réinitialiser',
    mapTitle: 'Carte 3D',
    listTitle: 'Liste',
    allZone: 'Tout',
    dropAllocate: 'Déposer ici',
    dropMaint: 'Maintenance',
    dropClear: 'Libérer',
  },
  en: {
    allocateShort: 'Assign',
    maintShort: 'Maint.',
    availableShort: 'Free',
    resetTitle: 'Reset view',
    mapTitle: '3D Map',
    listTitle: 'List',
    allZone: 'All',
    dropAllocate: 'Drop to assign',
    dropMaint: 'Maintenance',
    dropClear: 'Release',
  },
};

const ZONE_SHORT_LABELS: Record<CampusZoneId, Record<Lang, string>> = {
  all: { ar: 'الكل', fr: 'Tout', en: 'All' },
  les_ag_ne: { ar: 'Les AG', fr: 'Les AG', en: 'Les AG' },
  les_ag_se: { ar: 'العلوم', fr: 'Sciences', en: 'Sciences' },
  les_ag_sw: { ar: 'المخابر', fr: 'Labos', en: 'Labs' },
  annexe_nw: { ar: 'الغربي', fr: 'Ouest', en: 'West' },
};

function isRoomMaintenance(room: CampusRoomItem): boolean {
  const st = (room.statut_r13 ?? room.statut ?? 'DISPONIBLE').toUpperCase();
  return st === 'MAINTENANCE' || st === 'INDISPONIBLE';
}

interface RoomMeshRecord {
  code: string;
  group: THREE.Group;
  pickTarget: THREE.Mesh;
}

export function UbmaCampusRoomMap3D({
  lang,
  salles,
  allocations,
  departements,
  selectedDeptId,
  busyRoomCode = null,
  onToggleAllocate,
  onToggleMaintenance,
}: UbmaCampusRoomMap3DProps) {
  const L = LABELS[lang];
  const isRtl = lang === 'ar';

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [interactionMode, setInteractionMode] = useState<'allocate' | 'maintenance'>('allocate');
  const [zoneFilter, setZoneFilter] = useState<CampusZoneId>('all');
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [hoverPointer, setHoverPointer] = useState<{ x: number; y: number } | null>(null);
  const [selectedAmphiCode, setSelectedAmphiCode] = useState<string | null>(null);
  const [openBlockId, setOpenBlockId] = useState<CampusBlockId | null>(null);
  const [circleHoverCode, setCircleHoverCode] = useState<string | null>(null);
  const [draggingCode, setDraggingCode] = useState<string | null>(null);
  const [dropZoneHover, setDropZoneHover] = useState<'allocate' | 'maintenance' | 'clear' | null>(null);
  const [webglError, setWebglError] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const landmarksRef = useRef<maplibregl.Marker[]>([]);
  const blockMarkersRef = useRef<maplibregl.Marker[]>([]);
  const vectorFallbackTriggeredRef = useRef(false);

  const threeStateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.Camera;
    renderer: THREE.WebGLRenderer | null;
    rootGroup: THREE.Group;
    roomRecords: RoomMeshRecord[];
    pickTargets: THREE.Mesh[];
    lastMVP: THREE.Matrix4;
    originMc: maplibregl.MercatorCoordinate;
    meterScale: number;
  } | null>(null);

  const latestPropsRef = useRef({
    onToggleAllocate,
    onToggleMaintenance,
    interactionMode,
    salles,
    allocations,
    selectedDeptId,
  });

  useEffect(() => {
    latestPropsRef.current = {
      onToggleAllocate,
      onToggleMaintenance,
      interactionMode,
      salles,
      allocations,
      selectedDeptId,
    };
  }, [onToggleAllocate, onToggleMaintenance, interactionMode, salles, allocations, selectedDeptId]);

  const hoveredCodeRef = useRef<string | null>(null);

  const currentDept = useMemo(
    () => departements.find((d) => d.id === selectedDeptId) ?? null,
    [departements, selectedDeptId]
  );

  const allocatedSet = useMemo(() => {
    const set = new Set<string>();
    for (const a of allocations) {
      if (a.departement_id === selectedDeptId) set.add(a.salle_code);
    }
    return set;
  }, [allocations, selectedDeptId]);

  const otherAllocatedMap = useMemo(() => {
    const deptById = new Map(departements.map((d) => [d.id, d]));
    const map = new Map<string, CampusDepartmentItem[]>();
    for (const a of allocations) {
      if (a.departement_id === selectedDeptId) continue;
      const d = deptById.get(a.departement_id);
      if (!d) continue;
      const arr = map.get(a.salle_code) ?? [];
      arr.push(d);
      map.set(a.salle_code, arr);
    }
    return map;
  }, [allocations, departements, selectedDeptId]);

  const visibleSalles = useMemo(() => {
    return salles.filter((room) => {
      const geo = getRoomGeoPlacement(room);
      if (zoneFilter !== 'all' && geo.blockId !== zoneFilter && geo.shape !== 'amphi') {
        return false;
      }
      return true;
    });
  }, [salles, zoneFilter]);

  const blockRoomsMap = useMemo(() => {
    const map = new Map<CampusBlockId, CampusRoomItem[]>();
    for (const b of UBMA_CAMPUS_BLOCKS) map.set(b.id, []);
    for (const room of visibleSalles) {
      const geo = getRoomGeoPlacement(room);
      if (geo.blockId && map.has(geo.blockId)) {
        map.get(geo.blockId)!.push(room);
      }
    }
    return map;
  }, [visibleSalles]);

  const stats = useMemo(() => {
    const total = salles.length;
    const allocatedCount = salles.filter((s) => allocatedSet.has(s.code)).length;
    const maintenanceCount = salles.filter((s) => isRoomMaintenance(s)).length;
    return { total, allocatedCount, maintenanceCount };
  }, [salles, allocatedSet]);

  const hoveredRoom = useMemo(() => {
    const code = circleHoverCode ?? hoveredCode;
    if (!code) return null;
    return salles.find((s) => s.code === code) ?? null;
  }, [circleHoverCode, hoveredCode, salles]);

  const selectedAmphiRoom = useMemo(() => {
    if (!selectedAmphiCode) return null;
    return salles.find((s) => s.code === selectedAmphiCode) ?? null;
  }, [selectedAmphiCode, salles]);

  const openBlockMeta = useMemo(
    () => (openBlockId ? UBMA_CAMPUS_BLOCKS.find((b) => b.id === openBlockId) ?? null : null),
    [openBlockId]
  );

  const openBlockRooms = useMemo(
    () => (openBlockId ? blockRoomsMap.get(openBlockId) ?? [] : []),
    [openBlockId, blockRoomsMap]
  );

  // Rebuild Three.js 3D room meshes
  const rebuildRoomMeshes = useMemo(() => {
    return () => {
      const state = threeStateRef.current;
      if (!state) return;

      while (state.rootGroup.children.length > 0) {
        const child = state.rootGroup.children[0];
        state.rootGroup.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.LineLoop) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          }
        });
      }

      const records: RoomMeshRecord[] = [];
      const pickTargets: THREE.Mesh[] = [];
      const { originMc, meterScale } = state;

      for (const room of visibleSalles) {
        const geo = getRoomGeoPlacement(room);
        const maint = isRoomMaintenance(room);
        const allocated = allocatedSet.has(room.code);
        const otherAllocated = (otherAllocatedMap.get(room.code)?.length ?? 0) > 0;
        const isHovered = hoveredCodeRef.current === room.code;

        const roomMc = maplibregl.MercatorCoordinate.fromLngLat([geo.lng, geo.lat], 0);
        const xM = (roomMc.x - originMc.x) / meterScale;
        const zM = (originMc.y - roomMc.y) / meterScale;

        const visualState: RoomVisualState = maint
          ? 'maintenance'
          : allocated
            ? 'allocated'
            : otherAllocated
              ? 'other'
              : 'available';

        const { group: roomGroup, pickTarget } = createArchitecturalRoom3D({
          code: room.code,
          type: room.type,
          widthM: geo.widthM,
          depthM: geo.depthM,
          heightM: geo.heightM,
          state: visualState,
          isHovered,
          allocatedWhileMaint: maint && allocated,
        });
        roomGroup.position.set(xM, 0, zM);
        roomGroup.rotation.y = (geo.angleDeg * Math.PI) / 180;

        state.rootGroup.add(roomGroup);
        pickTargets.push(pickTarget);
        records.push({ code: room.code, group: roomGroup, pickTarget });
      }

      state.roomRecords = records;
      state.pickTargets = pickTargets;
      mapRef.current?.triggerRepaint();
    };
  }, [visibleSalles, allocatedSet, otherAllocatedMap]);

  const rebuildRef = useRef(rebuildRoomMeshes);
  useEffect(() => {
    rebuildRef.current = rebuildRoomMeshes;
  }, [rebuildRoomMeshes]);

  // Initialize MapLibre (Line Vector Style) + Three.js Custom 3D Layer with full gesture support
  useEffect(() => {
    if (viewMode !== 'map') return;
    const container = mapContainerRef.current;
    if (!container) return;

    const initialPreset = UBMA_ZONE_PRESETS[0];
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: getLineMapStyle(!vectorFallbackTriggeredRef.current),
        center: initialPreset.center,
        zoom: initialPreset.zoom,
        pitch: initialPreset.pitch,
        bearing: initialPreset.bearing,
        maxPitch: 75,
        minZoom: 15.2,
        maxZoom: 20,
        maxBounds: UBMA_CAMPUS_BOUNDS,
        dragRotate: true,
        touchPitch: true,
        touchZoomRotate: true,
        canvasContextAttributes: { antialias: true },
      });
    } catch {
      queueMicrotask(() => {
        setWebglError(true);
        setViewMode('list');
      });
      return;
    }

    mapRef.current = map;

    const originMc = maplibregl.MercatorCoordinate.fromLngLat(UBMA_SIDI_AMAR_CENTER, 0);
    const meterScale = originMc.meterInMercatorCoordinateUnits();
    const modelTransform = new THREE.Matrix4()
      .makeTranslation(originMc.x, originMc.y, originMc.z ?? 0)
      .scale(new THREE.Vector3(meterScale, meterScale, meterScale))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));

    const scene = new THREE.Scene();
    const camera = new THREE.Camera();
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.92);
    scene.add(ambientLight);
    const dirLight1 = new THREE.DirectionalLight(0xffffff, 1.15);
    dirLight1.position.set(160, 280, 140);
    scene.add(dirLight1);
    const dirLight2 = new THREE.DirectionalLight(0xeef6ff, 0.45);
    dirLight2.position.set(-140, 140, -160);
    scene.add(dirLight2);

    threeStateRef.current = {
      scene,
      camera,
      renderer: null,
      rootGroup,
      roomRecords: [],
      pickTargets: [],
      lastMVP: new THREE.Matrix4(),
      originMc,
      meterScale,
    };

    const customLayer: maplibregl.CustomLayerInterface = {
      id: 'ubma-3d-rooms-layer',
      type: 'custom',
      renderingMode: '3d',
      onAdd(m: maplibregl.Map, gl: WebGLRenderingContext | WebGL2RenderingContext) {
        if (threeStateRef.current && !threeStateRef.current.renderer) {
          const renderer = new THREE.WebGLRenderer({
            canvas: m.getCanvas(),
            context: gl,
            antialias: true,
          });
          renderer.autoClear = false;
          threeStateRef.current.renderer = renderer;
        }
        rebuildRef.current();
      },
      render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: maplibregl.CustomRenderMethodInput) {
        const st = threeStateRef.current;
        if (!st || !st.renderer) return;

        const rawMatrix =
          args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
        const projMat = new THREE.Matrix4().fromArray(Array.from(rawMatrix));
        const mvp = projMat.clone().multiply(modelTransform);

        st.camera.projectionMatrix = mvp;
        st.camera.matrixWorld.identity();
        st.camera.matrixWorldInverse.identity();
        st.lastMVP.copy(mvp);

        st.renderer.resetState();
        st.renderer.render(st.scene, st.camera);
      },
    };

    const attachCustomLayer = () => {
      if (!map.getSource('ubma-campus-buildings')) {
        map.addSource('ubma-campus-buildings', {
          type: 'geojson',
          data: UBMA_CAMPUS_BUILDINGS_GEOJSON as unknown as GeoJSON.FeatureCollection,
        });
      }

      const firstSymbolId = map
        .getStyle()
        ?.layers?.find((l) => l.type === 'symbol')?.id;

      if (!map.getLayer('ubma-osm-footprints-outline')) {
        map.addLayer(
          {
            id: 'ubma-osm-footprints-outline',
            type: 'line',
            source: 'ubma-campus-buildings',
            paint: {
              'line-color': '#94A3B8',
              'line-width': 1.35,
            },
          },
          firstSymbolId
        );
      }

      if (!map.getLayer('ubma-osm-buildings-3d')) {
        map.addLayer(
          {
            id: 'ubma-osm-buildings-3d',
            type: 'fill-extrusion',
            source: 'ubma-campus-buildings',
            paint: {
              'fill-extrusion-color': '#E5E5EA',
              'fill-extrusion-height': ['min', ['get', 'height'], 1.8],
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.42,
            },
          },
          firstSymbolId
        );
      }

      if (!map.getLayer('ubma-3d-rooms-layer')) {
        map.addLayer(customLayer);
      }
      rebuildRef.current();
    };

    map.on('style.load', attachCustomLayer);

    map.on('error', () => {
      if (
        CARTO_API_KEY &&
        !vectorFallbackTriggeredRef.current &&
        !map.getLayer('ubma-3d-rooms-layer')
      ) {
        vectorFallbackTriggeredRef.current = true;
        map.setStyle(getLineMapStyle(false));
      }
    });

    // Minimalist Apple landmark pills (only Amphis & key landmarks, zero clutter)
    const createdMarkers: maplibregl.Marker[] = [];
    for (const lm of UBMA_CAMPUS_LANDMARKS) {
      if (lm.kind !== 'amphi' && lm.id !== 'les-ag-lm') continue;
      const el = document.createElement('div');
      el.className = 'pointer-events-none select-none';
      const badge = document.createElement('div');
      badge.className =
        lm.kind === 'amphi'
          ? 'rounded-full bg-[#1D1D1F]/75 px-2 py-0.5 text-[9px] font-semibold text-white backdrop-blur-md whitespace-nowrap'
          : 'rounded-full border border-[#E5E5EA] bg-white/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#1D1D1F] shadow-xs backdrop-blur-md whitespace-nowrap';
      badge.textContent = lm.labels[lang];
      el.appendChild(badge);

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(lm.coords)
        .addTo(map);
      createdMarkers.push(marker);
    }
    landmarksRef.current = createdMarkers;

    const raycaster = new THREE.Raycaster();
    const pickRoomAtPoint = (point: { x: number; y: number }): string | null => {
      const st = threeStateRef.current;
      if (!st || st.pickTargets.length === 0) return null;
      const canvas = map.getCanvas();
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const ndcX = (point.x / rect.width) * 2 - 1;
      const ndcY = -(point.y / rect.height) * 2 + 1;

      const invMVP = st.lastMVP.clone().invert();
      const pNear = new THREE.Vector3(ndcX, ndcY, -1).applyMatrix4(invMVP);
      const pFar = new THREE.Vector3(ndcX, ndcY, 1).applyMatrix4(invMVP);
      const dir = pFar.sub(pNear).normalize();

      raycaster.set(pNear, dir);
      const hits = raycaster.intersectObjects(st.pickTargets, false);
      if (hits.length === 0) return null;
      const code = hits[0].object.userData?.roomCode;
      return typeof code === 'string' ? code : null;
    };

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      const hitCode = pickRoomAtPoint(e.point);
      map.getCanvas().style.cursor = hitCode ? 'pointer' : 'grab';
      setHoverPointer(hitCode ? { x: e.point.x, y: e.point.y } : null);
      if (hoveredCodeRef.current !== hitCode) {
        hoveredCodeRef.current = hitCode;
        setHoveredCode(hitCode);
        rebuildRef.current();
      }
    });

    map.on('mouseout', () => {
      setHoverPointer(null);
      if (hoveredCodeRef.current !== null) {
        hoveredCodeRef.current = null;
        setHoveredCode(null);
        rebuildRef.current();
      }
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const hitCode = pickRoomAtPoint(e.point);
      if (!hitCode) {
        setSelectedAmphiCode(null);
        return;
      }

      const {
        salles: curSalles,
        interactionMode: curMode,
        onToggleAllocate: toggleAlloc,
        onToggleMaintenance: toggleMaint,
      } = latestPropsRef.current;

      const room = curSalles.find((s) => s.code === hitCode);
      if (!room) return;
      const geo = getRoomGeoPlacement(room);

      if (geo.isBlockRoom && geo.blockId) {
        setSelectedAmphiCode(null);
        setOpenBlockId(geo.blockId);
      } else {
        setOpenBlockId(null);
        setSelectedAmphiCode(hitCode);
      }

      if (curMode === 'maintenance' && toggleMaint) {
        const maint = isRoomMaintenance(room);
        void toggleMaint(hitCode, maint ? 'DISPONIBLE' : 'MAINTENANCE');
        return;
      }

      if (!isRoomMaintenance(room)) {
        void toggleAlloc(hitCode);
      }
    });

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      for (const mk of landmarksRef.current) mk.remove();
      landmarksRef.current = [];
      for (const mk of blockMarkersRef.current) mk.remove();
      blockMarkersRef.current = [];
      threeStateRef.current?.renderer?.dispose();
      threeStateRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [viewMode, lang]);

  // Clean Icon-based Block Pill Markers on the 4 wings
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode !== 'map') return;

    for (const mk of blockMarkersRef.current) mk.remove();
    blockMarkersRef.current = [];

    for (const block of UBMA_CAMPUS_BLOCKS) {
      const rooms = blockRoomsMap.get(block.id) ?? [];
      if (rooms.length === 0) continue;
      const maintCount = rooms.filter((r) => isRoomMaintenance(r)).length;
      const allocCount = rooms.filter((r) => allocatedSet.has(r.code)).length;
      const isOpen = openBlockId === block.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold shadow-sm backdrop-blur-md transition-all hover:scale-105 cursor-pointer ${
        isOpen
          ? 'border-[#00752E] bg-[#00752E] text-white'
          : 'border-[#E5E5EA] bg-white/92 text-[#1D1D1F] hover:border-[#00752E]'
      }`;

      const nameEl = document.createElement('span');
      nameEl.textContent = ZONE_SHORT_LABELS[block.id][lang];
      btn.appendChild(nameEl);

      const countEl = document.createElement('span');
      countEl.className = `rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold ${
        isOpen ? 'bg-white/25 text-white' : 'bg-[#EAF6EE] text-[#005C24]'
      }`;
      countEl.textContent = `${allocCount}/${rooms.length}`;
      btn.appendChild(countEl);

      if (maintCount > 0) {
        const maintEl = document.createElement('span');
        maintEl.className = 'inline-block h-2 w-2 rounded-full border border-dashed border-[#DC220B] bg-[#FDECEB]';
        btn.appendChild(maintEl);
      }

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setSelectedAmphiCode(null);
        setOpenBlockId((prev) => (prev === block.id ? null : block.id));
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat(block.center)
        .addTo(map);
      blockMarkersRef.current.push(marker);
    }

    return () => {
      for (const mk of blockMarkersRef.current) mk.remove();
      blockMarkersRef.current = [];
    };
  }, [viewMode, lang, blockRoomsMap, allocatedSet, openBlockId]);

  useEffect(() => {
    rebuildRoomMeshes();
  }, [rebuildRoomMeshes]);

  const flyToZone = (zoneId: CampusZoneId) => {
    setZoneFilter(zoneId);
    setSelectedAmphiCode(null);
    setOpenBlockId(zoneId === 'all' ? null : zoneId);
    const preset = UBMA_ZONE_PRESETS.find((z) => z.id === zoneId) ?? UBMA_ZONE_PRESETS[0];
    mapRef.current?.flyTo({
      center: preset.center,
      zoom: preset.zoom,
      pitch: preset.pitch,
      bearing: preset.bearing,
      duration: 750,
      essential: true,
    });
  };

  const resetCampusCamera = () => {
    const preset = UBMA_ZONE_PRESETS[0];
    setZoneFilter('all');
    setOpenBlockId(null);
    setSelectedAmphiCode(null);
    mapRef.current?.flyTo({
      center: preset.center,
      zoom: preset.zoom,
      pitch: preset.pitch,
      bearing: preset.bearing,
      duration: 750,
      essential: true,
    });
  };

  const handleRoomTap = (room: CampusRoomItem) => {
    if (interactionMode === 'maintenance' && onToggleMaintenance) {
      const maint = isRoomMaintenance(room);
      void onToggleMaintenance(room.code, maint ? 'DISPONIBLE' : 'MAINTENANCE');
      return;
    }
    if (!isRoomMaintenance(room)) {
      void onToggleAllocate(room.code);
    }
  };

  const handleDropAction = (target: 'allocate' | 'maintenance' | 'clear') => {
    if (!draggingCode) return;
    const room = salles.find((s) => s.code === draggingCode);
    setDraggingCode(null);
    setDropZoneHover(null);
    if (!room) return;

    const maint = isRoomMaintenance(room);
    const allocated = allocatedSet.has(room.code);

    if (target === 'allocate') {
      if (maint && onToggleMaintenance) {
        void onToggleMaintenance(room.code, 'DISPONIBLE');
      }
      if (!allocated && !maint) {
        void onToggleAllocate(room.code);
      }
    } else if (target === 'maintenance') {
      if (!maint && onToggleMaintenance) {
        void onToggleMaintenance(room.code, 'MAINTENANCE');
      }
    } else if (target === 'clear') {
      if (maint && onToggleMaintenance) {
        void onToggleMaintenance(room.code, 'DISPONIBLE');
      }
      if (allocated) {
        void onToggleAllocate(room.code);
      }
    }
  };

  return (
    <div className="space-y-3" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Single Minimal Apple Canvas */}
      {viewMode === 'map' && (
        <div className="relative overflow-hidden rounded-3xl border border-[#E5E5EA] bg-[#F5F5F7]">
          <div ref={mapContainerRef} className="h-[540px] w-full sm:h-[580px]" />

          {/* Top-Start Apple Floating Pill: Count + Mode Icons + Tiny Visual Key */}
          <div
            className={`absolute top-3 ${
              isRtl ? 'right-3' : 'left-3'
            } z-10 flex flex-wrap items-center gap-1.5 rounded-full border border-[#E5E5EA]/80 bg-white/88 px-2 py-1.5 shadow-sm backdrop-blur-xl`}
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#005C24]">
              <Compass className="h-3.5 w-3.5" />
              {stats.allocatedCount}/{stats.total}
            </span>

            {onToggleMaintenance && (
              <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5">
                <button
                  type="button"
                  onClick={() => setInteractionMode('allocate')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                    interactionMode === 'allocate'
                      ? 'bg-[#00752E] text-white shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Check className="h-3 w-3" />
                  <span>{L.allocateShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInteractionMode('maintenance')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                    interactionMode === 'maintenance'
                      ? 'bg-[#D97706] text-white shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Wrench className="h-3 w-3" />
                  <span>{L.maintShort}</span>
                  {stats.maintenanceCount > 0 && (
                    <span className="font-mono text-[10px]">({stats.maintenanceCount})</span>
                  )}
                </button>
              </div>
            )}

            {/* Ultra-compact visual dot key */}
            <div className="hidden sm:flex items-center gap-1.5 px-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#00752E]" title={L.allocateShort} />
              <span
                className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-[#DC220B]"
                title={L.maintShort}
              />
            </div>
          </div>

          {/* Top-End Apple Floating Pill: Zone Chips + Reset + List Toggle */}
          <div
            className={`absolute top-3 ${
              isRtl ? 'left-3' : 'right-3'
            } z-10 flex items-center gap-1 rounded-full border border-[#E5E5EA]/80 bg-white/88 p-1 shadow-sm backdrop-blur-xl`}
          >
            <div className="hidden md:flex items-center gap-0.5">
              {UBMA_ZONE_PRESETS.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => flyToZone(z.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    zoneFilter === z.id
                      ? 'bg-[#1D1D1F] text-white'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {ZONE_SHORT_LABELS[z.id][lang]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={resetCampusCamera}
              title={L.resetTitle}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              title={L.listTitle}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA] cursor-pointer"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Apple Minimalist Hover Pill (Code + Capacity + Status Icon ONLY) */}
          <AnimatePresence>
            {hoveredRoom && hoverPointer && !draggingCode && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.12 }}
                className="pointer-events-none absolute z-30 flex items-center gap-2 rounded-full border border-[#E5E5EA] bg-white/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-xl"
                style={{
                  left: Math.min(Math.max(hoverPointer.x + 14, 12), 480),
                  top: Math.max(hoverPointer.y - 44, 12),
                }}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isRoomMaintenance(hoveredRoom)
                      ? 'border-2 border-dashed border-[#DC220B]'
                      : allocatedSet.has(hoveredRoom.code)
                        ? 'bg-[#00752E]'
                        : 'bg-[#CBD5E1]'
                  }`}
                />
                <span className="font-mono font-bold text-[#1D1D1F]">{hoveredRoom.code}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D1D1F]">
                  <Users className="h-3 w-3 text-[#00752E]" />
                  {hoveredRoom.capacite}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Apple Maps Swipeable Bottom Sheet for Block Circles ("دوائر القاعات") */}
          <AnimatePresence>
            {openBlockMeta && (
              <motion.div
                key={openBlockMeta.id}
                initial={{ y: 120, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 120, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 160 }}
                dragElastic={0.18}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 55 || info.velocity.y > 300) {
                    setOpenBlockId(null);
                  }
                }}
                className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-xl rounded-3xl border border-[#E5E5EA]/90 bg-white/94 px-4 pb-3.5 pt-2 shadow-2xl backdrop-blur-xl"
              >
                {/* Swipe handle */}
                <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-[#D1D5DB] cursor-grab active:cursor-grabbing" />

                {/* Clean Header: Block Name + Live Hovered Circle Pill + Close */}
                <div className="flex items-center justify-between gap-2 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1D1D1F]">
                      {openBlockMeta.labels[lang]}
                    </span>
                    {hoveredRoom && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]">
                        {hoveredRoom.code} · <Users className="h-2.5 w-2.5 text-[#00752E]" />{' '}
                        {hoveredRoom.capacite}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenBlockId(null)}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Circles Row with Room Number Underneath (Draggable + Clickable) */}
                <div className="flex flex-wrap items-start justify-center gap-3.5 py-1">
                  {openBlockRooms.map((room) => {
                    const geo = getRoomGeoPlacement(room);
                    const maint = isRoomMaintenance(room);
                    const allocated = allocatedSet.has(room.code);
                    const otherCount = (otherAllocatedMap.get(room.code) ?? []).length;
                    const busy = busyRoomCode === room.code;
                    const isDragging = draggingCode === room.code;

                    return (
                      <div
                        key={room.code}
                        onMouseEnter={() => setCircleHoverCode(room.code)}
                        onMouseLeave={() =>
                          setCircleHoverCode((prev) => (prev === room.code ? null : prev))
                        }
                        className="flex flex-col items-center gap-1"
                      >
                        <div className="relative">
                          <button
                            type="button"
                            draggable={!busy}
                            disabled={busy}
                            onDragStart={() => setDraggingCode(room.code)}
                            onDragEnd={() => {
                              setDraggingCode(null);
                              setDropZoneHover(null);
                            }}
                            onClick={() => handleRoomTap(room)}
                            className={`flex h-11 w-11 items-center justify-center rounded-full font-mono text-xs font-bold transition-transform cursor-grab active:cursor-grabbing hover:scale-105 disabled:opacity-50 ${
                              isDragging ? 'scale-90 opacity-50' : ''
                            } ${
                              maint
                                ? 'border-2 border-dashed border-[#DC220B] bg-white/40 text-[#AC1300]'
                                : allocated
                                  ? 'bg-[#00752E] text-white shadow-sm'
                                  : otherCount > 0
                                    ? 'bg-[#0284C7] text-white'
                                    : 'border-2 border-[#CBD5E1] bg-white text-[#1D1D1F] hover:border-[#00752E]'
                            }`}
                          >
                            {maint ? (
                              <Wrench className="h-4 w-4" />
                            ) : allocated ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              room.capacite
                            )}
                          </button>

                          {onToggleMaintenance && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                void onToggleMaintenance(
                                  room.code,
                                  maint ? 'DISPONIBLE' : 'MAINTENANCE'
                                );
                              }}
                              className={`absolute -bottom-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border shadow-xs cursor-pointer ${
                                maint
                                  ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                                  : 'border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#D97706]'
                              }`}
                            >
                              <Wrench className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </div>

                        <span className="font-mono text-[10px] font-bold text-[#1D1D1F]">
                          {geo.shortCode}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Drag-and-Drop Dock (appears prominently when dragging a circle) */}
                <div
                  className={`mt-2.5 grid grid-cols-3 gap-2 transition-all ${
                    draggingCode ? 'opacity-100 scale-100' : 'opacity-70'
                  }`}
                >
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropZoneHover('allocate');
                    }}
                    onDragLeave={() => setDropZoneHover(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropAction('allocate');
                    }}
                    className={`flex items-center justify-center gap-1 rounded-2xl border border-dashed py-1.5 text-[11px] font-semibold transition-colors ${
                      dropZoneHover === 'allocate'
                        ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                        : 'border-[#D1D5DB] bg-[#FBFBFD] text-[#6E6E73]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 text-[#00752E]" />
                    <span>{currentDept ? currentDept.code : L.dropAllocate}</span>
                  </div>

                  {onToggleMaintenance && (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropZoneHover('maintenance');
                      }}
                      onDragLeave={() => setDropZoneHover(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropAction('maintenance');
                      }}
                      className={`flex items-center justify-center gap-1 rounded-2xl border border-dashed py-1.5 text-[11px] font-semibold transition-colors ${
                        dropZoneHover === 'maintenance'
                          ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                          : 'border-[#D1D5DB] bg-[#FBFBFD] text-[#6E6E73]'
                      }`}
                    >
                      <Wrench className="h-3.5 w-3.5 text-[#D97706]" />
                      <span>{L.dropMaint}</span>
                    </div>
                  )}

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropZoneHover('clear');
                    }}
                    onDragLeave={() => setDropZoneHover(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropAction('clear');
                    }}
                    className={`flex items-center justify-center gap-1 rounded-2xl border border-dashed py-1.5 text-[11px] font-semibold transition-colors ${
                      dropZoneHover === 'clear'
                        ? 'border-[#1D1D1F] bg-[#F5F5F7] text-[#1D1D1F]'
                        : 'border-[#D1D5DB] bg-[#FBFBFD] text-[#6E6E73]'
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{L.dropClear}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Apple Floating Pill for Standalone Amphi Selection */}
          <AnimatePresence>
            {selectedAmphiRoom && !openBlockMeta && (
              <motion.div
                key={selectedAmphiRoom.code}
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 60, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 90 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 40) setSelectedAmphiCode(null);
                }}
                className="absolute inset-x-4 bottom-3 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-2 rounded-full border border-[#E5E5EA] bg-white/95 px-3.5 py-2 shadow-xl backdrop-blur-xl"
              >
                {(() => {
                  const maint = isRoomMaintenance(selectedAmphiRoom);
                  const allocated = allocatedSet.has(selectedAmphiRoom.code);
                  const busy = busyRoomCode === selectedAmphiRoom.code;

                  return (
                    <>
                      <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                        {selectedAmphiRoom.code}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D1D1F]">
                        <Users className="h-3 w-3 text-[#00752E]" />
                        {selectedAmphiRoom.capacite}
                      </span>

                      <button
                        type="button"
                        disabled={busy || maint}
                        onClick={() => void onToggleAllocate(selectedAmphiRoom.code)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-45 cursor-pointer ${
                          allocated
                            ? 'bg-[#00752E] text-white'
                            : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EAF6EE]'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{L.allocateShort}</span>
                      </button>

                      {onToggleMaintenance && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onToggleMaintenance(
                              selectedAmphiRoom.code,
                              maint ? 'DISPONIBLE' : 'MAINTENANCE'
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-45 cursor-pointer ${
                            maint
                              ? 'bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#D97706]'
                              : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#D97706]'
                          }`}
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          <span>{L.maintShort}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedAmphiCode(null)}
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  );
                })()}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Minimal List View */}
      {viewMode === 'list' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-[#005C24]">
              {stats.allocatedCount}/{stats.total}
            </span>
            {!webglError && (
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>{L.mapTitle}</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {visibleSalles.map((room) => {
              const maint = isRoomMaintenance(room);
              const allocated = allocatedSet.has(room.code);
              const busy = busyRoomCode === room.code;
              return (
                <div key={room.code} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy || (interactionMode === 'allocate' && maint)}
                    onClick={() => handleRoomTap(room)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-mono cursor-pointer transition-colors disabled:cursor-not-allowed ${
                      maint
                        ? 'border-2 border-dashed border-[#DC220B] bg-transparent text-[#AC1300]'
                        : allocated
                          ? 'border-[#00752E] bg-[#00752E] text-white'
                          : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA]'
                    }`}
                  >
                    {room.code} · {room.capacite} {maint ? '🔧' : allocated ? '✓' : ''}
                  </button>
                  {onToggleMaintenance && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onToggleMaintenance(room.code, maint ? 'DISPONIBLE' : 'MAINTENANCE')
                      }
                      className={`rounded-full p-1.5 cursor-pointer ${
                        maint ? 'bg-[#EAF6EE] text-[#00752E]' : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      <Wrench className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
