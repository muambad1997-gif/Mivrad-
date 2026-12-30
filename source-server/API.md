# MIVRAD API

Base URL: `http://localhost:3000/api` (public: `https://<host>:3000/api`). JSON in/out. Authenticated calls need `Authorization: Bearer <token>` (JWT, 24 h). Public: `/health`, `/auth/login`, `/auth/register`, `/newsletter`.

## Authentification

- `POST /auth/register` — inscription membre. Body `{ "name", "phone", "pin" }` (PIN = 4 chiffres, téléphone international type `+243...`). Optionnel `photo` (data URI). Retour `201 { token, user }`.
- `POST /auth/login` — body `{ "phone", "pin" }` → `{ token, user }`.
- `GET /auth/me` → `{ user, department }` (department = département courant ou `null`).
- `PATCH /auth/me` — body `{ "name"?, "photo"? }` → `{ user }` (profil).
- `POST /auth/join-department` — body `{ "linkageCode" }` (4 chiffres) → `{ user, department }`. Réjoin direct par code ; changer de code = changer de département.
- `POST /auth/leave-department` — membre quitte son département (`departmentId: null`). Le Responsable N°1 ne peut pas quitter (403).
- Codes invalides → 404 ; PIN/téléphone invalides → 400 ; doublon téléphone → 409 ; identifiants faux → 401.

Comptes de démonstration :

| Rôle | Téléphone | PIN |
| --- | --- | --- |
| Responsable N°1 | `+243810000001` | `2468` |
| Membre | `+243820000002` | `1357` |

Département démo pré-créé (code de liaison `4827`). Surchargeables via `MIVRAD_DEMO_*`, `MIVRAD_DEPT_CODE`, `JWT_SECRET`, `MIVRAD_DB`, `PORT`.

## Départements

- `GET /departments` — département courant du token. Responsable : enregistrement complet (avec `linkageCode`). Membre : sans `linkageCode`. Hors département → `{ data: [] }`.
- `GET /departments/by-code/:code` — aperçu `{ organization, orgType, name }` avant de rejoindre.
- `POST /departments` — créer un département. Body `{ "organization", "orgType": "église"|"ONG"|"entreprise", "name", "contacts", "confirmPin", "collaborators": [{ "name", "phone" }]? }`. `confirmPin` = PIN du compte (vérifié). Le `linkageCode` à 4 chiffres est généré automatiquement (retourné). Le créateur devient `role: responsible` (Responsable N°1) et est rattaché au département.

## Membres

- `GET /members` — membres du département courant, ordonnés : Responsable N°1 puis N°2, N°3… (champ `number`).

## Activités & présences

- `GET|POST /activities` — `{ name, date, place }` (+ `departmentId` pour un responsable). Création : responsable, ou membre avec droit présences.
- `GET|POST /attendance` — feuille de présence : `{ "activity", "date", "entries": [{ "memberId", "status": "present"|"excused"|"absent" }] }`. Droit requis : responsable ou permission `attendance`.

## Finances (FC / USD séparés)

- `GET|POST /finance` — `{ "kind": "caisse"|"cotisation"|"contribution"|"sortie", "memberId"?, "amount", "currency": "FC"|"USD", "date", "justification"? }`. Une `sortie` exige `justification`. Chaque écriture génère une alerte (montant/date/personne). Solde = Σ entrées − Σ sorties, par devise. Droit : responsable ou permission `finance`.

## Communiqués

- `GET|POST /announcements` — `{ title, message, date }`. Responsables seuls.
- `POST /announcements/:id/reactions` — body `{ "reaction": "aimer"|"lu"|"serai_la"|"pas_la"|"empeche"|"malade", "comment"? }`. Une réaction par membre (remplaçable), commentaires libres ; le responsable voit toutes les réponses.

## Alertes

- `GET /alerts` — flux du département : présences, finances, nominations, communiqués, réactions, réclamations.
- `POST /reclamations` — body `{ "kind": "reclamation", "message" }` (erreur de présence à corriger par les responsables).
- `POST /alerts/:id/acknowledge` — body `{ "answer": "merci"|"accepte" }` (réaction à « Tu es nommé Responsable »).

## Responsabilités (responsables seuls)

- `PATCH /members/:id/permissions` — body `{ "permissions": { "attendance": bool, "finance": bool } | null }` : responsabilités limitées (présences seules / caisse seule / toutes).
- `POST /members/:id/nominate` — nommer responsable : génère l'alerte « Tu es nommé Responsable » (réponses Merci / J'accepte via `/alerts/:id/acknowledge`).

## Newsletter (site vitrine)

- `POST /newsletter` — `{ "email" }` → `202 { ok: true }`. CSV privé (`MIVRAD_SIGNUPS_CSV`, défaut `./data/mivrad-signups.csv`), 5 req/min.

## Persistance

SQLite WAL dans `mivrad.sqlite` (tables `users`, `records` — les ressources sont des lignes JSON typées `type` + `departmentId`). Migrations automatiques (colonnes `phone`, `pin_hash`, `photo`, `permissions`). Le dossier `data/` et la base sont privés — à sauvegarder, ne pas versionner.
