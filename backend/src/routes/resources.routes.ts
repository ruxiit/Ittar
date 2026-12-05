import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  findUserById,
  getStudentModuleIds,
  isStudentEnrolledInModule,
  isSupabaseActive,
} from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { hasActiveDelegation } from '../services/delegation.service.js';
import { CACHE_TTL, cachedQuery, invalidateCache } from '../services/data-cache.service.js';
import {
  loadCachedModules,
  loadCachedUtilisateurs,
  loadTimetableContext,
} from '../services/timetable-data.service.js';
import { createNotification } from './presences.routes.js';
import type {
  Module,
  Ressource,
  RessourceCommentaire,
  RessourceVersion,
  Utilisateur,
} from '../types/domain.js';

const router = Router();

const MAX_RESOURCE_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

const RESOURCE_BUCKET_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-zip-compressed',
  'application/json',
  'application/octet-stream',
  'text/plain',
  'text/markdown',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/webm',
];

const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESOURCE_FILE_BYTES },
}).single('file');

/**
 * Runs multer single-file parsing while preserving JSON request bodies and
 * returning clean HTTP error responses on upload limit/format errors.
 */
function parseOptionalFileUpload(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  uploadSingleFile(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      res.status(status).json({
        error: `Erreur lors du téléversement du fichier : ${err.message}`,
      });
      return;
    }
    next(err);
  });
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_');
  return cleaned || 'document.pdf';
}

function sanitizeHeaderFileName(name: string): string {
  return name.replace(/[\r\n"\\/]/g, '_') || 'document.pdf';
}

function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function buildDefaultPdfBuffer(
  title: string,
  moduleCode: string,
  version: number,
  note?: string | null
): Buffer {
  const safeTitle = title.replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, ' ').trim() || 'Document';
  const safeModule = moduleCode.replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, ' ').trim() || 'UBMA';
  const safeNote = (note || 'Support pedagogique officiel UBMA')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/[()\\]/g, ' ')
    .trim();

  const streamContent = [
    'BT',
    '/F1 18 Tf',
    '56 760 Td',
    `(ITTAR UBMA - ${safeModule}) Tj`,
    '/F1 13 Tf',
    '0 -32 Td',
    `(${safeTitle} - v${version}) Tj`,
    '/F1 11 Tf',
    '0 -24 Td',
    `(${safeNote}) Tj`,
    '0 -28 Td',
    '(Universite Badji Mokhtar Annaba - PUI R2 Pedagogie) Tj',
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [];
  let body = '';
  let currentOffset = Buffer.byteLength(header, 'utf8');

  for (const obj of objects) {
    offsets.push(currentOffset);
    body += obj;
    currentOffset += Buffer.byteLength(obj, 'utf8');
  }

  const xrefStart = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(`${header}${body}${xref}${trailer}`, 'utf8');
}

function signResourceDownloadToken(
  resourceId: string,
  versionNumber: number,
  exp: number
): string {
  const payload = `${resourceId}:${versionNumber}:${exp}`;
  return crypto
    .createHmac('sha256', config.auth.qrHmacSecret)
    .update(payload)
    .digest('hex');
}

interface SanitizedRessourceVersion {
  id: string;
  ressource_id: string;
  numero_version: number;
  fichier_nom: string;
  fichier_mime: string | null;
  taille_octets: number | null;
  checksum_sha256: string | null;
  note_version: string | null;
  televerse_par: string | null;
  created_at?: string;
}

function sanitizeVersion(v: RessourceVersion): SanitizedRessourceVersion {
  return {
    id: v.id,
    ressource_id: v.ressource_id,
    numero_version: v.numero_version,
    fichier_nom: v.fichier_nom,
    fichier_mime: v.fichier_mime ?? null,
    taille_octets: v.taille_octets ?? null,
    checksum_sha256: v.checksum_sha256 ?? null,
    note_version: v.note_version ?? null,
    televerse_par: v.televerse_par ?? null,
    created_at: v.created_at,
  };
}

function getEnrolledStudentsCount(moduleId: string): number {
  const groupIds = new Set<string>();
  for (const mg of store.module_groupes) {
    if (mg.module_id === moduleId) groupIds.add(mg.groupe_id);
  }
  if (groupIds.size === 0) {
    for (const s of store.seances) {
      if (s.module_id === moduleId && s.groupe_id) groupIds.add(s.groupe_id);
    }
  }
  if (groupIds.size === 0) return 0;

  const studentIds = new Set<string>();
  for (const eg of store.etudiant_groupes) {
    if (groupIds.has(eg.groupe_id)) studentIds.add(eg.etudiant_id);
  }
  return studentIds.size;
}

