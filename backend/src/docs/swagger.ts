import type { JsonObject } from 'swagger-ui-express';

const errorSchema = {
  type: 'object',
  properties: {
    error: { type: 'string', example: 'Accès réservé aux inscrits du module' },
  },
  required: ['error'],
};

const jsonErrorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
    },
  },
});

export const swaggerSpec: JsonObject = {
  openapi: '3.0.3',
  info: {
    title: 'إطار · Ittar API — PUI Module R2 Pédagogie (UBMA)',
    version: '1.0.0',
    description:
      "API officielle du module Pédagogie (R2) de la plateforme universitaire intégrée إطار · Ittar (Université Badji Mokhtar - Annaba). Couvre l'authentification RBAC, les mocks R13/PROGRES avec mode dégradé, M1 (Emplois du temps & Séances anti-conflit), M2 (QR dynamique HMAC-SHA256 20s, Présences & Justificatifs), M3 (Ressources pédagogiques versionnées protégées par Signed URLs 60s), W3 (Exclusions & vérification PDF) et la piste d'audit immuable.",
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Serveur API local (Express + TypeScript)',
    },
  ],
  tags: [
    { name: 'Health', description: 'État du service et mode de persistance' },
    { name: 'Auth', description: 'Authentification JWT, RBAC et changement de persona démo' },
    { name: 'Mocks (R13 & PROGRES)', description: 'Simulateurs R13 Salles, PROGRES lecture seule et chaos engineering' },
    { name: 'M1 - Emploi du Temps & Séances', description: 'Planification de séances sans conflit et intégration R13' },
    { name: 'M2 - QR & Présences', description: 'QR dynamique HMAC-SHA256 (fenêtre 20s + grâce 5s) et suivi des présences' },
    { name: 'M2 - Justificatifs', description: 'Dépôt et validation des justificatifs d’absence' },
    { name: 'M3 - Ressources Protégées', description: 'Supports versionnés sans URL publique — Signed URLs 60s et contrôle d’inscription' },
    { name: 'W3 - Exclusions & Vérification', description: 'Détection des seuils d’absence, décision gouvernance, sync PROGRES et vérification PDF' },
    { name: 'Audit & Notifications', description: 'Journal d’audit immuable et notifications utilisateurs' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Jeton JWT obtenu via POST /api/auth/login ou POST /api/auth/demo-switch',
      },
    },
    schemas: {
      ErrorResponse: errorSchema,
      AuthUser: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          nom_complet: { type: 'string' },
          role: {
            type: 'string',
            enum: ['A1_ETUDIANT', 'A2_ENSEIGNANT', 'A3_ATS', 'N1_CHEF_DEPT', 'N2_DOYEN', 'N3_RECTORAT'],
          },
          matricule: { type: 'string', nullable: true },
          departement_id: { type: 'string', format: 'uuid', nullable: true },
          faculte_id: { type: 'string', format: 'uuid', nullable: true },
          group_ids: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'etudiant.g1@ubma.dz' },
          password: { type: 'string', example: 'Ittar2026!' },
        },
      },
      DemoSwitchRequest: {
        type: 'object',
        required: ['preset'],
        properties: {
          preset: {
            type: 'string',
            enum: ['N1', 'A2', 'A1_G1', 'A1_G2', 'N2', 'A3', 'N3'],
            example: 'A1_G1',
          },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          token: { type: 'string' },
          user: { $ref: '#/components/schemas/AuthUser' },
          preset: { type: 'string', nullable: true },
        },
      },
      ChaosState: {
        type: 'object',
        properties: {
          r13Offline: { type: 'boolean', example: false },
          progresOffline: { type: 'boolean', example: false },
        },
      },
      Salle: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          code: { type: 'string', example: 'SALLE-I01' },
          nom: { type: 'string', example: 'Salle Info 01' },
          batiment: { type: 'string', nullable: true },
          capacite: { type: 'integer', example: 40 },
          type: { type: 'string', example: 'TD' },
          equipements: { type: 'array', items: { type: 'string' } },
          statut_r13: { type: 'string', enum: ['DISPONIBLE', 'MAINTENANCE', 'INDISPONIBLE'] },
        },
      },
      ProgresReport: {
        type: 'object',
        properties: {
          source: { type: 'string', example: 'PROGRES_READ_ONLY' },
          editable: { type: 'boolean', example: false },
          etudiant_id: { type: 'string', format: 'uuid' },
          matricule: { type: 'string' },
          nom_complet: { type: 'string' },
          annee_universitaire: { type: 'string', example: '2025/2026' },
          semestre: { type: 'string', example: 'S5' },
          moyenne_semestre: { type: 'number', example: 13.45 },
          credits_acquis: { type: 'integer', example: 20 },
          grades: { type: 'array', items: { type: 'object' } },
        },
      },
      SeanceInput: {
        type: 'object',
        required: ['emploi_du_temps_id', 'module_id', 'enseignant_id', 'salle_code', 'jour_semaine', 'creneau_horaire'],
        properties: {
          emploi_du_temps_id: { type: 'string', format: 'uuid' },
          section_id: { type: 'string', format: 'uuid' },
          module_id: { type: 'string', format: 'uuid' },
          groupe_id: { type: 'string', format: 'uuid', nullable: true, description: 'Null pour CM de section, requis pour TD/TP' },
          enseignant_id: { type: 'string', format: 'uuid' },
          salle_code: { type: 'string', example: 'SALLE-I01' },
          type: { type: 'string', enum: ['CM', 'TD', 'TP'], example: 'TD' },
          jour_semaine: { type: 'string', enum: ['SAMEDI', 'DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI'], example: 'LUNDI' },
          creneau_horaire: { type: 'string', example: '08:00-09:30', description: 'Plage 08:00-22:00' },
          date_seance: { type: 'string', format: 'date', nullable: true },
        },
      },
      Seance: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          emploi_du_temps_id: { type: 'string', format: 'uuid' },
          section_id: { type: 'string', format: 'uuid' },
          module_id: { type: 'string', format: 'uuid' },
          groupe_id: { type: 'string', format: 'uuid', nullable: true },
          enseignant_id: { type: 'string', format: 'uuid' },
          salle_code: { type: 'string' },
          type: { type: 'string', enum: ['CM', 'TD', 'TP'] },
          jour_semaine: { type: 'string' },
          creneau_horaire: { type: 'string' },
          date_seance: { type: 'string', nullable: true },
          statut: { type: 'string', enum: ['BROUILLON', 'PUBLIEE', 'ANNULEE', 'RATTRAPAGE'] },
          r13_verifie: { type: 'boolean' },
          qr_actif: { type: 'boolean' },
        },
      },
      QRTokenResponse: {
        type: 'object',
        properties: {
          seance_id: { type: 'string', format: 'uuid' },
          token: { type: 'string' },
          qrDataUrl: { type: 'string' },
          windowSeconds: { type: 'integer', example: 20 },
          graceSeconds: { type: 'integer', example: 5 },
          expiresInSeconds: { type: 'integer' },
        },
      },
      Presence: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          seance_id: { type: 'string', format: 'uuid' },
          etudiant_id: { type: 'string', format: 'uuid' },
          statut: { type: 'string', enum: ['PRESENT', 'ABSENT', 'JUSTIFIE'] },
          mode_saisie: { type: 'string', example: 'QR_DYNAMIQUE' },
          horodatage: { type: 'string', format: 'date-time' },
        },
      },
      Justificatif: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          etudiant_id: { type: 'string', format: 'uuid' },
          presence_id: { type: 'string', format: 'uuid', nullable: true },
          seance_id: { type: 'string', format: 'uuid', nullable: true },
          motif: { type: 'string' },
          statut: { type: 'string', enum: ['EN_ATTENTE', 'VALIDE', 'ACCEPTE', 'REFUSE'] },
          traite_par: { type: 'string', format: 'uuid', nullable: true },
          commentaire_validation: { type: 'string', nullable: true },
          soumis_le: { type: 'string', format: 'date-time' },
        },
      },
      RessourceVersion: {
        type: 'object',
        description: 'Métadonnées de version (aucun chemin de stockage brut ni URL publique exposés)',
        properties: {
          id: { type: 'string', format: 'uuid' },
          ressource_id: { type: 'string', format: 'uuid' },
          numero_version: { type: 'integer', example: 1 },
          fichier_nom: { type: 'string', example: 'chapitre-1-complexite-v1.pdf' },
          fichier_mime: { type: 'string', nullable: true, example: 'application/pdf' },
          taille_octets: { type: 'integer', nullable: true, example: 1245600 },
          checksum_sha256: { type: 'string', nullable: true },
          note_version: { type: 'string', nullable: true },
          televerse_par: { type: 'string', format: 'uuid', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      Ressource: {
        type: 'object',
        description: 'Ressource pédagogique protégée — zéro URL publique exposée',
        properties: {
          id: { type: 'string', format: 'uuid' },
          module_id: { type: 'string', format: 'uuid' },
          module_code: { type: 'string', nullable: true, example: 'ALGO3' },
          module_nom: { type: 'string', nullable: true },
          enseignant_id: { type: 'string', format: 'uuid' },
          enseignant_nom: { type: 'string', nullable: true },
          titre: { type: 'string' },
          description: { type: 'string', nullable: true },
          type_ressource: { type: 'string', example: 'COURS' },
          version_courante: { type: 'integer', example: 1 },
          visibilite: { type: 'string', example: 'PUBLIEE' },
          taille_octets: { type: 'integer', nullable: true },
          nombre_telechargements: { type: 'integer', example: 18 },
          enrolled: { type: 'boolean', example: true },
          protectedDownloadEndpoint: { type: 'string', example: '/api/resources/{id}/download' },
          versions: {
            type: 'array',
            items: { $ref: '#/components/schemas/RessourceVersion' },
          },
        },
      },
      SignedDownloadResponse: {
        type: 'object',
        properties: {
          signedUrl: {
            type: 'string',
            example: '/api/resources/00000015-0000-4000-8000-000000000001/signed?v=1&exp=1764778260&sig=...',
          },
          expiresInSeconds: { type: 'integer', example: 60 },
          ressource: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              titre: { type: 'string' },
              module_id: { type: 'string', format: 'uuid' },
              version_courante: { type: 'integer' },
            },
          },
          version: {
            type: 'object',
            properties: {
              numero_version: { type: 'integer' },
              fichier_nom: { type: 'string' },
              fichier_mime: { type: 'string' },
              taille_octets: { type: 'integer', nullable: true },
            },
          },
        },
      },
      DecisionExclusion: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          etudiant_id: { type: 'string', format: 'uuid' },
          module_id: { type: 'string', format: 'uuid' },
          nb_absences_non_justifiees: { type: 'integer', example: 3 },
          nb_absences_justifiees: { type: 'integer', example: 2 },
          nb_absences_totales: { type: 'integer', example: 5 },
          nb_total_seances: { type: 'integer', example: 12 },
          statut: {
            type: 'string',
            enum: ['EN_ATTENTE_CHEF', 'PROPOSEE', 'CONFIRMEE', 'REFUSEE', 'EXONERE'],
          },
          proposee_par: { type: 'string', format: 'uuid', nullable: true },
          validee_par: { type: 'string', format: 'uuid', nullable: true },
          motif: { type: 'string', nullable: true },
          commentaire_decision: { type: 'string', nullable: true },
          pdf_verification_code: { type: 'string', nullable: true },
          progres_synced: { type: 'boolean' },
          date_proposition: { type: 'string', format: 'date-time' },
          date_decision: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      AuditLog: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          entite_type: { type: 'string', example: 'RESSOURCE' },
          entite_id: { type: 'string', nullable: true },
          action: { type: 'string', example: 'DOWNLOAD_RESOURCE_SIGNED_URL' },
          acteur_id: { type: 'string', format: 'uuid', nullable: true },
          details: { type: 'object', additionalProperties: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          destinataire_id: { type: 'string', format: 'uuid' },
          titre: { type: 'string' },
          message: { type: 'string' },
          severite: { type: 'string', enum: ['INFO', 'WARNING', 'URGENT'] },
          lu: { type: 'boolean' },
          lue: { type: 'boolean' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/': {
      get: {
        tags: ['Health'],
        summary: 'Racine API',
        responses: {
          '200': {
            description: 'API opérationnelle',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
    },
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Vérification de santé du backend',
        responses: {
          '200': {
            description: 'Service en ligne et mode de stockage actif',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    service: { type: 'string', example: 'Ittar Backend' },
                    environment: { type: 'string', example: 'development' },
                    supabaseConfigured: { type: 'boolean' },
                    storageMode: { type: 'string', enum: ['supabase', 'local-fallback'] },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Connexion email + mot de passe',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } },
          },
        },
        responses: {
          '200': {
            description: 'Connexion réussie avec jeton JWT',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          '401': jsonErrorResponse('Identifiants invalides'),
        },
      },
    },
    '/api/auth/demo-switch': {
      post: {
        tags: ['Auth'],
        summary: 'Changer de persona démo (RBAC)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/DemoSwitchRequest' } },
          },
        },
        responses: {
          '200': {
            description: 'Jeton JWT démo émis',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          '400': jsonErrorResponse('Preset démo inconnu'),
          '404': jsonErrorResponse('Compte démo introuvable'),
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Profil utilisateur authentifié',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Utilisateur courant décodé depuis le JWT',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { user: { $ref: '#/components/schemas/AuthUser' } },
                },
              },
            },
          },
          '401': jsonErrorResponse('Jeton manquant ou invalide'),
        },
      },
    },
    '/api/mocks/chaos': {
      get: {
        tags: ['Mocks (R13 & PROGRES)'],
        summary: 'Lire l’état des interrupteurs Chaos (R13 / PROGRES)',
        responses: {
          '200': {
            description: 'État courant de simulation de panne',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ChaosState' } } },
          },
        },
      },
      post: {
        tags: ['Mocks (R13 & PROGRES)'],
        summary: 'Basculer le mode hors ligne R13 ou PROGRES',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ChaosState' } },
          },
        },
        responses: {
          '200': {
            description: 'État Chaos mis à jour',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ChaosState' } } },
          },
          '400': jsonErrorResponse('Valeurs booléennes requises'),
        },
      },
    },
    '/api/mocks/r13/rooms': {
      get: {
        tags: ['Mocks (R13 & PROGRES)'],
        summary: 'Lister les 10 salles du campus (Mock R13)',
        responses: {
          '200': {
            description: 'Liste des salles R13',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    source: { type: 'string', example: 'R13_MOCK' },
                    count: { type: 'integer' },
                    rooms: { type: 'array', items: { $ref: '#/components/schemas/Salle' } },
                  },
                },
              },
            },
          },
          '503': jsonErrorResponse('Service R13 Salles hors ligne'),
        },
      },
    },
    '/api/mocks/r13/rooms/{code}/availability': {
      get: {
        tags: ['Mocks (R13 & PROGRES)'],
        summary: 'Vérifier la disponibilité temps réel d’une salle R13',
        parameters: [
          { name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'SALLE-I01' } },
        ],
        responses: {
          '200': {
            description: 'Statut de disponibilité de la salle',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '404': jsonErrorResponse('Salle introuvable dans R13'),
          '503': jsonErrorResponse('R13 indisponible : délai dépassé (>2s)'),
        },
      },
    },
    '/api/mocks/progres/grades/{etudiantId}': {
      get: {
        tags: ['Mocks (R13 & PROGRES)'],
        summary: 'Consulter les notes PROGRES (strictement lecture seule)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'etudiantId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Relevé PROGRES lecture seule',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ProgresReport' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Un étudiant ne peut consulter que ses propres notes PROGRES'),
          '503': jsonErrorResponse('PROGRES hors ligne'),
        },
      },
    },
    '/api/mocks/progres/absences': {
      post: {
        tags: ['Mocks (R13 & PROGRES)'],
        summary: 'Synchroniser les absences vers PROGRES (idempotent via Idempotency-Key)',
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: true,
            schema: { type: 'string', example: 'excl-2026-0001' },
          },
        ],
        responses: {
          '200': {
            description: 'Synchronisation acceptée ou doublon ignoré',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '400': jsonErrorResponse('En-tête Idempotency-Key requis'),
          '503': jsonErrorResponse('PROGRES hors ligne'),
        },
      },
    },
    '/api/edt': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Lister les emplois du temps selon le périmètre RBAC du rôle',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'departement_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'section_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Liste des emplois du temps',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
      post: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Créer un emploi du temps brouillon pour une section (N1_CHEF_DEPT du département)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['code', 'semestre', 'section_id'],
                properties: {
                  code: { type: 'string' },
                  semestre: { type: 'string' },
                  section_id: { type: 'string', format: 'uuid' },
                  periode: { type: 'string', enum: ['AUTOMNE', 'PRINTEMPS'] },
                  annee_universitaire: { type: 'string' },
                  date_debut: { type: 'string', format: 'date' },
                  date_fin: { type: 'string', format: 'date' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Emploi du temps créé' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant ou hors département'),
        },
      },
    },
    '/api/edt/meta': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Métadonnées de planification (sections, groupes, modules, module_enseignants, salles, créneaux)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Métadonnées filtrées et sans fuite de données personnelles' },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
    },
    '/api/edt/stats': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Indicateurs KPI des emplois du temps (N1, N2, N3)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Indicateurs agrégés' },
          '403': jsonErrorResponse('Rôle insuffisant'),
        },
      },
    },
    '/api/edt/{id}/timeline': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Timeline horodatée W1 (4 étapes) d’un emploi du temps',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Étapes W1 horodatées' },
          '403': jsonErrorResponse('Accès refusé'),
          '404': jsonErrorResponse('Emploi du temps introuvable'),
        },
      },
    },
    '/api/edt/{id}/publish': {
      patch: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Publier et verrouiller un emploi du temps (N1_CHEF_DEPT, re-vérification R13 & génération occurrences)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Emploi du temps publié et verrouillé' },
          '400': jsonErrorResponse('EDT vide'),
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant ou hors département'),
          '404': jsonErrorResponse('Emploi du temps introuvable'),
          '409': jsonErrorResponse('Séances non validées par R13'),
        },
      },
    },
    '/api/edt/{id}/unlock': {
      patch: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Déverrouillage exceptionnel d’un EDT publié (N2_DOYEN uniquement avec motif obligatoire)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['motif'],
                properties: { motif: { type: 'string', minLength: 5 } },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Emploi du temps déverrouillé' },
          '400': jsonErrorResponse('Motif obligatoire manquant'),
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle N2_DOYEN requis'),
          '404': jsonErrorResponse('Emploi du temps introuvable'),
        },
      },
    },
    '/api/edt/{id}/export.ics': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Exporter un emploi du temps au format iCalendar (.ics avec RRULE hebdomadaire)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Fichier .ics RFC-5545',
            content: { 'text/calendar': { schema: { type: 'string' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Accès refusé'),
          '404': jsonErrorResponse('Emploi du temps introuvable'),
        },
      },
    },
    '/api/seances/availability': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Disponibilité temps réel sur un créneau (exclusivité CM, groupes, enseignants qualifiés, salles)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'edt_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'jour_semaine', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'creneau_horaire', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'module_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['CM', 'TD', 'TP'] } },
        ],
        responses: {
          '200': { description: 'Disponibilité détaillée' },
          '403': jsonErrorResponse('Rôle N1_CHEF_DEPT requis'),
        },
      },
    },
    '/api/rattrapages': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Lister les demandes de rattrapage / remplacement (W4)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Demandes W4 avec timeline 3 étapes' } },
      },
      post: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Signaler une absence et proposer un rattrapage ou remplacement (A2_ENSEIGNANT)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Demande créée' },
          '409': jsonErrorResponse('Conflit horaire ou salle en maintenance'),
        },
      },
    },
    '/api/rattrapages/{id}/decision': {
      patch: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Valider ou refuser une demande de rattrapage/remplacement (N1_CHEF_DEPT)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Décision enregistrée et séance créée sans déverrouiller l’EDT' },
          '403': jsonErrorResponse('Rôle N1_CHEF_DEPT requis'),
          '409': jsonErrorResponse('Conflit détecté'),
        },
      },
    },
    '/api/seances': {
      get: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Lister les séances planifiées',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'edt_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'groupe_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'enseignant_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'module_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'jour_semaine', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Séances enrichies' },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
      post: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Planifier une séance (anti-conflit 409 + R13 2s timeout / Mode Dégradé)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/SeanceInput' } },
          },
        },
        responses: {
          '201': {
            description: 'Séance créée (brouillon automatique si Mode Dégradé)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Seance' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant (N1_CHEF_DEPT requis)'),
          '409': jsonErrorResponse('Conflit SALLE/ENSEIGNANT/GROUPE, salle en MAINTENANCE, ou EDT verrouillé'),
        },
      },
    },
    '/api/seances/{id}': {
      patch: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Modifier une séance existante (N1_CHEF_DEPT)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Séance mise à jour' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant'),
          '404': jsonErrorResponse('Séance introuvable'),
          '409': jsonErrorResponse('Conflit horaire ou EDT verrouillé'),
        },
      },
      delete: {
        tags: ['M1 - Emploi du Temps & Séances'],
        summary: 'Annuler une séance (libère les créneaux uniques)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Séance annulée' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant'),
          '404': jsonErrorResponse('Séance introuvable'),
        },
      },
    },
    '/api/seances/{id}/qr/start': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Démarrer une session QR dynamique HMAC (enseignant de la séance)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Session QR démarrée avec jeton rotatif 20s',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/QRTokenResponse' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Réservé à l’enseignant affecté à la séance'),
        },
      },
    },
    '/api/seances/{id}/qr/current': {
      get: {
        tags: ['M2 - QR & Présences'],
        summary: 'Obtenir le jeton QR HMAC-SHA256 actif (rotation 20s)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Jeton QR courant et image DataURL',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/QRTokenResponse' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle ou propriété insuffisant'),
          '404': jsonErrorResponse('Aucune session QR active'),
        },
      },
    },
    '/api/seances/{id}/qr/stop': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Clôturer la session QR d’une séance',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Session QR clôturée' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle ou propriété insuffisant'),
        },
      },
    },
    '/api/presences': {
      get: {
        tags: ['M2 - QR & Présences'],
        summary: 'Consulter les présences et statistiques d’absence par module',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Présences enrichies et taux d’absence par module' },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
    },
    '/api/presences/scan': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Scanner un QR dynamique étudiant (TTL 20s + grâce 5s)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['seanceId', 'token'],
                properties: {
                  seanceId: { type: 'string', format: 'uuid' },
                  token: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Présence enregistrée',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Presence' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Jeton expiré/invalide ou étudiant hors groupe'),
        },
      },
    },
    '/api/presences/manual': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Saisie manuelle ou retrait (PENDING) de présence (A2 ou N1) avec alerte seuil rouge',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['seance_id', 'etudiant_id', 'statut'],
                properties: {
                  seance_id: { type: 'string', format: 'uuid' },
                  occurrence_id: { type: 'string', format: 'uuid' },
                  etudiant_id: { type: 'string', format: 'uuid' },
                  statut: { type: 'string', enum: ['PRESENT', 'ABSENT', 'JUSTIFIE', 'PENDING'] },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Présence mise à jour et taux recalculé' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant'),
        },
      },
    },
    '/api/presences/seances/{seanceId}/roster': {
      get: {
        tags: ['M2 - QR & Présences'],
        summary: 'Liste pré-remplie des étudiants inscrits à la séance avec statut courant et taux d’absence (P-01)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'seanceId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'occurrence_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Roster complet de la séance' },
          '403': jsonErrorResponse('Accès refusé'),
        },
      },
    },
    '/api/presences/seances/{seanceId}/finalize': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Clôturer l’appel et enregistrer automatiquement ABSENT pour les étudiants non pointés',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'seanceId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Appel clôturé et alertes seuil déclenchées' },
          '403': jsonErrorResponse('Accès refusé'),
        },
      },
    },
    '/api/presences/seances/{seanceId}/student/{etudiantId}': {
      delete: {
        tags: ['M2 - QR & Présences'],
        summary: 'Retirer la présence d’un étudiant (repasse en attente pour la clôture)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'seanceId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'etudiantId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Présence retirée' },
          '403': jsonErrorResponse('Accès refusé'),
        },
      },
    },
    '/api/presences/manual/batch': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Saisie en lot de la feuille de présence du groupe (P-01)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Lot enregistré et taux recalculés' },
          '403': jsonErrorResponse('Rôle insuffisant'),
        },
      },
    },
    '/api/presences/summary': {
      get: {
        tags: ['M2 - QR & Présences'],
        summary: 'Indicateurs d’absentéisme et seuils par module/étudiant (A2/N1/N2/N3)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Résumé des taux d’absence' },
          '403': jsonErrorResponse('Accès refusé'),
        },
      },
    },
    '/api/presences/modules/{moduleId}/threshold': {
      patch: {
        tags: ['M2 - QR & Présences'],
        summary: 'Configurer le seuil d’absence d’un module (N1_CHEF_DEPT) (P-05)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'moduleId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'Seuil mis à jour' },
          '403': jsonErrorResponse('Rôle N1_CHEF_DEPT requis'),
        },
      },
    },
    '/api/presences/export': {
      get: {
        tags: ['M2 - QR & Présences'],
        summary: 'Exporter le rapport d’assiduité d’un groupe pour le jury (PDF ou CSV) (P-06)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'groupe_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'module_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['csv', 'pdf'] } },
        ],
        responses: {
          '200': { description: 'Fichier CSV ou PDF généré' },
          '403': jsonErrorResponse('Accès refusé'),
        },
      },
    },
    '/api/presences/sync-progres': {
      post: {
        tags: ['M2 - QR & Présences'],
        summary: 'Transmettre les absences finalisées vers PROGRES de manière idempotente (P-08)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Synchronisation PROGRES exécutée' },
          '403': jsonErrorResponse('Rôle insuffisant'),
        },
      },
    },
    '/api/justificatifs': {
      get: {
        tags: ['M2 - Justificatifs'],
        summary: 'Lister les justificatifs d’absence avec timeline (zéro URL publique)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Liste des justificatifs',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Justificatif' } },
              },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
      post: {
        tags: ['M2 - Justificatifs'],
        summary: 'Soumettre un justificatif d’absence (étudiant, bucket privé)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['motif'],
                properties: {
                  presence_id: { type: 'string', format: 'uuid' },
                  seance_id: { type: 'string', format: 'uuid' },
                  motif: { type: 'string' },
                  file: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Justificatif soumis' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Réservé aux étudiants'),
        },
      },
    },
    '/api/justificatifs/{id}': {
      patch: {
        tags: ['M2 - Justificatifs'],
        summary: 'Accepter ou refuser un justificatif (N1_CHEF_DEPT) avec recalcul seuil',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['statut'],
                properties: {
                  statut: { type: 'string', enum: ['ACCEPTE', 'REFUSE'] },
                  motif_decision: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Décision enregistrée et taux d’absence recalculé' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant (N1_CHEF_DEPT requis)'),
          '404': jsonErrorResponse('Justificatif introuvable'),
        },
      },
    },
    '/api/justificatifs/{id}/download': {
      get: {
        tags: ['M2 - Justificatifs'],
        summary: 'Obtenir une Signed URL 60s pour télécharger la pièce justificative',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': { description: 'URL signée 60s générée' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Accès refusé'),
          '404': jsonErrorResponse('Justificatif introuvable'),
        },
      },
    },
    '/api/resources': {
      get: {
        tags: ['M3 - Ressources Protégées'],
        summary: 'Lister les ressources pédagogiques (zéro URL publique exposée)',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'module_id',
            in: 'query',
            required: false,
            schema: { type: 'string', format: 'uuid' },
            description: 'Filtrer les ressources par module',
          },
        ],
        responses: {
          '200': {
            description: 'Ressources enrichies avec versions et indicateur enrolled',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    resources: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Ressource' },
                    },
                  },
                },
              },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
      post: {
        tags: ['M3 - Ressources Protégées'],
        summary: 'Créer une ressource pédagogique protégée (v1, bucket privé + SHA-256)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['module_id', 'titre'],
                properties: {
                  module_id: { type: 'string', format: 'uuid' },
                  titre: { type: 'string' },
                  description: { type: 'string' },
                  type_ressource: { type: 'string', example: 'COURS' },
                  note_version: { type: 'string', example: 'Version initiale' },
                  file: { type: 'string', format: 'binary' },
                },
              },
            },
            'application/json': {
              schema: {
                type: 'object',
                required: ['module_id', 'titre'],
                properties: {
                  module_id: { type: 'string', format: 'uuid' },
                  titre: { type: 'string', example: 'Chapitre 2 : Arbres AVL' },
                  description: { type: 'string' },
                  type_ressource: { type: 'string', example: 'COURS' },
                  note_version: { type: 'string', example: 'Version initiale' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Ressource créée avec version v1 (sans URL publique)',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { resource: { $ref: '#/components/schemas/Ressource' } },
                },
              },
            },
          },
          '400': jsonErrorResponse('Paramètres invalides'),
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant (A2_ENSEIGNANT ou N1_CHEF_DEPT requis)'),
          '404': jsonErrorResponse('Module introuvable'),
        },
      },
    },
    '/api/resources/{id}/versions': {
      post: {
        tags: ['M3 - Ressources Protégées'],
        summary: 'Ajouter une nouvelle version (v2+) à une ressource existante',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: false,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  note_version: { type: 'string', example: 'Correction exercices TD' },
                  file: { type: 'string', format: 'binary' },
                },
              },
            },
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  note_version: { type: 'string', example: 'Mise à jour v2' },
                  fichier_nom: { type: 'string', example: 'support-v2.pdf' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Nouvelle version enregistrée et version_courante incrémentée',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    resource: { $ref: '#/components/schemas/Ressource' },
                    version: { $ref: '#/components/schemas/RessourceVersion' },
                  },
                },
              },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant (A2_ENSEIGNANT ou N1_CHEF_DEPT requis)'),
          '404': jsonErrorResponse('Ressource introuvable'),
        },
      },
    },
    '/api/resources/{id}/download': {
      get: {
        tags: ['M3 - Ressources Protégées'],
        summary: 'Générer une Signed URL (TTL 60s) après vérification d’inscription au module',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          {
            name: 'version',
            in: 'query',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Numéro de version ciblé (défaut : version_courante)',
          },
        ],
        responses: {
          '200': {
            description: 'Signed URL valide 60 secondes générée',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SignedDownloadResponse' } },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Accès réservé aux inscrits du module'),
          '404': jsonErrorResponse('Ressource ou version introuvable'),
        },
      },
    },
    '/api/resources/{id}/signed': {
      get: {
        tags: ['M3 - Ressources Protégées'],
        summary: 'Télécharger le fichier protégé via signature HMAC-SHA256 (TTL 60s)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'v', in: 'query', required: true, schema: { type: 'integer' } },
          { name: 'exp', in: 'query', required: true, schema: { type: 'integer' } },
          { name: 'sig', in: 'query', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': {
            description: 'Flux binaire du fichier protégé (Content-Disposition: attachment)',
            content: {
              'application/pdf': { schema: { type: 'string', format: 'binary' } },
              'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
            },
          },
          '403': jsonErrorResponse('Lien signé expiré ou invalide (TTL 60s)'),
          '404': jsonErrorResponse('Ressource ou version introuvable'),
        },
      },
    },
    '/api/exclusions': {
      get: {
        tags: ['W3 - Exclusions & Vérification'],
        summary: 'Lister les propositions et décisions d’exclusion',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Liste des décisions d’exclusion',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/DecisionExclusion' },
                },
              },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
      post: {
        tags: ['W3 - Exclusions & Vérification'],
        summary: 'Proposer une exclusion motivée (N1_CHEF_DEPT)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['etudiant_id', 'module_id', 'avis_motive'],
                properties: {
                  etudiant_id: { type: 'string', format: 'uuid' },
                  module_id: { type: 'string', format: 'uuid' },
                  avis_motive: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Proposition créée (statut PROPOSEE)' },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant (N1_CHEF_DEPT requis)'),
          '409': jsonErrorResponse('Proposition ou décision active déjà existante'),
        },
      },
    },
    '/api/exclusions/{id}/chef-review': {
      patch: {
        tags: ['W3 - Exclusions & Vérification'],
        summary: 'Décision du Chef de Département (N1) : accepter les justificatifs (EXONERE) ou transmettre au Doyen (PROPOSEE)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['decision'],
                properties: {
                  decision: { type: 'string', enum: ['ACCEPT_JUSTIFICATIONS', 'ESCALATE_TO_DEAN'] },
                  avis_motive: { type: 'string' },
                  commentaire_decision: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Dossier traité par le Chef de Département',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/DecisionExclusion' } } },
          },
          '400': jsonErrorResponse('Paramètre invalide'),
          '403': jsonErrorResponse('Rôle insuffisant (N1_CHEF_DEPT requis)'),
          '404': jsonErrorResponse('Dossier introuvable'),
        },
      },
    },
    '/api/exclusions/{id}/confirm': {
      patch: {
        tags: ['W3 - Exclusions & Vérification'],
        summary: 'Confirmer ou refuser une exclusion (N2_DOYEN) avec sync PROGRES idempotente',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  statut: { type: 'string', enum: ['CONFIRMEE', 'REFUSEE'] },
                  commentaire_decision: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Décision validée, code QR généré et sync PROGRES tentée',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/DecisionExclusion' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle insuffisant (N2_DOYEN requis)'),
          '404': jsonErrorResponse('Décision introuvable'),
        },
      },
    },
    '/api/exclusions/{id}/pdf': {
      get: {
        tags: ['W3 - Exclusions & Vérification'],
        summary: 'Télécharger le PV officiel PDF d’exclusion avec code de vérification QR',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Document PDF généré',
            content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Accès refusé'),
          '404': jsonErrorResponse('Décision introuvable'),
        },
      },
    },
    '/api/verify/{code}': {
      get: {
        tags: ['W3 - Exclusions & Vérification'],
        summary: 'Vérifier l’authenticité d’un PV d’exclusion via son code QR',
        parameters: [
          { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'PV authentique vérifié' },
          '404': jsonErrorResponse('Code de vérification introuvable'),
        },
      },
    },
    '/api/audit': {
      get: {
        tags: ['Audit & Notifications'],
        summary: 'Consulter la piste d’audit immuable',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'entite_type', in: 'query', schema: { type: 'string' } },
          { name: 'action', in: 'query', schema: { type: 'string' } },
          { name: 'acteur_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Entrées d’audit récentes',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
              },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '403': jsonErrorResponse('Rôle gouvernance requis'),
        },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Audit & Notifications'],
        summary: 'Lister les notifications de l’utilisateur connecté',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Liste des notifications',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Notification' } },
              },
            },
          },
          '401': jsonErrorResponse('Authentification requise'),
        },
      },
    },
    '/api/notifications/{id}/read': {
      patch: {
        tags: ['Audit & Notifications'],
        summary: 'Marquer une notification comme lue',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Notification marquée comme lue',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Notification' } } },
          },
          '401': jsonErrorResponse('Authentification requise'),
          '404': jsonErrorResponse('Notification introuvable'),
        },
      },
    },
  },
};

export default swaggerSpec;
