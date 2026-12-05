// Real OpenStreetMap campus data for Université Badji Mokhtar - Annaba (Pôle Universitaire de Sidi Amar)
// Focused on Les AG / Faculté des Sciences / Faculté des Sciences de la Terre / Amphie 1 & 2 (way 397372513, 427829788, 427829789)

import type { Lang } from '@/i18n/dictionaries';

export type CampusZoneId = 'all' | 'les_ag_ne' | 'les_ag_se' | 'les_ag_sw' | 'annexe_nw';
export type CampusBlockId = Exclude<CampusZoneId, 'all'>;

export interface CampusLandmark {
  id: string;
  coords: [number, number];
  labels: Record<Lang, string>;
  kind: 'rectorat' | 'faculty' | 'dept' | 'library' | 'amphi';
}

export interface CampusZonePreset {
  id: CampusZoneId;
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  labels: Record<Lang, string>;
}

export interface CampusBlockMeta {
  id: CampusBlockId;
  center: [number, number];
  widthM: number;
  depthM: number;
  heightM: number;
  angleDeg: number;
  labels: Record<Lang, string>;
  subtitle: Record<Lang, string>;
}

export interface RoomGeoPlacement {
  lng: number;
  lat: number;
  widthM: number;
  depthM: number;
  heightM: number;
  angleDeg: number;
  shape: 'amphi' | 'block_room';
  isBlockRoom: boolean;
  blockId: CampusBlockId | null;
  shortCode: string;
  buildingLabels: Record<Lang, string>;
}

// Centered directly on Les AG / Faculté des Sciences / Amphie 1 & 2 U-shaped complex
export const UBMA_SIDI_AMAR_CENTER: [number, number] = [7.71618, 36.81176];

export const UBMA_CAMPUS_BOUNDS: [[number, number], [number, number]] = [
  [7.7115, 36.8095],
  [7.7225, 36.8176],
];

export const UBMA_CAMPUS_LANDMARKS: CampusLandmark[] = [
  {
    id: 'amphie-1-lm',
    coords: [7.71600, 36.81234],
    labels: { ar: 'المدرج 1 (Amphie 1)', fr: 'Amphie 1', en: 'Amphie 1' },
    kind: 'amphi',
  },
  {
    id: 'amphie-2-lm',
    coords: [7.71620, 36.81222],
    labels: { ar: 'المدرج 2 (Amphie 2)', fr: 'Amphie 2', en: 'Amphie 2' },
    kind: 'amphi',
  },
  {
    id: 'les-ag-lm',
    coords: [7.71616, 36.81186],
    labels: { ar: 'قسم العلوم والتكنولوجيا (Les AG)', fr: 'Dépt. Sciences & Tech (Les AG)', en: 'Dept. Sciences & Tech (Les AG)' },
    kind: 'dept',
  },
  {
    id: 'fac-sciences-lm',
    coords: [7.71676, 36.81168],
    labels: { ar: 'كلية العلوم', fr: 'Faculté Sciences', en: 'Faculty of Sciences' },
    kind: 'faculty',
  },
  {
    id: 'terre-lm',
    coords: [7.71590, 36.81148],
    labels: { ar: 'كلية علوم الأرض', fr: 'Faculté Sciences de la Terre', en: 'Earth Sciences Faculty' },
    kind: 'faculty',
  },
  {
    id: 'biblio',
    coords: [7.718876, 36.811748],
    labels: { ar: 'المكتبة المركزية', fr: 'Bibliothèque Centrale', en: 'Central Library' },
    kind: 'library',
  },
  {
    id: 'rectorat',
    coords: [7.720368, 36.814148],
    labels: { ar: 'رئاسة الجامعة', fr: 'Rectorat UBMA', en: 'UBMA Rectorate' },
    kind: 'rectorat',
  },
];

export const UBMA_ZONE_PRESETS: CampusZonePreset[] = [
  {
    id: 'all',
    center: [7.71618, 36.81176],
    zoom: 17.85,
    pitch: 48,
    bearing: -15,
    labels: { ar: 'مجمع Les AG والمدرجات', fr: 'Complexe Les AG & Amphis', en: 'Les AG & Amphis' },
  },
  {
    id: 'les_ag_ne',
    center: [7.71642, 36.81198],
    zoom: 18.45,
    pitch: 50,
    bearing: -15,
    labels: { ar: 'بلوك العلوم والتكنولوجيا (Les AG)', fr: 'Bloc Sciences & Tech (NE)', en: 'Sciences & Tech Block' },
  },
  {
    id: 'les_ag_se',
    center: [7.71656, 36.81150],
    zoom: 18.45,
    pitch: 50,
    bearing: -15,
    labels: { ar: 'بلوك كلية العلوم والرياضيات', fr: 'Bloc Faculté Sciences (SE)', en: 'Sciences & Math Block' },
  },
  {
    id: 'les_ag_sw',
    center: [7.71594, 36.81160],
    zoom: 18.45,
    pitch: 50,
    bearing: -15,
    labels: { ar: 'بلوك علوم الأرض والمخابر', fr: 'Bloc Sciences de la Terre (SW)', en: 'Earth Sciences & Labs' },
  },
  {
    id: 'annexe_nw',
    center: [7.71530, 36.81196],
    zoom: 18.3,
    pitch: 50,
    bearing: -15,
    labels: { ar: 'البلوك الغربي والمدرجات', fr: 'Bloc Annexe Ouest', en: 'West Annex Block' },
  },
];

// Exact 4 Wings/Blocks matching WAY 397372513 (U-shaped Les AG) and WAY 427829785 (West Annex)
export const UBMA_CAMPUS_BLOCKS: CampusBlockMeta[] = [
  {
    id: 'les_ag_ne',
    center: [7.71653, 36.81193],
    widthM: 46,
    depthM: 14,
    heightM: 11,
    angleDeg: -40,
    labels: { ar: 'بلوك الإعلام الآلي (Les AG)', fr: 'Bloc Info · Les AG (NE)', en: 'CS Block · Les AG (NE)' },
    subtitle: { ar: 'الجناح الشمالي الشرقي', fr: 'Aile Nord-Est', en: 'North-East Wing' },
  },
  {
    id: 'les_ag_se',
    center: [7.71658, 36.81150],
    widthM: 58,
    depthM: 15,
    heightM: 11,
    angleDeg: 47.5,
    labels: { ar: 'بلوك كلية العلوم والرياضيات', fr: 'Bloc Math · Faculté Sciences', en: 'Math Block · Sciences' },
    subtitle: { ar: 'الجناح الجنوبي الشرقي', fr: 'Aile Sud-Est', en: 'South-East Wing' },
  },
  {
    id: 'les_ag_sw',
    center: [7.71596, 36.81162],
    widthM: 70,
    depthM: 15,
    heightM: 12,
    angleDeg: -42,
    labels: { ar: 'بلوك المخابر وعلوم الأرض', fr: 'Bloc TP · Sciences Terre (SW)', en: 'TP Labs · Earth Sciences' },
    subtitle: { ar: 'الجناح الجنوبي الغربي', fr: 'Aile Sud-Ouest', en: 'South-West Wing' },
  },
  {
    id: 'annexe_nw',
    center: [7.71526, 36.81201],
    widthM: 34,
    depthM: 20,
    heightM: 11,
    angleDeg: -42,
    labels: { ar: 'البلوك الغربي والمخابر', fr: 'Bloc Annexe Ouest', en: 'West Annex Block' },
    subtitle: { ar: 'الجناح الغربي المجاور', fr: 'Bâtiment Ouest', en: 'West Building' },
  },
];

const BLOCK_MAP = new Map<CampusBlockId, CampusBlockMeta>(
  UBMA_CAMPUS_BLOCKS.map((b) => [b.id, b])
);

const AMPHI_LABELS: Record<Lang, string> = {
  ar: 'المدرجات المستقلة — سيدي عمار',
  fr: 'Amphithéâtres — Sidi Amar',
  en: 'Lecture Halls — Sidi Amar',
};