function sanitizeResource(
  r: Ressource,
  context: {
    module?: Module | null;
    teacher?: Pick<Utilisateur, 'id' | 'nom_complet'> | null;
    versions: RessourceVersion[];
    enrolled: boolean;
  }
) {
  const sortedVersions = [...context.versions]
    .sort((a, b) => b.numero_version - a.numero_version)
    .map(sanitizeVersion);

  const latestVersion = sortedVersions[0];
  const uniqueViewersCount = store.resourceViews.get(r.id)?.size ?? 0;
  const totalEnrolled = getEnrolledStudentsCount(r.module_id);
  const viewRatePct =
    totalEnrolled > 0
      ? Math.min(100, Math.round((uniqueViewersCount / totalEnrolled) * 100))
      : 0;
  const commentsCount = store.ressource_commentaires.filter(
    (c) => c.ressource_id === r.id
  ).length;

  const downloadsCount = Math.max(
    r.nombre_telechargements ?? 0,
    store.resourceDownloads.get(r.id) ?? 0
  );

  // Security: NEVER expose storage_path, fichier_path, or any public bucket URL.
  return {
    id: r.id,
    module_id: r.module_id,
    module_code: context.module?.code ?? null,
    module_nom: context.module?.intitule ?? context.module?.nom ?? null,
    enseignant_id: r.enseignant_id,
    enseignant_nom: context.teacher?.nom_complet ?? null,
    titre: r.titre,
    description: r.description ?? null,
    type_ressource: r.type_ressource ?? r.type ?? 'COURS',
    version_courante: r.version_courante ?? latestVersion?.numero_version ?? 1,
    visibilite: r.visibilite ?? 'PUBLIEE',
    taille_octets: r.taille_octets ?? latestVersion?.taille_octets ?? null,
    nombre_telechargements: downloadsCount,
    nombre_vues_uniques: uniqueViewersCount,
    total_etudiants_inscrits: totalEnrolled,
    taux_visualisation_pct: viewRatePct,
    nombre_commentaires: commentsCount,
    publie_le: r.publie_le ?? r.created_at ?? null,
    created_at: r.created_at ?? null,
    updated_at: r.updated_at ?? null,
    enrolled: context.enrolled,
    protectedDownloadEndpoint: `/api/resources/${r.id}/download`,
    versions: sortedVersions,
  };
}

async function loadModules(): Promise<Module[]> {
  return loadCachedModules();
}

async function loadTeachersMap(): Promise<Map<string, Pick<Utilisateur, 'id' | 'nom_complet'>>> {
  const map = new Map<string, Pick<Utilisateur, 'id' | 'nom_complet'>>();
  const users = await loadCachedUtilisateurs();
  for (const u of users) {
    map.set(u.id, { id: u.id, nom_complet: u.nom_complet });
  }
  return map;
}

async function loadResources(moduleId?: string): Promise<Ressource[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const allResources = await cachedQuery(
        'table:ressources',
        CACHE_TTL.DYNAMIC_MS,
        async () => {
          const { data, error } = await admin
            .from('ressources')
            .select('*')
            .order('created_at', { ascending: false });
          if (!error && Array.isArray(data)) {
            return data as Ressource[];
          }
          return store.ressources;
        },
        { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
      );
      return moduleId ? allResources.filter((r) => r.module_id === moduleId) : allResources;
    } catch (err) {
      console.warn('[Resources] Supabase loadResources fallback:', getErrorMessage(err));
    }
  }

  return moduleId
    ? store.ressources.filter((r) => r.module_id === moduleId)
    : store.ressources;
}

async function loadResourceVersions(resourceId?: string): Promise<RessourceVersion[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const allVersions = await cachedQuery(
        'table:ressource_versions',
        CACHE_TTL.DYNAMIC_MS,
        async () => {
          const { data, error } = await admin
            .from('ressource_versions')
            .select('*')
            .order('numero_version', { ascending: false });
          if (!error && Array.isArray(data)) {
            return data as RessourceVersion[];
          }
          return store.ressource_versions;
        },
        { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
      );
      return resourceId ? allVersions.filter((v) => v.ressource_id === resourceId) : allVersions;
    } catch (err) {
      console.warn('[Resources] Supabase loadResourceVersions fallback:', getErrorMessage(err));
    }
  }

  return resourceId
    ? store.ressource_versions.filter((v) => v.ressource_id === resourceId)
    : store.ressource_versions;
}

async function findResourceById(id: string): Promise<Ressource | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('ressources')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as Ressource;
      }
    } catch (err) {
      console.warn('[Resources] Supabase findResourceById fallback:', getErrorMessage(err));
    }
  }
  return store.ressources.find((r) => r.id === id) || null;
}

async function findModuleById(id: string): Promise<Module | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('modules')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as Module;
      }
    } catch (err) {
      console.warn('[Resources] Supabase findModuleById fallback:', getErrorMessage(err));
    }
  }
  return store.modules.find((m) => m.id === id) || null;
}

