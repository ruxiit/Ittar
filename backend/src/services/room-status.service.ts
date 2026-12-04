import crypto from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, findRoomByCode, isSupabaseActive } from '../data/store.js';
import type { Notification, Salle, SalleStatut } from '../types/domain.js';
import { logAudit } from './audit.service.js';
import { loadTimetableContext } from './timetable-data.service.js';
import { getSeanceEdtId, getSeanceRecipientStudentIds } from './timetable-scope.service.js';

export interface UpdateRoomStatusResult {
  ok: true;
  room: Salle;
  disabledSeancesCount: number;
  disabledSeanceIds: string[];
  notifiedTeachersCount: number;
  notifiedStudentsCount: number;
}

export interface UpdateRoomStatusError {
  ok: false;
  status: number;
  error: string;
}

export async function updateRoomStatusAndHandleMaintenance(params: {
  code: string;
  nextStatus: SalleStatut;
  actorId?: string | null;
  motif?: string | null;
}): Promise<UpdateRoomStatusResult | UpdateRoomStatusError> {
  const normCode = params.code.trim().toUpperCase();
  if (!normCode) {
    return { ok: false, status: 400, error: 'Code de salle requis' };
  }

  const existingRoom = await findRoomByCode(normCode);
  if (!existingRoom) {
    return { ok: false, status: 404, error: `Salle '${normCode}' introuvable` };
  }

  const now = new Date().toISOString();
  let updatedRoom: Salle = {
    ...existingRoom,
    statut: params.nextStatus,
    statut_r13: params.nextStatus,
  };

  if (isSupabaseActive() && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('salles')
      .update({ statut: params.nextStatus })
      .eq('code', existingRoom.code)
      .select('*')
      .single();

    if (error) {
      return { ok: false, status: 500, error: error.message };
    }
    if (data) {
      updatedRoom = {
        ...(data as Salle),
        statut: params.nextStatus,
        statut_r13: params.nextStatus,
      };
    }
  }

  // Keep in-memory store synced for immediate R13 mock & fallback consistency
  const memRoom = store.salles.find((r) => r.code.toUpperCase() === normCode);
  if (memRoom) {
    memRoom.statut = params.nextStatus;
    memRoom.statut_r13 = params.nextStatus;
  }

  const disabledSeanceIds: string[] = [];
  let notifiedTeachersCount = 0;
  let notifiedStudentsCount = 0;

  if (params.nextStatus === 'MAINTENANCE' || params.nextStatus === 'INDISPONIBLE') {
    const ctx = await loadTimetableContext();
    const affectedSeances = ctx.seances.filter((s) => {
      if (s.statut === 'ANNULEE' || s.archivee) return false;
      const edt = ctx.maps.edts.get(s.emploi_du_temps_id ?? s.emploi_id ?? '');
      if (edt?.statut === 'ARCHIVE') return false;
      return (s.salle_code ?? '').trim().toUpperCase() === normCode;
    });

    if (affectedSeances.length > 0) {
      const reason =
        params.motif?.trim() || `القاعة ${normCode} تحت الصيانة (Salle en maintenance R13)`;
      const affectedIds = affectedSeances.map((s) => s.id);
      disabledSeanceIds.push(...affectedIds);

      if (isSupabaseActive() && supabaseAdmin) {
        const { error: sErr } = await supabaseAdmin
          .from('seances')
          .update({
            qr_actif: false,
            motif_annulation: reason,
          })
          .in('id', affectedIds);

        if (sErr) {
          return { ok: false, status: 500, error: sErr.message };
        }

        await supabaseAdmin
          .from('sessions_qr')
          .update({ active: false, cloture_a: now })
          .in('seance_id', affectedIds)
          .eq('active', true);
      }

      const affectedIdSet = new Set(affectedIds);
      for (const ms of store.seances) {
        if (affectedIdSet.has(ms.id)) {
          ms.qr_actif = false;
          ms.motif_annulation = reason;
          ms.updated_at = now;
        }
      }
      for (const qr of store.sessions_qr) {
        if (affectedIdSet.has(qr.seance_id) && qr.active) {
          qr.active = false;
          qr.cloture_a = now;
        }
      }

      // Build notifications for every affected teacher, enrolled students, and department head (N1)
      const notifRows: Notification[] = [];
      const seenTeacherKeys = new Set<string>();
      const seenStudentKeys = new Set<string>();
      const seenChefKeys = new Set<string>();

      for (const seance of affectedSeances) {
        const mod = ctx.maps.modules.get(seance.module_id);
        const modLabel = mod?.nom ?? mod?.intitule ?? mod?.code ?? seance.module_id;
        const slotText = `${seance.jour_semaine ?? ''} ${seance.creneau_horaire ?? ''}`.trim();
        const grp = seance.groupe_id ? ctx.maps.groupes.get(seance.groupe_id) : undefined;
        const targetText = grp?.code ?? ctx.maps.sections.get(seance.section_id)?.code ?? '';

        const title = `تعليق حصة مؤقتاً — صيانة القاعة ${normCode}`;
        const message = `تم تعطيل حصة ${modLabel}${targetText ? ` (${targetText})` : ''} يوم ${slotText} مؤقتاً لأن القاعة ${normCode} تحت الصيانة (تبقى محفوظة في الجدول وقابلة للتعديل من القسم).`;

        const teacherKey = `${seance.enseignant_id}:${seance.id}`;
        if (seance.enseignant_id && !seenTeacherKeys.has(teacherKey)) {
          seenTeacherKeys.add(teacherKey);
          notifiedTeachersCount += 1;
          notifRows.push({
            id: crypto.randomUUID(),
            destinataire_id: seance.enseignant_id,
            titre: title,
            message,
            type: 'MAINTENANCE',
            severite: 'URGENT',
            lu: false,
            lue: false,
            lien_action: '/portal?tab=timetable',
            metadata: { salle_code: normCode, seance_id: seance.id, role_cible: 'A2_ENSEIGNANT' },
            lue_a: null,
            created_at: now,
          });
        }

        const studentIds = await getSeanceRecipientStudentIds(seance, ctx.groupes);
        for (const sid of studentIds) {
          const studentKey = `${sid}:${seance.id}`;
          if (seenStudentKeys.has(studentKey)) continue;
          seenStudentKeys.add(studentKey);
          notifiedStudentsCount += 1;
          notifRows.push({
            id: crypto.randomUUID(),
            destinataire_id: sid,
            titre: title,
            message,
            type: 'MAINTENANCE',
            severite: 'URGENT',
            lu: false,
            lue: false,
            lien_action: '/portal?tab=timetable',
            metadata: { salle_code: normCode, seance_id: seance.id, role_cible: 'A1_ETUDIANT' },
            lue_a: null,
            created_at: now,
          });
        }

        const edtId = getSeanceEdtId(seance);
        const edt = edtId ? ctx.maps.edts.get(edtId) : undefined;
        const deptId = edt?.departement_id ?? ctx.maps.sections.get(seance.section_id)?.departement_id;
        const deptChefs = ctx.utilisateurs.filter(
          (u) =>
            u.role === ROLES.N1_CHEF_DEPT &&
            (!deptId || u.departement_id === deptId) &&
            u.id !== params.actorId
        );
        for (const chef of deptChefs) {
          const chefKey = `${chef.id}:${seance.id}`;
          if (seenChefKeys.has(chefKey)) continue;
          seenChefKeys.add(chefKey);
          notifRows.push({
            id: crypto.randomUUID(),
            destinataire_id: chef.id,
            titre: title,
            message: `القاعة ${normCode} تحت الصيانة : الحصة ${modLabel}${targetText ? ` (${targetText})` : ''} (${slotText}) معطلة وقابلة لتغيير القاعة أو التوقيت.`,
            type: 'MAINTENANCE',
            severite: 'URGENT',
            lu: false,
            lue: false,
            lien_action: '/portal?tab=timetable',
            metadata: { salle_code: normCode, seance_id: seance.id, role_cible: 'N1_CHEF_DEPT' },
            lue_a: null,
            created_at: now,
          });
        }
      }

      if (notifRows.length > 0) {
        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin.from('notifications').insert(
            notifRows.map((n) => ({
              id: n.id,
              destinataire_id: n.destinataire_id,
              titre: n.titre,
              message: n.message,
              type: n.type,
              severite: n.severite,
              lue: false,
              lien_action: n.lien_action,
              metadata: n.metadata,
              created_at: n.created_at,
            }))
          );
        } else {
          store.notifications.push(...notifRows);
        }
      }
    }
  } else if (params.nextStatus === 'DISPONIBLE') {
    const ctx = await loadTimetableContext();
    const affectedIds = ctx.seances
      .filter((s) => {
        if (s.statut === 'ANNULEE' || s.archivee) return false;
        const edt = ctx.maps.edts.get(s.emploi_du_temps_id ?? s.emploi_id ?? '');
        if (edt?.statut === 'ARCHIVE') return false;
        return (s.salle_code ?? '').trim().toUpperCase() === normCode;
      })
      .map((s) => s.id);

    if (affectedIds.length > 0) {
      if (isSupabaseActive() && supabaseAdmin) {
        await supabaseAdmin
          .from('seances')
          .update({ motif_annulation: null })
          .in('id', affectedIds);
      }

      const affectedIdSet = new Set(affectedIds);
      for (const ms of store.seances) {
        if (affectedIdSet.has(ms.id)) {
          ms.motif_annulation = null;
          ms.updated_at = now;
        }
      }
    }
  }

  await logAudit({
    entiteType: 'SALLE',
    entiteId: normCode,
    action: 'ROOM_STATUS_UPDATE',
    acteurId: params.actorId ?? null,
    details: {
      code: normCode,
      statut: params.nextStatus,
      disabledSeancesCount: disabledSeanceIds.length,
      notifiedTeachersCount,
      notifiedStudentsCount,
    },
  });

  return {
    ok: true,
    room: updatedRoom,
    disabledSeancesCount: disabledSeanceIds.length,
    disabledSeanceIds,
    notifiedTeachersCount,
    notifiedStudentsCount,
  };
}