function offsetAlongWing(
  center: [number, number],
  angleDeg: number,
  alongM: number,
  acrossM: number
): [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  const dxM = alongM * Math.cos(rad) - acrossM * Math.sin(rad);
  const dyM = alongM * Math.sin(rad) + acrossM * Math.cos(rad);
  return [center[0] + dxM / 89000, center[1] + dyM / 111000];
}

function makeBlockRoom(
  blockId: CampusBlockId,
  alongM: number,
  acrossM: number,
  shortCode: string,
  heightM = 10
): Omit<RoomGeoPlacement, 'buildingLabels'> {
  const blk = BLOCK_MAP.get(blockId)!;
  const [lng, lat] = offsetAlongWing(blk.center, blk.angleDeg, alongM, acrossM);
  return {
    lng,
    lat,
    widthM: 8.2,
    depthM: 6.4,
    heightM,
    angleDeg: blk.angleDeg,
    shape: 'block_room',
    isBlockRoom: true,
    blockId,
    shortCode,
  };
}

// Exact positions aligned to the real satellite map of Les AG + Amphie 1 & 2
export const UBMA_ROOM_GEO_MAP: Record<string, Omit<RoomGeoPlacement, 'buildingLabels'>> = {
  // Standalone Amphitheaters matching the real roofs on the satellite photo:
  // Amphie 1 (way 427829788) & Amphie 2 (way 427829789)
  'AMPHI-A': {
    lng: 7.716026,
    lat: 36.812232,
    widthM: 18,
    depthM: 15,
    heightM: 13,
    angleDeg: -41,
    shape: 'amphi',
    isBlockRoom: false,
    blockId: null,
    shortCode: 'A1',
  },
  'AMPHI-B': {
    lng: 7.716183,
    lat: 36.812124,
    widthM: 18,
    depthM: 15,
    heightM: 13,
    angleDeg: -41,
    shape: 'amphi',
    isBlockRoom: false,
    blockId: null,
    shortCode: 'A2',
  },
  // Amphie 3 (way 427829787 immediately NW of Amphie 1 along the parking street)
  'AMPHI-C': {
    lng: 7.715763,
    lat: 36.812527,
    widthM: 22,
    depthM: 18,
    heightM: 14,
    angleDeg: -41,
    shape: 'amphi',
    isBlockRoom: false,
    blockId: null,
    shortCode: 'AC',
  },
  // Amphie 4 & 5 (way 427829784 SW block & way 427829790/397372479)
  'AMPHI-D': {
    lng: 7.71506,
    lat: 36.81154,
    widthM: 21,
    depthM: 17,
    heightM: 13,
    angleDeg: -42,
    shape: 'amphi',
    isBlockRoom: false,
    blockId: null,
    shortCode: 'AD',
  },
  'AMPHI-E': {
    lng: 7.71546,
    lat: 36.81102,
    widthM: 20,
    depthM: 16,
    heightM: 12,
    angleDeg: -42,
    shape: 'amphi',
    isBlockRoom: false,
    blockId: null,
    shortCode: 'AE',
  },

  // Block 1: NE Wing of Les AG (Sciences & Tech / Info TD rooms)
  'SALLE-I01': makeBlockRoom('les_ag_ne', -16, -3.2, 'I01'),
  'SALLE-I02': makeBlockRoom('les_ag_ne', -6, -3.2, 'I02'),
  'SALLE-I03': makeBlockRoom('les_ag_ne', 4, -3.2, 'I03'),
  'SALLE-I04': makeBlockRoom('les_ag_ne', 14, -3.2, 'I04'),
  'SALLE-I05': makeBlockRoom('les_ag_ne', -11, 3.4, 'I05'),
  'SALLE-I06': makeBlockRoom('les_ag_ne', 4, 3.4, 'I06'),

  // Block 2: SE Base Wing of Les AG (Faculté Sciences / Math rooms — M01 in maintenance!)
  'SALLE-M01': makeBlockRoom('les_ag_se', -20, -3.4, 'M01', 10.5),
  'SALLE-M02': makeBlockRoom('les_ag_se', -10, -3.4, 'M02'),
  'SALLE-M03': makeBlockRoom('les_ag_se', 0, -3.4, 'M03'),
  'SALLE-M04': makeBlockRoom('les_ag_se', 10, -3.4, 'M04', 10.5),
  'SALLE-M05': makeBlockRoom('les_ag_se', 20, -3.4, 'M05'),
  'SALLE-M06': makeBlockRoom('les_ag_se', 0, 3.5, 'M06'),

  // Block 3: SW Wing of Les AG (Sciences de la Terre / TP & Labos)
  'SALLE-TP1': makeBlockRoom('les_ag_sw', -25, -3.5, 'TP1', 10.5),
  'SALLE-TP2': makeBlockRoom('les_ag_sw', -15, -3.5, 'TP2', 10.5),
  'LABO-03': makeBlockRoom('les_ag_sw', -5, -3.5, 'L03', 10.5),
  'LABO-04': makeBlockRoom('les_ag_sw', 5, -3.5, 'L04', 10.5),
  'LABO-05': makeBlockRoom('les_ag_sw', 15, -3.5, 'L05', 10.5),
  'SALLE-I07': makeBlockRoom('les_ag_sw', 25, -3.5, 'I07'),

  // Block 4: West Annex Block (way 427829785)
  'SALLE-I08': makeBlockRoom('annexe_nw', -11, -5.2, 'I08'),
  'SALLE-I09': makeBlockRoom('annexe_nw', 0, -5.2, 'I09'),
  'SALLE-I10': makeBlockRoom('annexe_nw', 11, -5.2, 'I10'),
  'SALLE-I11': makeBlockRoom('annexe_nw', -11, 2.2, 'I11'),
  'SALLE-I12': makeBlockRoom('annexe_nw', 0, 2.2, 'I12'),
  'LABO-01': makeBlockRoom('annexe_nw', 11, 2.2, 'L01', 10.5),
  'LABO-02': makeBlockRoom('annexe_nw', -11, 8.8, 'L02', 10.5),
  'LABO-06': makeBlockRoom('annexe_nw', 0, 8.8, 'L06', 10.5),
  'LABO-07': makeBlockRoom('annexe_nw', 11, 8.8, 'L07', 10.5),
};

export function inferBlockFromBuilding(batiment?: string | null): CampusBlockId {
  const b = (batiment ?? '').toLowerCase();
  if (b.includes('math')) return 'les_ag_se';
  if (b.includes('nouveau') || b.includes('pole') || b.includes('pôle')) return 'annexe_nw';
  if (b.includes('central')) return 'les_ag_sw';
  return 'les_ag_ne';
}

export function getRoomGeoPlacement(room: {
  code: string;
  batiment?: string | null;
  type?: string;
  capacite?: number;
}): RoomGeoPlacement {
  const exact = UBMA_ROOM_GEO_MAP[room.code.toUpperCase()];
  if (exact) {
    return {
      ...exact,
      buildingLabels: exact.blockId ? BLOCK_MAP.get(exact.blockId)!.labels : AMPHI_LABELS,
    };
  }
  const blockId = inferBlockFromBuilding(room.batiment);
  const blk = BLOCK_MAP.get(blockId)!;
  let hash = 0;
  for (let i = 0; i < room.code.length; i += 1) {
    hash = (hash * 31 + room.code.charCodeAt(i)) | 0;
  }
  const along = ((Math.abs(hash) % 5) - 2) * 9;
  const across = ((Math.abs(hash >> 3) % 3) - 1) * 4;
  const [lng, lat] = offsetAlongWing(blk.center, blk.angleDeg, along, across);
  const isAmphi = room.type === 'AMPHI';
  return {
    lng,
    lat,
    widthM: isAmphi ? 18 : 8.2,
    depthM: isAmphi ? 15 : 6.4,
    heightM: isAmphi ? 13 : 10,
    angleDeg: blk.angleDeg,
    shape: isAmphi ? 'amphi' : 'block_room',
    isBlockRoom: !isAmphi,
    blockId: isAmphi ? null : blockId,
    shortCode: room.code.replace(/^(SALLE-|AMPHI-|LABO-)/i, ''),
    buildingLabels: isAmphi ? AMPHI_LABELS : blk.labels,
  };
}