async function storePrivateResourceFile(
  storagePath: string,
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<boolean> {
  let uploadedToSupabase = false;
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { error } = await supabaseAdmin.storage
        .from(config.storage.resourcesBucket)
        .upload(storagePath, buffer, {
          contentType: mimeType,
          upsert: true,
        });
      if (!error) {
        uploadedToSupabase = true;
      } else {
        // Auto-update bucket allowedMimeTypes if Supabase rejects a newly supported type (e.g., video/mp4)
        if (/mime type/i.test(error.message)) {
          await supabaseAdmin.storage.updateBucket(config.storage.resourcesBucket, {
            public: false,
            fileSizeLimit: MAX_RESOURCE_FILE_BYTES,
            allowedMimeTypes: RESOURCE_BUCKET_ALLOWED_MIME_TYPES,
          });
          const retry = await supabaseAdmin.storage
            .from(config.storage.resourcesBucket)
            .upload(storagePath, buffer, {
              contentType: mimeType,
              upsert: true,
            });
          if (!retry.error) {
            uploadedToSupabase = true;
          } else {
            console.warn(
              '[Resources] Supabase storage upload fallback to memory:',
              retry.error.message
            );
          }
        } else {
          console.warn('[Resources] Supabase storage upload fallback to memory:', error.message);
        }
      }
    } catch (err) {
      console.warn('[Resources] Supabase storage error fallback to memory:', getErrorMessage(err));
    }
  }

  if (!uploadedToSupabase) {
    store.privateFiles.set(storagePath, { buffer, mimeType, fileName });
  }
  return uploadedToSupabase;
}

async function getTeacherModuleIds(teacherId: string): Promise<Set<string>> {
  const ctx = await loadTimetableContext();
  const ids = new Set<string>();
  for (const m of ctx.modules) {
    if (m.enseignant_id === teacherId || m.responsable_id === teacherId) {
      ids.add(m.id);
    }
  }
  for (const me of ctx.moduleEnseignants) {
    if (me.enseignant_id === teacherId) {
      ids.add(me.module_id);
    }
  }
  for (const mg of ctx.moduleGroupes) {
    if (mg.enseignant_id === teacherId) {
      ids.add(mg.module_id);
    }
  }
  for (const s of ctx.seances) {
    if (s.enseignant_id === teacherId) {
      ids.add(s.module_id);
    }
  }
  return ids;
}

/**
 * GET /api/resources
 * Lists all course resources enriched with module, teacher, version metadata,
 * and enrollment flag. Never exposes raw storage paths or public URLs.
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const moduleIdParam =
      typeof req.query.module_id === 'string' && req.query.module_id.trim()
        ? req.query.module_id.trim()
        : undefined;

    const user = req.user;
    if (
      user?.role === ROLES.A3_ATS ||
      user?.role === ROLES.N3_RECTORAT ||
      (user?.role === ROLES.R2_ADJOINT && !hasActiveDelegation(user.id, 'VIEW_RESOURCES'))
    ) {
      return res.status(403).json({
        error: "Accès refusé : ce profil n'a pas accès aux ressources pédagogiques",
      });
    }
    const isStudent = user?.role === ROLES.A1_ETUDIANT;
    const isTeacher = user?.role === ROLES.A2_ENSEIGNANT;

    const [, resources, allVersions, modules, teachersMap, enrolledModuleIds, teacherModuleIds] =
      await Promise.all([
        syncCommentsFromDb(),
        loadResources(moduleIdParam),
        loadResourceVersions(),
        loadModules(),
        loadTeachersMap(),
        isStudent && user ? getStudentModuleIds(user.id) : Promise.resolve<string[]>([]),
        isTeacher && user ? getTeacherModuleIds(user.id) : Promise.resolve<Set<string> | null>(null),
      ]);

    const enrolledModuleSet = new Set(enrolledModuleIds);
    const modulesMap = new Map<string, Module>(modules.map((m) => [m.id, m]));
    const versionsByResource = new Map<string, RessourceVersion[]>();
    for (const v of allVersions) {
      const list = versionsByResource.get(v.ressource_id) ?? [];
      list.push(v);
      versionsByResource.set(v.ressource_id, list);
    }

    const visibleResources =
      isTeacher && user && teacherModuleIds
        ? resources.filter(
            (r) => teacherModuleIds.has(r.module_id) || r.enseignant_id === user.id
          )
        : resources;

    const enriched = visibleResources.map((r) =>
      sanitizeResource(r, {
        module: modulesMap.get(r.module_id) ?? null,
        teacher: teachersMap.get(r.enseignant_id) ?? null,
        versions: versionsByResource.get(r.id) ?? [],
        enrolled: isStudent && user ? enrolledModuleSet.has(r.module_id) : true,
      })
    );

    return res.json({
      count: enriched.length,
      resources: enriched,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/resources
 * Creates a new versioned course resource (v1) with SHA-256 checksum and
 * private storage (no public URL). Accepts multipart/form-data ('file') or JSON.
 * Authorship is restricted to teachers: N1/N2/N3 have read-only access (CDC v6).
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  parseOptionalFileUpload,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const moduleId = typeof body.module_id === 'string' ? body.module_id.trim() : '';
      const titre = typeof body.titre === 'string' ? body.titre.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : null;
      const typeRessource =
        typeof body.type_ressource === 'string' && body.type_ressource.trim()
          ? body.type_ressource.trim().toUpperCase()
          : 'COURS';
      const noteVersion =
        typeof body.note_version === 'string' && body.note_version.trim()
          ? body.note_version.trim()
          : 'Version initiale';

      if (!moduleId || !titre) {
        return res.status(400).json({
          error: 'module_id et titre sont requis',
        });
      }

      const mod = await findModuleById(moduleId);
      if (!mod) {
        return res.status(404).json({
          error: `Module '${moduleId}' introuvable`,
        });
      }

      const actorId = req.user!.id;
      const resourceId = crypto.randomUUID();
      const versionId = crypto.randomUUID();
      const now = new Date().toISOString();

      const fileBuffer = req.file
        ? req.file.buffer
        : buildDefaultPdfBuffer(titre, mod.code, 1, noteVersion);
      const rawFileName = req.file
        ? req.file.originalname
        : `${sanitizeFileName(titre)}-v1.pdf`;
      const fileName = sanitizeFileName(rawFileName);
      const mimeType = req.file
        ? req.file.mimetype || 'application/octet-stream'
        : 'application/pdf';
      const checksumSha256 = computeSha256(fileBuffer);
      const storagePath = `${mod.code.toLowerCase()}/${resourceId}/v1-${fileName}`;

      await storePrivateResourceFile(storagePath, fileBuffer, mimeType, fileName);

      let createdResource: Ressource = {
        id: resourceId,
        module_id: moduleId,
        enseignant_id: actorId,
        titre,
        description,
        type: mimeType === 'application/pdf' ? 'PDF' : 'FICHIER',
        type_ressource: typeRessource,
        storage_path: storagePath,
        taille_octets: fileBuffer.length,
        version_courante: 1,
        visibilite: 'PUBLIEE',
        nombre_telechargements: 0,
        publie_le: now,
        created_at: now,
        updated_at: now,
      };

      let createdVersion: RessourceVersion = {
        id: versionId,
        ressource_id: resourceId,
        numero_version: 1,
        fichier_path: storagePath,
        fichier_nom: fileName,
        fichier_mime: mimeType,
        taille_octets: fileBuffer.length,
        checksum_sha256: checksumSha256,
        note_version: noteVersion,
        televerse_par: actorId,
        created_at: now,
      };

      let persistedInSupabase = false;
      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data: resData, error: resErr } = await supabaseAdmin
            .from('ressources')
            .insert({
              id: resourceId,
              module_id: moduleId,
              enseignant_id: actorId,
              titre,
              description,
              type_ressource: typeRessource,
              version_courante: 1,
              visibilite: 'PUBLIEE',
              created_at: now,
              updated_at: now,
            })
            .select('*')
            .single();

          if (!resErr && resData) {
            const { data: verData, error: verErr } = await supabaseAdmin
              .from('ressource_versions')
              .insert({
                id: versionId,
                ressource_id: resourceId,
                numero_version: 1,
                fichier_path: storagePath,
                fichier_nom: fileName,
                fichier_mime: mimeType,
                taille_octets: fileBuffer.length,
                checksum_sha256: checksumSha256,
                note_version: noteVersion,
                televerse_par: actorId,
                created_at: now,
              })
              .select('*')
              .single();

            if (!verErr && verData) {
              createdResource = resData as Ressource;
              createdVersion = verData as RessourceVersion;
              persistedInSupabase = true;
              invalidateCache('table:ressources', 'table:ressource_versions');
            } else if (verErr) {
              console.warn('[Resources] Supabase insert version fallback:', verErr.message);
            }
          } else if (resErr) {
            console.warn('[Resources] Supabase insert resource fallback:', resErr.message);
          }
        } catch (err) {
          console.warn('[Resources] Supabase POST / fallback:', getErrorMessage(err));
        }
      }

      if (!persistedInSupabase) {
        store.ressources.unshift(createdResource);
        store.ressource_versions.push(createdVersion);
      }

      await logAudit({
        entiteType: 'RESSOURCE',
        entiteId: createdResource.id,
        action: 'CREATE_RESOURCE',
        acteurId: actorId,
        details: {
          module_id: moduleId,
          module_code: mod.code,
          titre,
          version: 1,
          fichier_nom: fileName,
          taille_octets: fileBuffer.length,
          checksum_sha256: checksumSha256,
        },
      });

      const teachersMap = await loadTeachersMap();
      return res.status(201).json({
        resource: sanitizeResource(createdResource, {
          module: mod,
          teacher: teachersMap.get(actorId) ?? { id: actorId, nom_complet: req.user!.nom_complet },
          versions: [createdVersion],
          enrolled: true,
        }),
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/resources/:id/versions
 * Appends a new incremented version (v2, v3, ...) to an existing resource.
 * Teachers only (CDC v6).
 */