export const UBMA_CAMPUS_BUILDINGS_GEOJSON = {"type":"FeatureCollection","features":[{"type":"Feature","properties":{"osmId":302569864,"name":"Rectorat","height":20},"geometry":{"type":"Polygon","coordinates":[[[7.720071,36.814132],[7.72022,36.814371],[7.720353,36.814318],[7.720478,36.81435],[7.720555,36.814212],[7.72049,36.81417],[7.720507,36.814143],[7.72051,36.814113],[7.720487,36.814095],[7.720451,36.814078],[7.72043,36.814045],[7.720437,36.814018],[7.720252,36.81397],[7.720201,36.814072],[7.720071,36.814132]]]}},{"type":"Feature","properties":{"osmId":319161874,"name":"C.I.M de U.B.M.A","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717163,36.810025],[7.717406,36.810169],[7.717327,36.810239],[7.717083,36.810084],[7.717163,36.810025]]]}},{"type":"Feature","properties":{"osmId":397372418,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713578,36.812791],[7.713384,36.812476],[7.713083,36.812607],[7.713143,36.812692],[7.713333,36.812609],[7.713427,36.812759],[7.712949,36.812955],[7.712996,36.813031],[7.713578,36.812791]]]}},{"type":"Feature","properties":{"osmId":397372419,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713792,36.816912],[7.713585,36.816624],[7.713942,36.816435],[7.713998,36.816487],[7.714087,36.816506],[7.714154,36.816474],[7.714264,36.81662],[7.714087,36.816704],[7.714197,36.816848],[7.713985,36.816946],[7.713945,36.816897],[7.713859,36.81688],[7.713792,36.816912]]]}},{"type":"Feature","properties":{"osmId":397372420,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718836,36.810114],[7.718973,36.810303],[7.719037,36.810271],[7.719276,36.810608],[7.719217,36.810636],[7.719354,36.810825],[7.719458,36.810775],[7.719431,36.810739],[7.719589,36.810664],[7.719504,36.810554],[7.719351,36.810625],[7.719332,36.810599],[7.719396,36.810572],[7.719361,36.810528],[7.719509,36.810455],[7.719431,36.810352],[7.719286,36.810421],[7.719233,36.810352],[7.719391,36.810282],[7.719308,36.810172],[7.719155,36.810249],[7.719128,36.810213],[7.719072,36.810241],[7.719048,36.810206],[7.719192,36.810138],[7.719117,36.810037],[7.718967,36.810103],[7.718938,36.810062],[7.718836,36.810114]]]}},{"type":"Feature","properties":{"osmId":397372421,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717005,36.817153],[7.716675,36.816717],[7.716576,36.816768],[7.716911,36.817202],[7.717005,36.817153]]]}},{"type":"Feature","properties":{"osmId":397372422,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714168,36.814178],[7.713751,36.814361],[7.713679,36.814251],[7.714089,36.814071],[7.714168,36.814178]]]}},{"type":"Feature","properties":{"osmId":397372423,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712472,36.812579],[7.712172,36.812458],[7.712129,36.812454],[7.712091,36.812439],[7.711989,36.812463],[7.71197,36.812495],[7.711938,36.812519],[7.711871,36.812626],[7.71185,36.812622],[7.711796,36.81271],[7.711861,36.812738],[7.711839,36.812776],[7.711887,36.812848],[7.712078,36.812922],[7.712062,36.81295],[7.712099,36.812965],[7.712129,36.812916],[7.712169,36.812905],[7.712231,36.812927],[7.712276,36.812914],[7.712306,36.812869],[7.712341,36.812856],[7.712402,36.812882],[7.712421,36.812856],[7.712397,36.812843],[7.712488,36.812697],[7.712405,36.812665],[7.712472,36.812579]]]}},{"type":"Feature","properties":{"osmId":397372425,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716383,36.816781],[7.716281,36.816744],[7.716257,36.816786],[7.715895,36.816685],[7.715852,36.816775],[7.716182,36.816873],[7.716254,36.81688],[7.716305,36.816865],[7.716345,36.816837],[7.716383,36.816781]]]}},{"type":"Feature","properties":{"osmId":397372426,"name":"Département de Biologie","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713067,36.817187],[7.713118,36.817256],[7.713671,36.816974],[7.713633,36.816923],[7.713609,36.816936],[7.713438,36.816693],[7.712899,36.816961],[7.712948,36.817027],[7.713234,36.81689],[7.713352,36.817047],[7.713067,36.817187]]]}},{"type":"Feature","properties":{"osmId":397372427,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720534,36.812917],[7.720315,36.812632],[7.72042,36.81258],[7.720643,36.812859],[7.720534,36.812917]]]}},{"type":"Feature","properties":{"osmId":397372429,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713446,36.813678],[7.713459,36.813517],[7.713287,36.813504],[7.713274,36.813661],[7.713446,36.813678]]]}},{"type":"Feature","properties":{"osmId":397372430,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715455,36.816682],[7.715323,36.816626],[7.715294,36.816588],[7.715275,36.816541],[7.715283,36.8165],[7.715313,36.816463],[7.715353,36.816442],[7.715404,36.816435],[7.715455,36.816448],[7.71549,36.816476],[7.715514,36.816515],[7.715511,36.816588],[7.71549,36.816637],[7.715455,36.816682]]]}},{"type":"Feature","properties":{"osmId":397372431,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71678,36.817189],[7.716839,36.817277],[7.716769,36.817305],[7.716694,36.817312],[7.71663,36.817294],[7.716597,36.817268],[7.716431,36.817037],[7.716423,36.816994],[7.716439,36.816953],[7.716469,36.816925],[7.716527,36.816893],[7.716589,36.816972],[7.716557,36.816989],[7.71656,36.817026],[7.71671,36.817204],[7.716734,36.81721],[7.71678,36.817189]]]}},{"type":"Feature","properties":{"osmId":397372432,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718288,36.81321],[7.718167,36.813528],[7.71777,36.813422],[7.717792,36.813384],[7.717749,36.813317],[7.717684,36.813296],[7.717749,36.813128],[7.717945,36.813178],[7.718001,36.813021],[7.718199,36.813077],[7.718172,36.813128],[7.718228,36.813192],[7.718288,36.81321]]]}},{"type":"Feature","properties":{"osmId":397372433,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715189,36.816324],[7.715137,36.816297],[7.715117,36.816259],[7.715082,36.816236],[7.715026,36.816218],[7.714956,36.816178],[7.714932,36.816199],[7.714937,36.816227],[7.714972,36.816244],[7.714953,36.816279],[7.715074,36.816354],[7.715103,36.816336],[7.715141,36.81635],[7.71517,36.816345],[7.715189,36.816324]]]}},{"type":"Feature","properties":{"osmId":397372434,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712673,36.813315],[7.712644,36.813481],[7.712818,36.8135],[7.712842,36.813337],[7.712673,36.813315]]]}},{"type":"Feature","properties":{"osmId":397372435,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713456,36.815018],[7.713368,36.815291],[7.713489,36.815314],[7.713572,36.815046],[7.713456,36.815018]]]}},{"type":"Feature","properties":{"osmId":397372436,"name":"University Poste","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721161,36.812707],[7.720796,36.812883],[7.720721,36.812793],[7.721081,36.812619],[7.721161,36.812707]]]}},{"type":"Feature","properties":{"osmId":397372438,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716534,36.814505],[7.716094,36.813848],[7.715947,36.813916],[7.716384,36.814567],[7.716534,36.814505]]]}},{"type":"Feature","properties":{"osmId":397372439,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714757,36.813884],[7.714355,36.814056],[7.714277,36.813942],[7.714682,36.813775],[7.714757,36.813884]]]}},{"type":"Feature","properties":{"osmId":397372443,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712978,36.815885],[7.712684,36.81604],[7.712601,36.815933],[7.712478,36.815995],[7.7123,36.815783],[7.712416,36.815722],[7.712308,36.815591],[7.712593,36.815439],[7.712978,36.815885]]]}},{"type":"Feature","properties":{"osmId":397372444,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715207,36.814226],[7.715848,36.815208],[7.716069,36.815117],[7.715441,36.81413],[7.715207,36.814226]]]}},{"type":"Feature","properties":{"osmId":397372445,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714631,36.814507],[7.714521,36.814872],[7.714674,36.8149],[7.714781,36.814539],[7.714631,36.814507]]]}},{"type":"Feature","properties":{"osmId":397372446,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713894,36.814706],[7.713813,36.814971],[7.713942,36.814994],[7.71402,36.814728],[7.713894,36.814706]]]}},{"type":"Feature","properties":{"osmId":397372447,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721178,36.816344],[7.72077,36.815717],[7.721146,36.815552],[7.721289,36.815759],[7.721356,36.815854],[7.721559,36.816177],[7.721178,36.816344]]]}},{"type":"Feature","properties":{"osmId":397372448,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712233,36.814374],[7.711764,36.814561],[7.711818,36.814644],[7.712284,36.814456],[7.712233,36.814374]]]}},{"type":"Feature","properties":{"osmId":397372449,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719026,36.81282],[7.718935,36.812678],[7.718441,36.812884],[7.718535,36.813028],[7.719026,36.81282]]]}},{"type":"Feature","properties":{"osmId":397372450,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716219,36.810676],[7.71557,36.810084],[7.715779,36.809935],[7.716418,36.810545],[7.716219,36.810676]]]}},{"type":"Feature","properties":{"osmId":397372451,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720296,36.81207],[7.720199,36.81196],[7.720481,36.811801],[7.720583,36.811913],[7.720296,36.81207]]]}},{"type":"Feature","properties":{"osmId":397372452,"name":"Electronique Departmenet","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718606,36.814979],[7.718423,36.814691],[7.718316,36.814734],[7.718284,36.8147],[7.717946,36.814842],[7.717967,36.81488],[7.717855,36.814928],[7.718032,36.815215],[7.718606,36.814979]]]}},{"type":"Feature","properties":{"osmId":397372453,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712695,36.814758],[7.712056,36.815001],[7.712027,36.81496],[7.711828,36.815033],[7.711777,36.814947],[7.71197,36.814879],[7.711997,36.814924],[7.712643,36.814679],[7.712695,36.814758]]]}},{"type":"Feature","properties":{"osmId":397372454,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720565,36.815706],[7.720697,36.815378],[7.720275,36.815257],[7.720254,36.815306],[7.720219,36.8153],[7.720192,36.815362],[7.720115,36.815347],[7.720056,36.815506],[7.720249,36.815551],[7.720184,36.815719],[7.720391,36.815762],[7.720412,36.815702],[7.720447,36.815712],[7.720466,36.815685],[7.720565,36.815706]]]}},{"type":"Feature","properties":{"osmId":397372455,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720896,36.814681],[7.720971,36.814793],[7.721,36.814782],[7.721027,36.814784],[7.721046,36.814805],[7.721038,36.814836],[7.721008,36.814848],[7.721226,36.815177],[7.721258,36.815162],[7.721279,36.815166],[7.721301,36.815185],[7.721298,36.815218],[7.721277,36.815233],[7.721352,36.815344],[7.720974,36.815503],[7.720904,36.815402],[7.721169,36.815293],[7.721191,36.815256],[7.721164,36.815216],[7.721118,36.815198],[7.720861,36.815314],[7.720807,36.815224],[7.721113,36.815089],[7.721092,36.815057],[7.721033,36.815087],[7.720995,36.815027],[7.721051,36.815001],[7.72103,36.814975],[7.720724,36.815112],[7.720657,36.81502],[7.72092,36.814902],[7.720931,36.814874],[7.720901,36.814825],[7.720853,36.814821],[7.720585,36.814943],[7.720529,36.814853],[7.720896,36.814681]]]}},{"type":"Feature","properties":{"osmId":397372456,"name":"Amphi 23","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719771,36.810774],[7.719402,36.810951],[7.719507,36.811086],[7.719598,36.811041],[7.719569,36.811003],[7.719848,36.810867],[7.719771,36.810774]]]}},{"type":"Feature","properties":{"osmId":397372457,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71649,36.813103],[7.716171,36.813435],[7.716058,36.813373],[7.716385,36.81304],[7.71649,36.813103]]]}},{"type":"Feature","properties":{"osmId":397372459,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719574,36.811276],[7.719065,36.811518],[7.718979,36.811394],[7.719486,36.811151],[7.719574,36.811276]]]}},{"type":"Feature","properties":{"osmId":397372460,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718791,36.810174],[7.718931,36.810367],[7.718815,36.810417],[7.718789,36.810375],[7.718633,36.810444],[7.718561,36.810333],[7.718716,36.810262],[7.718687,36.810219],[7.718791,36.810174]]]}},{"type":"Feature","properties":{"osmId":397372461,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716747,36.813569],[7.717217,36.814316],[7.71697,36.814413],[7.716503,36.813672],[7.716747,36.813569]]]}},{"type":"Feature","properties":{"osmId":397372464,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713301,36.812351],[7.7131,36.81204],[7.712515,36.81228],[7.712569,36.81236],[7.713038,36.812164],[7.713137,36.812319],[7.712952,36.812396],[7.713006,36.812474],[7.713301,36.812351]]]}},{"type":"Feature","properties":{"osmId":397372465,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712598,36.814582],[7.712467,36.814383],[7.712359,36.814423],[7.712494,36.814623],[7.712598,36.814582]]]}},{"type":"Feature","properties":{"osmId":397372467,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712571,36.813524],[7.712542,36.813698],[7.712366,36.813676],[7.712397,36.813507],[7.712571,36.813524]]]}},{"type":"Feature","properties":{"osmId":397372468,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714915,36.814501],[7.714792,36.814866],[7.714948,36.814898],[7.715068,36.814539],[7.714915,36.814501]]]}},{"type":"Feature","properties":{"osmId":397372469,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716907,36.813697],[7.716812,36.813538],[7.717299,36.813343],[7.717335,36.813328],[7.717426,36.813485],[7.716907,36.813697]]]}},{"type":"Feature","properties":{"osmId":397372471,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719081,36.810749],[7.718939,36.810811],[7.718888,36.810816],[7.718839,36.810835],[7.718818,36.810863],[7.71881,36.810899],[7.718834,36.810947],[7.71888,36.810983],[7.718933,36.810955],[7.718958,36.810955],[7.718984,36.810942],[7.719014,36.810916],[7.719161,36.810846],[7.719081,36.810749]]]}},{"type":"Feature","properties":{"osmId":397372473,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719547,36.81298],[7.719292,36.812604],[7.719456,36.812534],[7.71971,36.812912],[7.719547,36.81298]]]}},{"type":"Feature","properties":{"osmId":397372475,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718539,36.811719],[7.718532,36.811654],[7.718508,36.811615],[7.71847,36.811594],[7.718417,36.811576],[7.718357,36.81157],[7.718301,36.811585],[7.718156,36.811658],[7.718121,36.811686],[7.718138,36.811707],[7.718113,36.811725],[7.718129,36.81174],[7.718105,36.811748],[7.718049,36.81175],[7.717987,36.811804],[7.718003,36.811834],[7.717861,36.811905],[7.717934,36.812006],[7.718004,36.811976],[7.718014,36.811999],[7.718052,36.812004],[7.718046,36.812034],[7.718081,36.812036],[7.71806,36.812062],[7.718097,36.812064],[7.718095,36.812098],[7.718121,36.812098],[7.718111,36.812124],[7.718154,36.812128],[7.718132,36.812156],[7.718178,36.812158],[7.718159,36.812186],[7.718218,36.812201],[7.71825,36.812195],[7.718296,36.81221],[7.718339,36.812214],[7.718398,36.812268],[7.718473,36.81227],[7.718492,36.812227],[7.718545,36.812201],[7.718553,36.812223],[7.718631,36.812238],[7.718773,36.812165],[7.718808,36.812113],[7.718813,36.812062],[7.718819,36.812021],[7.718789,36.811974],[7.718765,36.811939],[7.718776,36.811911],[7.718942,36.811825],[7.718757,36.811607],[7.718539,36.811719]]]}},{"type":"Feature","properties":{"osmId":397372479,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715068,36.81111],[7.71586,36.810535],[7.716031,36.810687],[7.715237,36.81126],[7.715068,36.81111]]]}},{"type":"Feature","properties":{"osmId":397372480,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71535,36.816723],[7.715245,36.816702],[7.715235,36.816744],[7.715237,36.8168],[7.715269,36.816835],[7.71532,36.816865],[7.715597,36.816936],[7.715643,36.816938],[7.715699,36.816931],[7.715731,36.816912],[7.715771,36.816876],[7.715787,36.816833],[7.715683,36.816807],[7.715661,36.816856],[7.715329,36.81677],[7.71535,36.816723]]]}},{"type":"Feature","properties":{"osmId":397372481,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713703,36.81536],[7.713784,36.815078],[7.71391,36.815104],[7.713824,36.815383],[7.713703,36.81536]]]}},{"type":"Feature","properties":{"osmId":397372483,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719714,36.8115],[7.71981,36.811627],[7.719308,36.811863],[7.719214,36.811735],[7.719714,36.8115]]]}},{"type":"Feature","properties":{"osmId":397372484,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715189,36.813504],[7.714907,36.813804],[7.71477,36.813719],[7.715058,36.813426],[7.715189,36.813504]]]}},{"type":"Feature","properties":{"osmId":397372487,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713,36.81339],[7.713027,36.813227],[7.713207,36.813249],[7.713185,36.813416],[7.713,36.81339]]]}},{"type":"Feature","properties":{"osmId":397372488,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719348,36.811088],[7.719195,36.810895],[7.719082,36.810947],[7.71912,36.810996],[7.719091,36.811009],[7.71905,36.811013],[7.71901,36.811039],[7.718957,36.811073],[7.719037,36.81117],[7.719091,36.811146],[7.719126,36.811144],[7.719154,36.811131],[7.719186,36.811105],[7.71923,36.811142],[7.719348,36.811088]]]}},{"type":"Feature","properties":{"osmId":397372489,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716895,36.81041],[7.716208,36.809781],[7.716007,36.809923],[7.716683,36.810549],[7.716895,36.81041]]]}},{"type":"Feature","properties":{"osmId":397372490,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714653,36.815126],[7.714661,36.814999],[7.714178,36.814975],[7.714167,36.815104],[7.714653,36.815126]]]}},{"type":"Feature","properties":{"osmId":397372491,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720843,36.812147],[7.721015,36.812072],[7.720776,36.811778],[7.720701,36.811816],[7.72087,36.812036],[7.720784,36.81207],[7.720843,36.812147]]]}},{"type":"Feature","properties":{"osmId":397372492,"name":"Engeniring departement","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717778,36.815305],[7.717618,36.81506],[7.717574,36.815004],[7.717028,36.815241],[7.717225,36.815541],[7.717778,36.815305]]]}},{"type":"Feature","properties":{"osmId":397372493,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719847,36.813428],[7.719593,36.813047],[7.719764,36.812973],[7.720027,36.813357],[7.719847,36.813428]]]}},{"type":"Feature","properties":{"osmId":397372494,"name":"Departement Informatique","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718062,36.813801],[7.717657,36.813699],[7.717636,36.813756],[7.717568,36.813788],[7.717499,36.813773],[7.717434,36.81393],[7.717646,36.813979],[7.717576,36.814136],[7.717772,36.814185],[7.717794,36.814132],[7.717866,36.8141],[7.717942,36.814118],[7.718062,36.813801]]]}},{"type":"Feature","properties":{"osmId":397372495,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720243,36.81142],[7.719876,36.811594],[7.719779,36.811452],[7.719857,36.811413],[7.719895,36.811462],[7.720168,36.811325],[7.720243,36.81142]]]}},{"type":"Feature","properties":{"osmId":397372496,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715197,36.815338],[7.714819,36.815106],[7.71491,36.815007],[7.715294,36.815235],[7.715197,36.815338]]]}},{"type":"Feature","properties":{"osmId":397372497,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721398,36.813124],[7.721117,36.81327],[7.721246,36.813425],[7.721527,36.813277],[7.721398,36.813124]]]}},{"type":"Feature","properties":{"osmId":397372498,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715948,36.816949],[7.715913,36.817034],[7.716249,36.817116],[7.716278,36.81714],[7.71631,36.817167],[7.716396,36.817127],[7.716369,36.817088],[7.716332,36.817056],[7.716283,36.817034],[7.715948,36.816949]]]}},{"type":"Feature","properties":{"osmId":397372500,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715891,36.812782],[7.71581,36.813059],[7.715944,36.81308],[7.716022,36.812807],[7.715891,36.812782]]]}},{"type":"Feature","properties":{"osmId":397372501,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720522,36.812404],[7.720855,36.812238],[7.720922,36.812324],[7.720589,36.812485],[7.720522,36.812404]]]}},{"type":"Feature","properties":{"osmId":397372502,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714397,36.814619],[7.714315,36.814891],[7.714205,36.814864],[7.71429,36.814591],[7.714397,36.814619]]]}},{"type":"Feature","properties":{"osmId":397372504,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716356,36.816708],[7.716375,36.816669],[7.71638,36.816629],[7.716367,36.816592],[7.716326,36.816553],[7.716283,36.816532],[7.715999,36.816459],[7.715943,36.816461],[7.715903,36.816472],[7.71586,36.816502],[7.715835,36.81653],[7.715811,36.816569],[7.715932,36.816599],[7.715959,36.816545],[7.716262,36.816629],[7.716238,36.81668],[7.716356,36.816708]]]}},{"type":"Feature","properties":{"osmId":397372506,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719898,36.810947],[7.720112,36.811234],[7.719981,36.811299],[7.719828,36.81108],[7.719764,36.811112],[7.719707,36.811034],[7.719898,36.810947]]]}},{"type":"Feature","properties":{"osmId":397372507,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712794,36.817417],[7.712619,36.817178],[7.712579,36.817198],[7.712539,36.817138],[7.712899,36.816961],[7.712948,36.817027],[7.713067,36.817187],[7.713118,36.817256],[7.712794,36.817417]]]}},{"type":"Feature","properties":{"osmId":397372508,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714741,36.811971],[7.714183,36.812383],[7.714009,36.812224],[7.71457,36.811831],[7.714741,36.811971]]]}},{"type":"Feature","properties":{"osmId":397372509,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715488,36.81504],[7.715351,36.814849],[7.715086,36.814969],[7.715221,36.81516],[7.715488,36.81504]]]}},{"type":"Feature","properties":{"osmId":397372510,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720092,36.811735],[7.720521,36.811507],[7.720599,36.8116],[7.720666,36.811565],[7.72076,36.811675],[7.720671,36.811722],[7.720621,36.811664],[7.720304,36.811831],[7.72028,36.811804],[7.720183,36.811853],[7.720092,36.811735]]]}},{"type":"Feature","properties":{"osmId":397372511,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718878,36.813711],[7.718484,36.81361],[7.718605,36.81331],[7.718667,36.81332],[7.718731,36.813299],[7.718766,36.813232],[7.71897,36.813284],[7.718903,36.813434],[7.719112,36.813485],[7.71905,36.81364],[7.718986,36.813625],[7.718895,36.813655],[7.718878,36.813711]]]}},{"type":"Feature","properties":{"osmId":397372512,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720022,36.8152],[7.719447,36.814328],[7.719056,36.814495],[7.71962,36.815374],[7.720022,36.8152]]]}},{"type":"Feature","properties":{"osmId":397372513,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715563,36.811834],[7.716266,36.811323],[7.716247,36.811311],[7.716365,36.811227],[7.716915,36.811708],[7.716789,36.811802],[7.716773,36.811792],[7.716349,36.812092],[7.716237,36.811987],[7.716654,36.811693],[7.716375,36.811435],[7.715689,36.811933],[7.715563,36.811834]]]}},{"type":"Feature","properties":{"osmId":397372514,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71896,36.816016],[7.718858,36.815851],[7.719499,36.815596],[7.719596,36.815763],[7.71896,36.816016]]]}},{"type":"Feature","properties":{"osmId":397372516,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715381,36.812816],[7.714845,36.812361],[7.714593,36.812546],[7.714673,36.812619],[7.714502,36.812748],[7.714582,36.812818],[7.714469,36.812902],[7.714652,36.813059],[7.714759,36.81299],[7.714834,36.813059],[7.715028,36.812917],[7.715129,36.813001],[7.715381,36.812816]]]}},{"type":"Feature","properties":{"osmId":397372517,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716527,36.816098],[7.716173,36.816006],[7.716093,36.816199],[7.716117,36.816208],[7.716101,36.81624],[7.716096,36.816287],[7.716133,36.816339],[7.716257,36.816371],[7.716335,36.816356],[7.716375,36.816324],[7.716399,36.816272],[7.716456,36.816289],[7.716527,36.816098]]]}},{"type":"Feature","properties":{"osmId":397372518,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714846,36.816332],[7.714779,36.816401],[7.715023,36.816551],[7.715103,36.816592],[7.715162,36.816596],[7.715211,36.816581],[7.715243,36.816562],[7.715264,36.816532],[7.715184,36.816482],[7.715149,36.816519],[7.714846,36.816332]]]}},{"type":"Feature","properties":{"osmId":397372519,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713852,36.813076],[7.713827,36.813246],[7.713647,36.813232],[7.713676,36.813064],[7.713852,36.813076]]]}},{"type":"Feature","properties":{"osmId":397372521,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716082,36.815987],[7.715988,36.815832],[7.715948,36.815817],[7.715932,36.815798],[7.715827,36.815772],[7.715793,36.815782],[7.715752,36.815781],[7.715554,36.81586],[7.715616,36.815961],[7.715417,36.81604],[7.71553,36.816214],[7.7156,36.816186],[7.715624,36.816188],[7.71564,36.816203],[7.715672,36.816253],[7.715728,36.816266],[7.715803,36.816236],[7.715828,36.81624],[7.715844,36.816255],[7.715868,36.816298],[7.715905,36.816281],[7.716062,36.816211],[7.715957,36.816037],[7.716082,36.815987]]]}},{"type":"Feature","properties":{"osmId":397372522,"name":"EM- IC Departments","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717665,36.816296],[7.717477,36.815991],[7.718223,36.81569],[7.718411,36.815995],[7.717665,36.816296]]]}},{"type":"Feature","properties":{"osmId":397372523,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713566,36.814468],[7.713151,36.814649],[7.713076,36.814537],[7.713486,36.814359],[7.713566,36.814468]]]}},{"type":"Feature","properties":{"osmId":397372524,"name":"مصلى جامعي","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713237,36.815273],[7.712826,36.815177],[7.712735,36.815426],[7.713143,36.815525],[7.713237,36.815273]]]}},{"type":"Feature","properties":{"osmId":397858202,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717394,36.816906],[7.717274,36.816873],[7.717244,36.81694],[7.717365,36.816974],[7.717394,36.816906]]]}},{"type":"Feature","properties":{"osmId":421479330,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718207,36.816803],[7.718065,36.816654],[7.718432,36.816442],[7.718614,36.816644],[7.718298,36.816823],[7.718256,36.816777],[7.718207,36.816803]]]}},{"type":"Feature","properties":{"osmId":421572971,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71967,36.816313],[7.719689,36.816401],[7.720272,36.816314],[7.720255,36.816224],[7.71967,36.816313]]]}},{"type":"Feature","properties":{"osmId":421618324,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721375,36.816851],[7.721074,36.816639],[7.721133,36.816581],[7.721168,36.816547],[7.721469,36.816766],[7.721375,36.816851]]]}},{"type":"Feature","properties":{"osmId":421618325,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721074,36.816639],[7.721045,36.816669],[7.720894,36.816562],[7.720986,36.816476],[7.721133,36.816581],[7.721074,36.816639]]]}},{"type":"Feature","properties":{"osmId":421618326,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720583,36.816611],[7.720573,36.816553],[7.720565,36.816506],[7.720766,36.816486],[7.720779,36.816587],[7.720583,36.816611]]]}},{"type":"Feature","properties":{"osmId":421618327,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720583,36.816611],[7.720591,36.816652],[7.72039,36.816673],[7.72038,36.816607],[7.720375,36.816574],[7.720573,36.816553],[7.720583,36.816611]]]}},{"type":"Feature","properties":{"osmId":421618328,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.72039,36.816673],[7.720398,36.816714],[7.720208,36.816729],[7.720204,36.816707],[7.720192,36.816624],[7.72038,36.816607],[7.72039,36.816673]]]}},{"type":"Feature","properties":{"osmId":421618329,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720204,36.816707],[7.719985,36.816731],[7.719966,36.816622],[7.720186,36.8166],[7.720204,36.816707]]]}},{"type":"Feature","properties":{"osmId":421618330,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719653,36.816759],[7.719637,36.816654],[7.719838,36.81663],[7.719854,36.816738],[7.719653,36.816759]]]}},{"type":"Feature","properties":{"osmId":421618331,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719653,36.816759],[7.719457,36.816783],[7.719443,36.816707],[7.719438,36.81668],[7.719637,36.816654],[7.719653,36.816759]]]}},{"type":"Feature","properties":{"osmId":421618332,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719457,36.816783],[7.71946,36.816819],[7.719264,36.816839],[7.71925,36.816727],[7.719443,36.816707],[7.719457,36.816783]]]}},{"type":"Feature","properties":{"osmId":421618333,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718909,36.816941],[7.719062,36.816835],[7.719156,36.816911],[7.719003,36.817022],[7.718972,36.816996],[7.718909,36.816941]]]}},{"type":"Feature","properties":{"osmId":421618334,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718972,36.816996],[7.718823,36.817104],[7.718795,36.817081],[7.718724,36.817022],[7.718877,36.816915],[7.718972,36.816996]]]}},{"type":"Feature","properties":{"osmId":421676310,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720896,36.813564],[7.720951,36.813629],[7.721039,36.813581],[7.72105,36.813594],[7.721088,36.813574],[7.721079,36.81356],[7.72117,36.813525],[7.721121,36.813461],[7.720896,36.813564]]]}},{"type":"Feature","properties":{"osmId":421676311,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720969,36.813428],[7.721097,36.813366],[7.721002,36.813258],[7.720876,36.813322],[7.720969,36.813428]]]}},{"type":"Feature","properties":{"osmId":422110548,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721677,36.81139],[7.721778,36.811528],[7.721934,36.811458],[7.721825,36.811321],[7.721677,36.81139]]]}},{"type":"Feature","properties":{"osmId":422110549,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721851,36.81171],[7.721777,36.811625],[7.722147,36.811449],[7.722216,36.811538],[7.721851,36.81171]]]}},{"type":"Feature","properties":{"osmId":427829784,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715208,36.811393],[7.715114,36.811312],[7.714618,36.811677],[7.714712,36.811759],[7.715208,36.811393]]]}},{"type":"Feature","properties":{"osmId":427829785,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715294,36.812086],[7.715342,36.812129],[7.715477,36.812033],[7.715393,36.811958],[7.715245,36.811825],[7.715111,36.811921],[7.715152,36.811958],[7.715079,36.81201],[7.715222,36.812138],[7.715294,36.812086]]]}},{"type":"Feature","properties":{"osmId":427829787,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715599,36.812525],[7.715782,36.812691],[7.716009,36.812531],[7.715827,36.812365],[7.715599,36.812525]]]}},{"type":"Feature","properties":{"osmId":427829788,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715936,36.812208],[7.716078,36.812329],[7.716162,36.812266],[7.716019,36.812145],[7.715936,36.812208]]]}},{"type":"Feature","properties":{"osmId":427829789,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716093,36.812101],[7.716231,36.812222],[7.716319,36.812157],[7.71618,36.812037],[7.716093,36.812101]]]}},{"type":"Feature","properties":{"osmId":427829790,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717057,36.813029],[7.717264,36.812801],[7.71737,36.812863],[7.717163,36.813091],[7.717057,36.813029]]]}},{"type":"Feature","properties":{"osmId":427829791,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717675,36.81254],[7.717757,36.812631],[7.717932,36.812531],[7.717851,36.81244],[7.717675,36.81254]]]}},{"type":"Feature","properties":{"osmId":427829793,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721584,36.814262],[7.72171,36.814203],[7.721543,36.813976],[7.721417,36.814036],[7.721584,36.814262]]]}},{"type":"Feature","properties":{"osmId":427829794,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721356,36.815854],[7.721402,36.815833],[7.721414,36.815844],[7.721464,36.815819],[7.721491,36.81576],[7.721528,36.815744],[7.721621,36.815882],[7.721728,36.815828],[7.721677,36.815756],[7.721685,36.815748],[7.72169,36.815737],[7.72169,36.815711],[7.721671,36.81567],[7.721645,36.815634],[7.721613,36.8156],[7.721584,36.815581],[7.721552,36.815571],[7.721529,36.81554],[7.721423,36.815592],[7.721498,36.815696],[7.721384,36.815706],[7.721374,36.815694],[7.721332,36.815715],[7.721343,36.815732],[7.721289,36.815759],[7.721356,36.815854]]]}},{"type":"Feature","properties":{"osmId":1182883826,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717928,36.81041],[7.717974,36.810378],[7.718011,36.810413],[7.717965,36.810445],[7.717928,36.81041]]]}},{"type":"Feature","properties":{"osmId":1182883829,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714579,36.81648],[7.714647,36.816404],[7.714955,36.816581],[7.714985,36.816547],[7.715078,36.8166],[7.714979,36.81671],[7.714579,36.81648]]]}},{"type":"Feature","properties":{"osmId":1182883834,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715165,36.81005],[7.715211,36.810135],[7.715094,36.810176],[7.715048,36.810091],[7.715165,36.81005]]]}},{"type":"Feature","properties":{"osmId":1182883837,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716982,36.812883],[7.717085,36.812946],[7.717055,36.812977],[7.716952,36.812914],[7.716982,36.812883]]]}},{"type":"Feature","properties":{"osmId":1182883839,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720585,36.812165],[7.720378,36.812249],[7.720348,36.812203],[7.720556,36.812118],[7.720585,36.812165]]]}},{"type":"Feature","properties":{"osmId":1182883840,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718432,36.814524],[7.718447,36.814571],[7.718389,36.814583],[7.718374,36.814535],[7.718432,36.814524]]]}},{"type":"Feature","properties":{"osmId":1182883845,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719035,36.812994],[7.719203,36.812928],[7.719437,36.813314],[7.719269,36.813379],[7.719035,36.812994]]]}},{"type":"Feature","properties":{"osmId":1182883850,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71823,36.81104],[7.718035,36.811146],[7.718002,36.811106],[7.717978,36.811119],[7.717924,36.811055],[7.717976,36.811028],[7.717942,36.810988],[7.71811,36.810897],[7.71823,36.81104]]]}},{"type":"Feature","properties":{"osmId":1182883852,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720574,36.811881],[7.720671,36.81184],[7.720789,36.81202],[7.720693,36.812061],[7.720574,36.811881]]]}},{"type":"Feature","properties":{"osmId":1182883866,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720778,36.815132],[7.720939,36.815064],[7.720969,36.815109],[7.720808,36.815177],[7.720778,36.815132]]]}},{"type":"Feature","properties":{"osmId":1182883873,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717281,36.811291],[7.717183,36.811204],[7.717349,36.811082],[7.71749,36.811206],[7.717299,36.811345],[7.717258,36.811308],[7.717281,36.811291]]]}},{"type":"Feature","properties":{"osmId":1182883874,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715637,36.81401],[7.715797,36.813949],[7.716126,36.814505],[7.715966,36.814566],[7.715637,36.81401]]]}},{"type":"Feature","properties":{"osmId":1182883889,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714063,36.811599],[7.71414,36.811636],[7.714091,36.811702],[7.714014,36.811665],[7.714063,36.811599]]]}},{"type":"Feature","properties":{"osmId":1182883891,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721931,36.811179],[7.721992,36.811156],[7.722017,36.811198],[7.721956,36.811221],[7.721931,36.811179]]]}},{"type":"Feature","properties":{"osmId":1182883896,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718003,36.810261],[7.718111,36.810193],[7.718153,36.810235],[7.718045,36.810303],[7.718003,36.810261]]]}},{"type":"Feature","properties":{"osmId":1182883904,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.718898,36.810702],[7.718754,36.810761],[7.718616,36.810549],[7.718759,36.810489],[7.718898,36.810702]]]}},{"type":"Feature","properties":{"osmId":1182883909,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717379,36.811408],[7.717511,36.811313],[7.717532,36.811332],[7.717591,36.811289],[7.717711,36.811395],[7.717541,36.811518],[7.717439,36.811427],[7.717418,36.811442],[7.717379,36.811408]]]}},{"type":"Feature","properties":{"osmId":1182883917,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715041,36.816056],[7.714992,36.816079],[7.714962,36.81604],[7.715011,36.816016],[7.715041,36.816056]]]}},{"type":"Feature","properties":{"osmId":1182883920,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.72071,36.812058],[7.720777,36.812033],[7.720832,36.81213],[7.720668,36.81219],[7.720638,36.812138],[7.720735,36.812102],[7.72071,36.812058]]]}},{"type":"Feature","properties":{"osmId":1182883924,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716899,36.812652],[7.717009,36.812676],[7.716964,36.812808],[7.716854,36.812785],[7.716899,36.812652]]]}},{"type":"Feature","properties":{"osmId":1182883932,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715542,36.813079],[7.715668,36.813104],[7.715584,36.813377],[7.715457,36.813352],[7.715542,36.813079]]]}},{"type":"Feature","properties":{"osmId":1182883935,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715037,36.814403],[7.715002,36.814414],[7.714957,36.814326],[7.714992,36.814315],[7.715037,36.814403]]]}},{"type":"Feature","properties":{"osmId":1182883936,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713737,36.81555],[7.713805,36.815539],[7.713817,36.815588],[7.713749,36.815599],[7.713737,36.81555]]]}},{"type":"Feature","properties":{"osmId":1182883944,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.719529,36.816396],[7.719646,36.816374],[7.719668,36.816452],[7.719551,36.816473],[7.719529,36.816396]]]}},{"type":"Feature","properties":{"osmId":1182883949,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716752,36.816546],[7.716848,36.816504],[7.716966,36.816675],[7.71687,36.816718],[7.716752,36.816546]]]}},{"type":"Feature","properties":{"osmId":1182883952,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714539,36.816285],[7.714522,36.8163],[7.714559,36.816327],[7.714487,36.816392],[7.714398,36.816328],[7.714488,36.816248],[7.714539,36.816285]]]}},{"type":"Feature","properties":{"osmId":1182883959,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71434,36.81144],[7.714271,36.811521],[7.714151,36.811456],[7.71422,36.811374],[7.71434,36.81144]]]}},{"type":"Feature","properties":{"osmId":1182885960,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71712,36.816955],[7.717235,36.816983],[7.717209,36.817052],[7.717094,36.817024],[7.71712,36.816955]]]}},{"type":"Feature","properties":{"osmId":1182885967,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721281,36.816844],[7.721199,36.816927],[7.72088,36.816724],[7.720862,36.816743],[7.720709,36.816645],[7.72079,36.816564],[7.720945,36.816662],[7.720964,36.816643],[7.721281,36.816844]]]}},{"type":"Feature","properties":{"osmId":1182885969,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715018,36.816922],[7.715067,36.816774],[7.715176,36.816797],[7.71516,36.816845],[7.715305,36.816875],[7.715311,36.816856],[7.715574,36.816912],[7.715534,36.817031],[7.715018,36.816922]]]}},{"type":"Feature","properties":{"osmId":1182885972,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716667,36.816555],[7.716757,36.816713],[7.716657,36.816749],[7.716567,36.816591],[7.716667,36.816555]]]}},{"type":"Feature","properties":{"osmId":1182885982,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721289,36.814126],[7.721408,36.814079],[7.721543,36.814301],[7.72147,36.81433],[7.72148,36.814346],[7.721434,36.814364],[7.721289,36.814126]]]}},{"type":"Feature","properties":{"osmId":1182886005,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.715635,36.812814],[7.715755,36.812716],[7.715836,36.812779],[7.715717,36.812877],[7.715635,36.812814]]]}},{"type":"Feature","properties":{"osmId":1182886007,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717416,36.816333],[7.717448,36.81639],[7.71739,36.816411],[7.717358,36.816354],[7.717416,36.816333]]]}},{"type":"Feature","properties":{"osmId":1182886015,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716739,36.812703],[7.716744,36.812586],[7.716869,36.812589],[7.716864,36.812706],[7.716739,36.812703]]]}},{"type":"Feature","properties":{"osmId":1182886028,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720344,36.812268],[7.720241,36.812309],[7.720208,36.812255],[7.720311,36.812215],[7.720344,36.812268]]]}},{"type":"Feature","properties":{"osmId":1182886030,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721696,36.810531],[7.722156,36.810427],[7.722206,36.810569],[7.721746,36.810672],[7.721696,36.810531]]]}},{"type":"Feature","properties":{"osmId":1182886031,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717691,36.810862],[7.717804,36.810775],[7.717788,36.810762],[7.717857,36.810709],[7.718015,36.810842],[7.717817,36.810993],[7.717726,36.810917],[7.717741,36.810905],[7.717691,36.810862]]]}},{"type":"Feature","properties":{"osmId":1182886034,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71782,36.810443],[7.717862,36.810417],[7.717909,36.810465],[7.717866,36.810491],[7.71782,36.810443]]]}},{"type":"Feature","properties":{"osmId":1182886036,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71485,36.813103],[7.71489,36.813077],[7.714916,36.813103],[7.714875,36.813129],[7.71485,36.813103]]]}},{"type":"Feature","properties":{"osmId":1182886049,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714459,36.813777],[7.714516,36.81374],[7.714552,36.813776],[7.714496,36.813813],[7.714459,36.813777]]]}},{"type":"Feature","properties":{"osmId":1182886064,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716171,36.815587],[7.716126,36.815607],[7.716098,36.815566],[7.716143,36.815546],[7.716171,36.815587]]]}},{"type":"Feature","properties":{"osmId":1182886070,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720883,36.81373],[7.720935,36.81382],[7.720872,36.813844],[7.72082,36.813754],[7.720883,36.81373]]]}},{"type":"Feature","properties":{"osmId":1182886074,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717038,36.816685],[7.717097,36.816663],[7.717139,36.816734],[7.71708,36.816756],[7.717038,36.816685]]]}},{"type":"Feature","properties":{"osmId":1182886076,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.72109,36.81381],[7.721148,36.813867],[7.721057,36.813926],[7.720999,36.813868],[7.72109,36.81381]]]}},{"type":"Feature","properties":{"osmId":1182886080,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717941,36.811276],[7.717799,36.811327],[7.717746,36.811233],[7.717888,36.811181],[7.717941,36.811276]]]}},{"type":"Feature","properties":{"osmId":1182886081,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721678,36.810354],[7.72169,36.810362],[7.721509,36.810533],[7.721367,36.810436],[7.721886,36.809947],[7.721899,36.809956],[7.721935,36.809922],[7.722184,36.810091],[7.722108,36.810163],[7.721977,36.810073],[7.721678,36.810354]]]}},{"type":"Feature","properties":{"osmId":1182886083,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714236,36.816373],[7.714359,36.816588],[7.714274,36.816619],[7.714152,36.816404],[7.714236,36.816373]]]}},{"type":"Feature","properties":{"osmId":1182886091,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.720856,36.813333],[7.720941,36.813444],[7.720816,36.813505],[7.720732,36.813394],[7.720856,36.813333]]]}},{"type":"Feature","properties":{"osmId":1182886111,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713042,36.81388],[7.713044,36.813828],[7.713114,36.81383],[7.713111,36.813882],[7.713042,36.81388]]]}},{"type":"Feature","properties":{"osmId":1182886112,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716038,36.813543],[7.716089,36.813636],[7.715881,36.813709],[7.715865,36.813681],[7.715943,36.813654],[7.715928,36.813626],[7.716005,36.813599],[7.715984,36.813562],[7.716038,36.813543]]]}},{"type":"Feature","properties":{"osmId":1182886119,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721532,36.811474],[7.721677,36.811405],[7.721778,36.81154],[7.721632,36.811609],[7.721532,36.811474]]]}},{"type":"Feature","properties":{"osmId":1182886123,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717239,36.816813],[7.717195,36.816829],[7.717149,36.816748],[7.717193,36.816732],[7.717239,36.816813]]]}},{"type":"Feature","properties":{"osmId":1182886124,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.721539,36.816245],[7.721601,36.816219],[7.721669,36.816323],[7.721607,36.816349],[7.721539,36.816245]]]}},{"type":"Feature","properties":{"osmId":1182886129,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.714257,36.815868],[7.714283,36.815913],[7.714221,36.815936],[7.714195,36.81589],[7.714257,36.815868]]]}},{"type":"Feature","properties":{"osmId":1182886146,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713563,36.816484],[7.71371,36.816405],[7.713731,36.81643],[7.713584,36.81651],[7.713563,36.816484]]]}},{"type":"Feature","properties":{"osmId":1182886150,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.716277,36.815884],[7.716366,36.815844],[7.716439,36.815949],[7.71635,36.815989],[7.716277,36.815884]]]}},{"type":"Feature","properties":{"osmId":1182886163,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.713617,36.815866],[7.713644,36.815941],[7.713579,36.815956],[7.713553,36.81588],[7.713617,36.815866]]]}},{"type":"Feature","properties":{"osmId":1182886170,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.71766,36.816381],[7.717739,36.816356],[7.71776,36.816399],[7.717681,36.816424],[7.71766,36.816381]]]}},{"type":"Feature","properties":{"osmId":1182886178,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.717613,36.811234],[7.717562,36.811208],[7.717525,36.811171],[7.717507,36.811125],[7.717509,36.811077],[7.717531,36.811033],[7.717572,36.810997],[7.717625,36.810974],[7.717678,36.810967],[7.717731,36.810974],[7.717779,36.810994],[7.717818,36.811025],[7.717842,36.811063],[7.717851,36.811106],[7.717842,36.811149],[7.717817,36.811187],[7.717779,36.811218],[7.717731,36.811237],[7.717672,36.811244],[7.717613,36.811234]]]}},{"type":"Feature","properties":{"osmId":1182886183,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.72083,36.810088],[7.720957,36.809979],[7.721112,36.810095],[7.720985,36.810204],[7.72083,36.810088]]]}},{"type":"Feature","properties":{"osmId":1182886264,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712006,36.812265],[7.712122,36.812253],[7.712131,36.81231],[7.712015,36.812322],[7.712006,36.812265]]]}},{"type":"Feature","properties":{"osmId":1182886306,"name":"","height":8},"geometry":{"type":"Polygon","coordinates":[[[7.712239,36.811987],[7.712225,36.812052],[7.712307,36.812063],[7.712297,36.812113],[7.712104,36.812087],[7.712128,36.811972],[7.712239,36.811987]]]}}]} as const;