router.post(
  '/:id/versions',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  parseOptionalFileUpload,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const resource = await findResourceById(id);
      if (!resource) {
        return res.status(404).json({
          error: `Ressource '${id}' introuvable`,
        });
      }

      if (
        req.user!.role === ROLES.A2_ENSEIGNANT &&
        resource.enseignant_id !== req.user!.id
      ) {
        return res.status(403).json({
          error: "Accès refusé : vous n'êtes pas l'auteur de cette ressource",
        });
      }

      const existingVersions = await loadResourceVersions(id);
      const maxExistingVersion = existingVersions.reduce(
        (max, v) => (v.numero_version > max ? v.numero_version : max),
        resource.version_courante ?? 1
      );
      const nextVersion = maxExistingVersion + 1;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const noteVersion =
        typeof body.note_version === 'string' && body.note_version.trim()
          ? body.note_version.trim()
          : `Mise à jour v${nextVersion}`;
      const requestedFileName =
        typeof body.fichier_nom === 'string' && body.fichier_nom.trim()
          ? body.fichier_nom.trim()
          : null;

      const mod = await findModuleById(resource.module_id);
      const modulePrefix = (mod?.code ?? resource.module_id).toLowerCase();

      const fileBuffer = req.file
        ? req.file.buffer
        : buildDefaultPdfBuffer(resource.titre, mod?.code ?? 'MOD', nextVersion, noteVersion);
      const rawFileName = req.file
        ? req.file.originalname
        : requestedFileName ?? `${sanitizeFileName(resource.titre)}-v${nextVersion}.pdf`;
      const fileName = sanitizeFileName(rawFileName);
      const mimeType = req.file
        ? req.file.mimetype || 'application/octet-stream'
        : 'application/pdf';
      const checksumSha256 = computeSha256(fileBuffer);
      const storagePath = `${modulePrefix}/${resource.id}/v${nextVersion}-${fileName}`;

      await storePrivateResourceFile(storagePath, fileBuffer, mimeType, fileName);

      const actorId = req.user!.id;
      const now = new Date().toISOString();
      const versionId = crypto.randomUUID();

      let newVersion: RessourceVersion = {
        id: versionId,
        ressource_id: resource.id,
        numero_version: nextVersion,
        fichier_path: storagePath,
        fichier_nom: fileName,
        fichier_mime: mimeType,
        taille_octets: fileBuffer.length,
        checksum_sha256: checksumSha256,
        note_version: noteVersion,
        televerse_par: actorId,
        created_at: now,
      };

      let updatedResource: Ressource = {
        ...resource,
        version_courante: nextVersion,
        storage_path: storagePath,
        taille_octets: fileBuffer.length,
        updated_at: now,
      };

      let persistedInSupabase = false;
      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data: verData, error: verErr } = await supabaseAdmin
            .from('ressource_versions')
            .insert({
              id: versionId,
              ressource_id: resource.id,
              numero_version: nextVersion,
              fichier_path: storagePath,
              fichier_nom: fileName,
              fichier_mime: mimeType,
              taille_octets: fileBuffer.length,
              checksum_sha256: checksumSha256,
              note_version: noteVersion,
              televerse_par: actorId,
              created_at: now,
            })
            .select('*')
            .single();

          if (!verErr && verData) {
            newVersion = verData as RessourceVersion;
            const { data: resData, error: resErr } = await supabaseAdmin
              .from('ressources')
              .update({
                version_courante: nextVersion,
                updated_at: now,
              })
              .eq('id', resource.id)
              .select('*')
              .single();

            if (!resErr && resData) {
              updatedResource = resData as Ressource;
              persistedInSupabase = true;
              invalidateCache('table:ressources', 'table:ressource_versions');
            }
          } else if (verErr) {
            console.warn('[Resources] Supabase POST /:id/versions fallback:', verErr.message);
          }
        } catch (err) {
          console.warn('[Resources] Supabase version error fallback:', getErrorMessage(err));
        }
      }

      if (!persistedInSupabase) {
        const idx = store.ressources.findIndex((r) => r.id === resource.id);
        if (idx >= 0) {
          store.ressources[idx] = updatedResource;
        }
        store.ressource_versions.push(newVersion);
      }

      await logAudit({
        entiteType: 'RESSOURCE',
        entiteId: resource.id,
        action: 'ADD_RESOURCE_VERSION',
        acteurId: actorId,
        details: {
          module_id: resource.module_id,
          version: nextVersion,
          fichier_nom: fileName,
          taille_octets: fileBuffer.length,
          checksum_sha256: checksumSha256,
        },
      });

      const teachersMap = await loadTeachersMap();
      const allVersions = [...existingVersions, newVersion];

      return res.status(201).json({
        resource: sanitizeResource(updatedResource, {
          module: mod,
          teacher: teachersMap.get(updatedResource.enseignant_id) ?? null,
          versions: allVersions,
          enrolled: true,
        }),
        version: sanitizeVersion(newVersion),
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/resources/:id/download
 * Verifies student enrollment in the resource's module (403 Forbidden if unenrolled)
 * before generating a 60-second Signed URL.
 */
router.get(
  '/:id/download',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const resource = await findResourceById(id);
      if (!resource) {
        return res.status(404).json({
          error: `Ressource '${id}' introuvable`,
        });
      }

      if (
        req.user?.role === ROLES.A3_ATS ||
        req.user?.role === ROLES.N3_RECTORAT ||
        (req.user?.role === ROLES.R2_ADJOINT && !hasActiveDelegation(req.user.id, 'VIEW_RESOURCES'))
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce profil n'a pas accès aux ressources pédagogiques",
        });
      }

      // CRITICAL ENROLLMENT CHECK (M3 Security)
      if (
        req.user?.role === ROLES.A3_ATS ||
        req.user?.role === ROLES.N3_RECTORAT ||
        (req.user?.role === ROLES.R2_ADJOINT && !hasActiveDelegation(req.user.id, 'VIEW_RESOURCES'))
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce profil n'a pas accès aux ressources pédagogiques",
        });
      }

      if (req.user?.role === ROLES.A1_ETUDIANT) {
        const enrolled = await isStudentEnrolledInModule(req.user.id, resource.module_id);
        if (!enrolled) {
          return res.status(403).json({
            error: 'Accès réservé aux inscrits du module',
          });
        }
      }

      const versions = await loadResourceVersions(resource.id);
      const requestedVersionRaw = req.query.version;
      let targetVersionNumber = resource.version_courante ?? 1;

      if (requestedVersionRaw !== undefined) {
        const parsed = Number(requestedVersionRaw);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          return res.status(400).json({
            error: 'Paramètre version invalide',
          });
        }
        targetVersionNumber = parsed;
      }

      const version =
        versions.find((v) => v.numero_version === targetVersionNumber) ||
        (requestedVersionRaw === undefined
          ? [...versions].sort((a, b) => b.numero_version - a.numero_version)[0]
          : undefined);

      if (!version) {
        return res.status(404).json({
          error: `Version ${targetVersionNumber} introuvable pour cette ressource`,
        });
      }

      // Increment download counter once per user & record unique student viewer (R-05)
      const downloaderId = req.user?.id ?? null;
      let downloaders = store.resourceDownloaders.get(resource.id);
      if (!downloaders) {
        downloaders = new Set<string>();
        store.resourceDownloaders.set(resource.id, downloaders);
      }

      const isFirstDownloadByUser = !downloaderId || !downloaders.has(downloaderId);
      if (isFirstDownloadByUser) {
        if (downloaderId) downloaders.add(downloaderId);
        const currentDownloads = Math.max(
          resource.nombre_telechargements ?? 0,
          store.resourceDownloads.get(resource.id) ?? 0
        );
        const nextDownloads = currentDownloads + 1;
        resource.nombre_telechargements = nextDownloads;
        store.resourceDownloads.set(resource.id, nextDownloads);
        const inMemResource = store.ressources.find((r) => r.id === resource.id);
        if (inMemResource) {
          inMemResource.nombre_telechargements = nextDownloads;
        }
        if (isSupabaseActive() && supabaseAdmin) {
          try {
            await supabaseAdmin
              .from('ressources')
              .update({ nombre_telechargements: nextDownloads })
              .eq('id', resource.id);
          } catch (err) {
            console.warn('[Resources] Supabase download count update fallback:', getErrorMessage(err));
          }
        }
      }

      if (req.user?.role === ROLES.A1_ETUDIANT) {
        let viewers = store.resourceViews.get(resource.id);
        if (!viewers) {
          viewers = new Set<string>();
          store.resourceViews.set(resource.id, viewers);
        }
        viewers.add(req.user.id);
      }

      const ttlSeconds = config.storage.signedUrlTtlSeconds;
      let signedUrl: string | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin.storage
            .from(config.storage.resourcesBucket)
            .createSignedUrl(version.fichier_path, ttlSeconds);

          if (!error && data?.signedUrl) {
            signedUrl = data.signedUrl;
          }
        } catch (err) {
          console.warn('[Resources] Supabase createSignedUrl fallback:', getErrorMessage(err));
        }
      }

      if (!signedUrl) {
        const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
        const sig = signResourceDownloadToken(resource.id, version.numero_version, exp);
        signedUrl = `/api/resources/${resource.id}/signed?v=${version.numero_version}&exp=${exp}&sig=${sig}`;
      }

      await logAudit({
        entiteType: 'RESSOURCE',
        entiteId: resource.id,
        action: 'DOWNLOAD_RESOURCE_SIGNED_URL',
        acteurId: req.user?.id ?? null,
        details: {
          module_id: resource.module_id,
          version: version.numero_version,
          expiresInSeconds: ttlSeconds,
        },
      });

      return res.status(200).json({
        signedUrl,
        expiresInSeconds: ttlSeconds,
        ressource: {
          id: resource.id,
          titre: resource.titre,
          module_id: resource.module_id,
          version_courante: resource.version_courante ?? version.numero_version,
        },
        version: {
          numero_version: version.numero_version,
          fichier_nom: version.fichier_nom,
          fichier_mime: version.fichier_mime ?? 'application/pdf',
          taille_octets: version.taille_octets ?? null,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/resources/:id/signed
 * Serves a protected resource file only when the 60s HMAC-SHA256 signature is
 * valid and unexpired (verified with crypto.timingSafeEqual).
 */
router.get(
  '/:id/signed',
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { v, exp, sig } = req.query;

      if (typeof v !== 'string' || typeof exp !== 'string' || typeof sig !== 'string') {
        return res.status(403).json({
          error: 'Lien signé expiré ou invalide (TTL 60s)',
        });
      }

      const versionNumber = Number(v);
      const expTimestamp = Number(exp);
      if (
        !Number.isInteger(versionNumber) ||
        versionNumber <= 0 ||
        !Number.isInteger(expTimestamp) ||
        expTimestamp <= 0
      ) {
        return res.status(403).json({
          error: 'Lien signé expiré ou invalide (TTL 60s)',
        });
      }

      const nowSeconds = Math.floor(Date.now() / 1000);
      if (nowSeconds > expTimestamp) {
        return res.status(403).json({
          error: 'Lien signé expiré ou invalide (TTL 60s)',
        });
      }

      const expectedSig = signResourceDownloadToken(id, versionNumber, expTimestamp);
      const sigBuffer = Buffer.from(sig, 'utf8');
      const expectedBuffer = Buffer.from(expectedSig, 'utf8');

      if (
        sigBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
      ) {
        return res.status(403).json({
          error: 'Lien signé expiré ou invalide (TTL 60s)',
        });
      }

      const resource = await findResourceById(id);
      if (!resource) {
        return res.status(404).json({
          error: `Ressource '${id}' introuvable`,
        });
      }

      const versions = await loadResourceVersions(resource.id);
      const version = versions.find((item) => item.numero_version === versionNumber);
      if (!version) {
        return res.status(404).json({
          error: `Version ${versionNumber} introuvable`,
        });
      }

      let privateEntry = store.privateFiles.get(version.fichier_path);

      if (!privateEntry && isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin.storage
            .from(config.storage.resourcesBucket)
            .download(version.fichier_path);
          if (!error && data) {
            const arrayBuf = await data.arrayBuffer();
            privateEntry = {
              buffer: Buffer.from(arrayBuf),
              mimeType: version.fichier_mime || 'application/pdf',
              fileName: version.fichier_nom,
            };
          }
        } catch (err) {
          console.warn('[Resources] Supabase download fallback:', getErrorMessage(err));
        }
      }

      const expectedMime = (version.fichier_mime || '').toLowerCase();
      const isPdfResource =
        !expectedMime ||
        expectedMime.includes('pdf') ||
        version.fichier_nom.toLowerCase().endsWith('.pdf');

      if (!privateEntry && !isPdfResource) {
        return res.status(404).json({
          error: 'Fichier introuvable dans le stockage',
        });
      }

      const mod = await findModuleById(resource.module_id);
      const buffer =
        privateEntry?.buffer ??
        buildDefaultPdfBuffer(
          resource.titre,
          mod?.code ?? 'UBMA',
          version.numero_version,
          version.note_version
        );
      const mimeType = privateEntry?.mimeType || version.fichier_mime || 'application/pdf';
      const downloadFileName = sanitizeHeaderFileName(
        privateEntry?.fileName || version.fichier_nom
      );

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFileName}"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(buffer);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * Merges persisted R-06 comments from Supabase into the in-memory cache so they
 * survive backend restarts and page refreshes. Optionally scoped to one resource.
 */
async function syncCommentsFromDb(resourceId?: string): Promise<void> {
  if (!isSupabaseActive() || !supabaseAdmin) return;
  const admin = supabaseAdmin;
  try {
    const cacheKey = resourceId ? `table:ressource_commentaires:${resourceId}` : 'table:ressource_commentaires';
    const data = await cachedQuery(
      cacheKey,
      CACHE_TTL.DYNAMIC_MS,
      async () => {
        let query = admin.from('ressource_commentaires').select('*');
        if (resourceId) query = query.eq('ressource_id', resourceId);
        const { data: rows, error } = await query;
        if (error || !Array.isArray(rows)) {
          if (error) console.warn('[Resources] Supabase comments load failed:', error.message);
          return null;
        }
        return rows as RessourceCommentaire[];
      },
      { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
    );
    if (!data) return;
    const byId = new Map(store.ressource_commentaires.map((c) => [c.id, c]));
    for (const row of data) {
      const existing = byId.get(row.id);
      if (existing) {
        Object.assign(existing, row);
      } else {
        store.ressource_commentaires.push(row);
      }
    }
  } catch (err) {
    console.warn('[Resources] Supabase comments load fallback to memory:', err);
  }
}

async function enrichCommentAsync(c: RessourceCommentaire) {
  const author =
    store.utilisateurs.find((u) => u.id === c.auteur_id) ?? (await findUserById(c.auteur_id));
  return {
    ...c,
    auteur_nom: author?.nom_complet ?? 'Utilisateur',
    auteur_role: author?.role ?? null,
    is_teacher: author?.role === ROLES.A2_ENSEIGNANT,
  };
}

/**
 * GET /api/resources/:id/comments
 * Lists threaded e-learning comments & replies for a resource (R-06).
 * Unenrolled students receive 403 Forbidden.
 */
router.get(
  '/:id/comments',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const resource = await findResourceById(id);
      if (!resource) {
        return res.status(404).json({ error: `Ressource '${id}' introuvable` });
      }

      if (
        req.user?.role === ROLES.A3_ATS ||
        req.user?.role === ROLES.N3_RECTORAT ||
        (req.user?.role === ROLES.R2_ADJOINT && !hasActiveDelegation(req.user.id, 'VIEW_RESOURCES'))
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce profil n'a pas accès aux ressources pédagogiques",
        });
      }

      if (req.user?.role === ROLES.A1_ETUDIANT) {
        const enrolled = await isStudentEnrolledInModule(req.user.id, resource.module_id);
        if (!enrolled) {
          return res.status(403).json({ error: 'Accès réservé aux inscrits du module' });
        }
      }

      await syncCommentsFromDb(id);
      const comments = await Promise.all(
        store.ressource_commentaires
          .filter((c) => c.ressource_id === id)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
          .map(enrichCommentAsync)
      );

      return res.json({ count: comments.length, comments });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/resources/:id/comments
 * Posts a new comment/question or reply under a published resource (R-06).
 * Only enrolled students (A1) and teachers (A2) can post.
 */
router.post(
  '/:id/comments',
  authenticateJWT,
  requireRole(ROLES.A1_ETUDIANT, ROLES.A2_ENSEIGNANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const resource = await findResourceById(id);
      if (!resource) {
        return res.status(404).json({ error: `Ressource '${id}' introuvable` });
      }

      if (req.user!.role === ROLES.A1_ETUDIANT) {
        const enrolled = await isStudentEnrolledInModule(req.user!.id, resource.module_id);
        if (!enrolled) {
          return res.status(403).json({ error: 'Accès réservé aux inscrits du module' });
        }
      }

      const body = (req.body ?? {}) as { contenu?: unknown; parent_id?: unknown };
      const contenu = typeof body.contenu === 'string' ? body.contenu.trim() : '';
      if (!contenu) {
        return res.status(400).json({ error: 'Le contenu du commentaire est requis' });
      }
      if (contenu.length > 2000) {
        return res.status(400).json({ error: 'Commentaire trop long (max 2000 caractères)' });
      }

      let resolvedParentId: string | null = null;
      let parentAuthorId: string | null = null;
      if (typeof body.parent_id === 'string' && body.parent_id.trim()) {
        await syncCommentsFromDb(id);
        const parent = store.ressource_commentaires.find(
          (c) => c.id === body.parent_id && c.ressource_id === id
        );
        if (!parent) {
          return res.status(404).json({ error: 'Commentaire parent introuvable pour cette ressource' });
        }
        // Keep threads cleanly 2-level (comment → replies)
        resolvedParentId = parent.parent_id ?? parent.id;
        parentAuthorId = parent.auteur_id;
      }

      const nowIso = new Date().toISOString();
      const entry: RessourceCommentaire = {
        id: crypto.randomUUID(),
        ressource_id: id,
        parent_id: resolvedParentId,
        auteur_id: req.user!.id,
        contenu,
        created_at: nowIso,
        updated_at: nowIso,
      };

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('ressource_commentaires')
          .insert(entry)
          .select('*')
          .single();
        if (error) {
          console.error('[Resources] Supabase comment insert failed:', error.message);
          return res.status(500).json({
            error: "Impossible d'enregistrer le commentaire. Veuillez réessayer.",
          });
        }
        if (data) Object.assign(entry, data);
        invalidateCache('table:ressource_commentaires');
      }
      store.ressource_commentaires.push(entry);

      if (req.user!.role === ROLES.A1_ETUDIANT && resource.enseignant_id !== req.user!.id) {
        await createNotification({
          destinataire_id: resource.enseignant_id,
          titre: `Nouveau commentaire sur "${resource.titre}"`,
          message: `${req.user!.nom_complet} : ${contenu.slice(0, 120)}`,
          severite: 'INFO',
          type: 'RESSOURCE_COMMENTAIRE',
          lien_action: '/resources',
          metadata: { ressource_id: id, comment_id: entry.id },
        });
      } else if (parentAuthorId && parentAuthorId !== req.user!.id) {
        await createNotification({
          destinataire_id: parentAuthorId,
          titre: `Réponse à votre question sur "${resource.titre}"`,
          message: `${req.user!.nom_complet} : ${contenu.slice(0, 120)}`,
          severite: 'INFO',
          type: 'RESSOURCE_COMMENTAIRE',
          lien_action: '/resources',
          metadata: { ressource_id: id, comment_id: entry.id, parent_id: resolvedParentId },
        });
      }

      await logAudit({
        entiteType: 'RESSOURCE_COMMENTAIRE',
        entiteId: entry.id,
        action: resolvedParentId ? 'REPLY_RESOURCE_COMMENT' : 'CREATE_RESOURCE_COMMENT',
        acteurId: req.user!.id,
        details: { ressource_id: id, parent_id: resolvedParentId },
      });

      return res.status(201).json({ comment: await enrichCommentAsync(entry) });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
